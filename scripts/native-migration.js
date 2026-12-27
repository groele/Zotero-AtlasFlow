// Test-only companion extension. It drives real XPI installations across process restarts.
function install() {}
function shutdown() {}
function uninstall() {}
function startup() {
  runMigration().catch(e => Zotero.logError(e));
}

async function runMigration() {
  await Zotero.initializationPromise;
  const dir = Zotero.DataDirectory.dir;
  if (!dir.includes('native-test-migration-')) throw Error('Expected an isolated migration profile');
  const read = async name => JSON.parse(await IOUtils.readUTF8(PathUtils.join(dir, name+'.json')));
  const write = async (name,data) => IOUtils.writeUTF8(PathUtils.join(dir,name+'.json'), JSON.stringify(data,null,2));
  const config = await read('test-config');
  if (config.data !== dir) throw Error('Mismatched migration profile');
  const { identity, previous, current, following, phase } = config;
  const report = { phase, zotero:Zotero.version, pass:false, checks:[] };
  const checkpoint = async () => write(phase,report);
  await checkpoint();
  const check = (condition, label) => { if (!condition) throw Error(label); report.checks.push(label); };
  const wait = async (fn, label, timeout=16000) => {
    const start = Date.now();
    while (Date.now()-start < timeout) {
      const value = await fn();
      if (value) return value;
      await Zotero.Promise.delay(125);
    }
    throw Error('Timeout: '+label);
  };
  const expected = phase==='seed' ? previous : phase==='updated' ? following : current;
  try {
    const { AddonManager:manager, AddonManagerPrivate:internal } =
      ChromeUtils.importESModule('resource://gre/modules/AddonManager.sys.mjs');
    const win = await wait(()=>Zotero.getMainWindow()?.ZoteroPane && Zotero.getMainWindow(),'Zotero UI');
    const plugin = ()=>manager.getAddonByID(identity);
    const booted = async version=> {
      const addon=await plugin();
      return addon?.version===version && addon.isActive && Zotero.MindFlow?.workspaceURL?.includes('v='+version) && addon;
    };
    await checkpoint();
    if (phase==='seed'||phase==='manual') {
      const before=await plugin();
      check(phase==='seed'||!previous ? !before : before?.version===previous,'Starting installation matches the requested baseline');
      const file=Services.io.newURI(phase==='seed'?config.old:config.package).QueryInterface(Ci.nsIFileURL).file;
      const installer=await manager.getInstallForFile(file);
      check(installer?.addon?.id===identity && installer.version===expected,'File installer accepted '+expected);
      await installer.install();
      await checkpoint();
    }
    const installed=await wait(()=>booted(expected),'AtlasFlow '+expected);
    report.version=installed.version;
    report.brand=installed.name;
    check(installed.name===(phase==='seed'&&!previous.startsWith('0.')?'Zotero MindFlow':'Zotero AtlasFlow'),'Expected add-on name active');
    report.feed=installed.updateURL;
    check(installed.id===identity && installed.isActive,'Original add-on ID active');
    if (expected!==previous) check(installed.updateURL===config.feed,'Workbench feed selected');
    const host=Zotero.MindFlow;
    const workspace=(action,payload)=>host.workspaceStorage(action,payload);
    const readStore=async key=>JSON.parse(await workspace('get',{key}));
    const archive=async doc=>{
      const result=await host.saveMindMapToItem({doc,archiveToUnlinkedContainer:true},win);
      if (!result.success) throw Error('Archive failed '+result.message);
    };
    const readArchives=async()=>{
      const parent=await host.ensureUnlinkedMapContainer();
      const items=host.getMindflowAttachments(parent);
      return Promise.all(items.map(async item=>({key:item.key, parent:parent.key,
        doc:JSON.parse(await IOUtils.readUTF8(await item.getFilePathAsync()))})));
    };
    if (phase==='seed'||(phase==='manual'&&!previous)) {
      Zotero.Prefs.set('extensions.mindflow.autoArchiveToItem',false,true);
      Zotero.Prefs.set('extensions.mindflow.aiMaxPdfPages',50,true);
      Zotero.Prefs.set('mindflow.mindflow_app_settings',JSON.stringify({zoomStep:0.2,canvasBackground:'grid'}),true);
      const paper=new Zotero.Item('journalArticle');
      paper.setField('title','Isolated source');
      await paper.saveTx();
      const pdf=new Zotero.Item('attachment');
      pdf.parentID=paper.id;
      pdf.attachmentLinkMode=Zotero.Attachments.LINK_MODE_IMPORTED_FILE;
      pdf.attachmentContentType='application/pdf';
      pdf.attachmentPath='storage:sample.pdf';
      await pdf.saveTx();
      const ann=new Zotero.Item('annotation');
      ann.libraryID=pdf.libraryID;
      ann.parentID=pdf.id;
      ann.annotationType='highlight';
      ann.annotationText='Original annotation';
      ann.annotationColor='#ffd400';
      ann.annotationPageLabel='3';
      ann.annotationSortIndex='00002|000000|00000';
      ann.annotationPosition=JSON.stringify({pageIndex:2,rects:[[10,10,20,20]]});
      await ann.saveTx();
      const uri='zotero://open-pdf/library/items/'+pdf.key+'?page=3&annotation='+ann.key;
      const hasTopic=previous!=='17.1.1';
      const map={id:hasTopic?'research_legacy-test':'doc_legacy', title:'Initial map',
        revision:0,createdAt:Date.now(),updatedAt:Date.now(),themeId:'classic-blue',layoutType:'mindmap',
        root:{id:'root',text:'Independent map',children:[{id:'child',text:ann.annotationText,link:uri,children:[]}]},
        metadata:hasTopic?{projectArchive:true,mindflowUnlinkedContainer:true}:{autoSyncToZotero:false}};
      if(hasTopic)map.root.children[0].evidence={uri,text:ann.annotationText,comment:'',page:'3'};
      const saved=await workspace('commitDocument',{doc:map,expectedRevision:0});
      await archive(saved);
      if(hasTopic){
        const topic={...map,id:'topic_01234567-89ab-4cde-8fed-0123456789ab',title:'Test topic',
          root:{id:'topicroot',text:'Test topic',children:[{id:'member',text:map.title,projectMember:true,
            internalLink:{documentId:map.id},children:[]}]}};
        await archive(await workspace('commitDocument',{doc:topic,expectedRevision:0}));
      }
      await workspace('mutateSnapshots',{docId:map.id,snapshots:[
        {id:'restorepoint',docId:map.id,title:map.title,timestamp:Date.now(),data:JSON.stringify(saved)}
      ]});
      const files=await readArchives();
      check(files.length===(hasTopic?2:1),'Seeded the expected number of archived documents');
      await write('original',{mapId:map.id,hasTopic,uri,annKey:ann.key,pdfKey:pdf.key,library:pdf.libraryID,
        files:files.map(f=>[f.doc.id,f.key,f.parent]).sort(), revision:saved.revision});
    }
    await checkpoint();
    const seed=await read('original');
    const map=await readStore('mindflow_doc_'+seed.mapId);
    const child=map.root.children[0];
    check(child.link===seed.uri && child.text==='Original annotation','Annotation link and independent excerpt preserved');
    const annotation=Zotero.Items.getByLibraryAndKey(seed.library,seed.annKey);
    check(annotation?.annotationText===child.text && annotation.parentItem.key===seed.pdfKey,'Annotation resolves to original PDF');
    check(!Zotero.Prefs.get('extensions.mindflow.autoArchiveToItem',true) &&
      Zotero.Prefs.get('extensions.mindflow.aiMaxPdfPages',true)===50,'Native preferences preserved');
    check(JSON.parse(Zotero.Prefs.get('mindflow.mindflow_app_settings',true)).zoomStep===0.2,'Workbench settings preserved');
    const snaps=await readStore('mindflow_snapshots_'+seed.mapId);
    const backups=host.Modules?.storage?.backups;
    if(backups && phase==='manual'){
      const before=await workspace('get',{key:'mindflow_doc_'+seed.mapId});
      const id=await backups.save();
      const maps=await backups.verify(id);
      check(maps.some(m=>m.id===seed.mapId),'Existing map backed up under original identity');
      const folder=(await backups.details()).snapshots;
      const payload=JSON.parse(await IOUtils.readUTF8(PathUtils.join(folder,id,'workspace.json')));
      check(payload.records['mindflow_doc_'+seed.mapId]===before &&
        (await workspace('get',{key:'mindflow_doc_'+seed.mapId}))===before,'Backup preserves original workspace bytes');
      check(JSON.stringify(JSON.parse(payload.records['mindflow_snapshots_'+seed.mapId]))===JSON.stringify(snaps),'Map history backed up');
      check(!Object.hasOwn(payload.records,'mindflow_app_settings'),'Preferences excluded from backup');
    }
    check(snaps.some(s=>s.id==='restorepoint' && JSON.parse(s.data).root.children[0].link===seed.uri),'Snapshot read back');
    if(seed.hasTopic){
      const topic=await readStore('mindflow_doc_'+seed.files.find(f=>f[0].startsWith('topic_'))[0]);
      check(topic.root.children[0].internalLink.documentId===map.id && topic.root.children[0].projectMember,'Topic membership retained');
      check(child.evidence?.uri===seed.uri && child.evidence?.text===child.text,'Evidence snapshot retained');
    }
    const files=await readArchives();
    const sameKeys=files=>JSON.stringify(files.map(f=>[f.doc.id,f.key,f.parent]).sort())===JSON.stringify(seed.files);
    check(sameKeys(files),'Same parent, attachments and document IDs');
    check(files.find(f=>f.doc.id===map.id)?.doc.root.text===map.root.text,'Local and archived contents agree');
    if(phase==='updated')check(map.root.text==='Edited with '+current,'Pre-update edit retained after automatic installation');
    if (phase === 'manual') {
      const id = 'doc_isolated_delete';
      const sample = { ...map, id, title: 'Independent map', metadata: {autoSyncToZotero:false} };
      const start = await workspace('commitDocument', {doc:sample,expectedRevision:0});
      const row = async () => (await workspace('listDocs')).find(item=>item.id===id);
      const stale = await row();
      check(stale?.revision === start.revision, 'List carries saved map revision');
      const revised = await workspace('commitDocument', {doc:{...start,title:'Other window'},expectedRevision:start.revision});
      const remove = view => workspace('deleteDocument',{id,expectedRevision:view.revision,expectedUpdatedAt:view.updatedAt});
      let rejected = false;
      try { await remove(stale); } catch (error) { rejected = String(error).includes('MINDFLOW_REVISION_CONFLICT'); }
      check(rejected && (await readStore('mindflow_doc_'+id))?.title==='Other window', 'Stale deletion leaves a newer edit intact');
      const fresh = await row();
      check(fresh?.revision === revised.revision, 'Refreshed list carries the new revision');
      await remove(fresh);
      check(!(await row()) && !(await readStore('mindflow_doc_'+id)), 'Confirmed current revision deleted');
    }
    if(phase==='manual'||phase==='updated'){
      const changed={...map,root:{...map.root,text:'Edited with '+expected}};
      const edited=await workspace('commitDocument',{doc:changed,expectedRevision:map.revision});
      await archive(edited);
      await archive(edited);
      const after=await readArchives();
      check(sameKeys(after)&&after.find(f=>f.doc.id===edited.id).doc.root.text===changed.root.text,'Edit and repeat archive without duplicates');
      const stored=await readStore('mindflow_doc_'+map.id);
      check(stored.revision>map.revision && stored.root.text===changed.root.text,'Edited revision is durable');
    } else if(phase==='restart') {
      check(map.root.text==='Edited with '+current,'Edited content restored after restart');
      await checkpoint();
      await exerciseUpdates({config,manager,internal,report,wait,check,booted,checkpoint});
    }
    report.pass=true;
  } catch(e) {
    report.error=String(e);
    report.stack=String(e.stack||'').slice(0,1300);
  } finally {
    await checkpoint();
    Services.startup.quit(Services.startup.eAttemptQuit);
  }
}

async function exerciseUpdates({config,manager,internal,report,wait,check,booted,checkpoint}) {
  const {identity,current,following,feed,endpoint,nextEntry}=config;
  const publish=async entries=>IOUtils.writeUTF8(PathUtils.join(PathUtils.parent(config.data),'channel.json'),
    JSON.stringify({addons:{[identity]:{updates:entries}}}));
  // The packages retain the production HTTPS address. Point only this in-memory
  // test record at the isolated server. Keep Gecko transport and hash checks on.
  const {XPIDatabase}=ChromeUtils.importESModule('resource://gre/modules/addons/XPIDatabase.sys.mjs');
  const record=await XPIDatabase.getVisibleAddonForID(identity);
  check(record.updateURL===feed && /^http:\/\/127\.0\.0\.1:\d+\/workbench\/update\.json$/.test(endpoint),
    'Original package URL and local fixture address checked');
  record.updateURL=endpoint;
  try {
    await publish([]);
    const addon=await manager.getAddonByID(identity);
    const result=await new Promise(resolve=>addon.findUpdates({
      onUpdateAvailable(_addon,install){report.unexpected=install.version;},
      onUpdateFinished(_addon,status){resolve(status);}
    },manager.UPDATE_WHEN_PERIODIC_UPDATE));
    report.emptyFeedStatus=result;
    check(result===manager.UPDATE_STATUS_NO_ERROR && !report.unexpected,'Empty workbench feed offers no legacy update');
    await publish([nextEntry]);
    Services.prefs.setBoolPref('extensions.update.enabled',true);
    check(manager.shouldAutoUpdate(addon),'Automatic updates enabled in isolated profile');
    await checkpoint();
    await internal.backgroundUpdateCheck();
    await wait(()=>booted(following),'Zotero background update to '+following,28000);
    check((await manager.getAddonByID(identity)).updateURL===feed,'Background installation completed and stayed on workbench channel');
    report.updatedFrom=current;
  } finally {
    Services.prefs.setBoolPref('extensions.update.enabled',false);
    record.updateURL=feed;
  }
}
