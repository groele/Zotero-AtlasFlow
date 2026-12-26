// Test-only entrypoint loaded by start-native-test.ps1 in an isolated profile.
(async () => {
  const dir = Zotero.DataDirectory.dir;
  if (!dir.includes('native-test-')) throw Error('Isolated profile required');
  const results=[];
  const delay=ms=>Zotero.Promise.delay(ms);
  const wait=async (fn,name)=>{
    for(let i=0;i<140;i++){const result=await fn();if(result)return result;await delay(100);}
    throw Error('Timeout: '+name);
  };
  const check=(ok,name)=>{if(!ok) throw Error(name);results.push(name);};
  const host=Zotero.MindFlow;
  const report={version:Zotero.version,results,pass:false};
  let doc;
  try {
    const win=await wait(()=>Zotero.getMainWindow()?.Zotero_Tabs&&Zotero.getMainWindow(),'window');
    const tabs=win.Zotero_Tabs;
    const folder=PathUtils.join(dir,'local-test');
    await IOUtils.makeDirectory(folder,{ignoreExisting:true});
    Zotero.Prefs.set('extensions.mindflow.customSavePath',folder,true);
    Zotero.Prefs.set('extensions.mindflow.projectAutoArchive',false,true);
    const paper=new Zotero.Item('journalArticle');
    paper.setField('title','Source import check');
    await paper.saveTx();
    const pdf=new Zotero.Item('attachment');
    pdf.parentID=paper.id;
    pdf.attachmentLinkMode=Zotero.Attachments.LINK_MODE_IMPORTED_FILE;
    pdf.attachmentContentType='application/pdf';
    pdf.attachmentPath='storage:source.pdf';
    await pdf.saveTx();
    const annotate=async text=>{
      const a=new Zotero.Item('annotation');
      a.libraryID=pdf.libraryID;
      a.parentID=pdf.id;
      a.annotationType='highlight';
      a.annotationText=text;
      a.annotationColor='#ffd400';
      a.annotationPageLabel='1';
      a.annotationSortIndex='00000|000000|00000';
      a.annotationPosition=JSON.stringify({pageIndex:0,rects:[[10,10,20,20]]});
      await a.saveTx();return a;
    };
    const first=await annotate('First highlight');
    // The tab bar can render before the collection and items trees are connected.
    await wait(async()=>{
      try {
        await win.ZoteroPane.selectItem(paper.id);
        return win.ZoteroPane.getSelectedItems().some(item=>item.id===paper.id);
      } catch (error) {
        if (!/itemTreeView is null/.test(String(error))) throw error;
        return false;
      }
    },'selected paper in Zotero item tree');
    host.openMindFlow({mode:'create_blank'},win);
    const originalTab=tabs.selectedID;
    const frame=await wait(()=>tabs.getTabContent(tabs.selectedID)?.querySelector('iframe'),'frame');
    doc=await wait(()=>frame.contentDocument?.querySelector('.mf-brand')&&frame.contentDocument,'desk');
    const click=async sel=>{(await wait(()=>doc.querySelector(sel+':not(:disabled)'),sel)).click();await delay(400);};
    const create=async title=>{
      const input=await wait(()=>doc.querySelector('.mf-desk form input'),'input');
      Object.getOwnPropertyDescriptor(frame.contentWindow.HTMLInputElement.prototype,'value').set.call(input,title);
      input.dispatchEvent(new frame.contentWindow.Event('input',{bubbles:true}));
      await click('.mf-desk form .mf-primary');
      await wait(()=>!doc.querySelector('.mf-desk form'),'creation');
    };
    await click('.mf-brand');await click('.mf-new');await create('Research A');
    for(let i=0;i<2;i++){
      await click('.mf-actions .mf-primary');await create('Identical title');
      await wait(()=>!doc.querySelector('.mf-desk') && doc.querySelector('header input')?.value==='Identical title','map loaded');
      check(doc.querySelectorAll('.canvas-background').length===1,'unique canvas '+i);
      await wait(()=>!doc.querySelector('.mf-retry'),'archive settled');
      await click('.mf-brand');
      await wait(()=>doc.querySelector('.mf-desk'),'overview');
    }
    check(doc.querySelectorAll('.mf-row').length===2,'two maps');
    check(!Zotero.Prefs.get('extensions.mindflow.unlinkedContainerItemKey',true),'no unsolicited Zotero archive');
    const mirrors=await IOUtils.getChildren(PathUtils.join(folder,'AtlasFlow'));
    const copies=await Promise.all(mirrors.filter(p=>p.endsWith('.mindflow')).map(async p=>JSON.parse(await IOUtils.readUTF8(p))));
    check(copies.filter(d=>d.title==='Identical title').length===2,'same-title local maps have separate stable paths');
    check(copies.find(d=>d.id.startsWith('topic_'))?.root.children.length===2,'local topic stores both links');
    check(mirrors.some(p=>p.endsWith('.bak')),'previous mirror retained');
    await click('.mf-actions .af-archive');
    await wait(()=>doc.querySelector('.af-report'),'topic explicitly archived');
    const container=await host.ensureUnlinkedMapContainer();
    await wait(()=>host.getMindflowAttachments(container).length===3,'3 archives');
    await wait(()=>!doc.querySelector('.mf-retry'),'archive receipts');
    const read=async()=>Promise.all(host.getMindflowAttachments(container).map(async a=>JSON.parse(await IOUtils.readUTF8(await a.getFilePathAsync()))));
    const archived=await read();
    check(new Set(archived.map(a=>a.id)).size===3,'separate attachments by document ID');
    check(archived.find(d=>d.id.startsWith('topic_')).root.children.length===2,'both members archived');
    await click('.mf-row input');await click('.mf-tools .mf-batch');
    await wait(()=>doc.querySelectorAll('.mf-row').length===1,'local membership updated');
    check((await read()).find(d=>d.id.startsWith('topic_')).root.children.length===2,'no implicit project rearchive');
    await click('.mf-actions .af-archive');
    await wait(async()=> (await read()).find(d=>d.id.startsWith('topic_')).root.children.length===1,'remove member');
    check(host.getMindflowAttachments(container).length===3,'no duplicate or deleted attachments');
    check(doc.querySelectorAll('.mf-row').length===1,'membership refreshed');
    const keys=await host.workspaceStorage('keys');
    check(keys.filter(k=>k.startsWith('mindflow_receipt_')).length===3,'durable receipts');
    const att=host.getMindflowAttachments(container)[0];
    await host.openMindflowAttachment(att,win);
    await delay(1600);
    const list=await host.workspaceStorage('listDocs');
    check(list.length===4,'physical attachment reopens without cloning');
    await tabs.select('zotero-pane');
    await win.ZoteroPane.selectItem(paper.id);
    await wait(()=>win.ZoteroPane.getSelectedItems(false,{libraryTabOnly:true}).some(item=>item.id===paper.id),'paper selection');
    await tabs.select(originalTab);
    await delay(500);
    check(win.ZoteroPane.getSelectedItems(false,{libraryTabOnly:true}).some(item=>item.id===paper.id),'selection retained after tab switch');
    await click('.mf-strip button:nth-child(3)');
    await click('.mf-actions .mf-primary');
    await wait(()=>doc.querySelectorAll('.mf-quote').length===1||doc.querySelector('.mf-alert'),'first highlight');
    check(doc.querySelector('.mf-quote').textContent.includes('First highlight'),'host selection imports PDF highlight');
    first.annotationText='Changed highlight';await first.saveTx();
    await annotate('Second highlight');
    await click('.mf-actions .mf-primary');
    await wait(()=>doc.querySelectorAll('.mf-quote').length===2,'incremental annotations');
    check(doc.querySelectorAll('.mf-source').length===1,'reimport keeps a single paper');
    check(doc.querySelector('.mf-compare').textContent.includes('First highlight'),'original evidence preserved');
    await click('.mf-compare button');
    await wait(()=>!doc.querySelector('.mf-compare button'),'review');
    check(doc.querySelector('.mf-compare').textContent.includes('Changed highlight'),'accept one source change');
    await click('.mf-actions .mf-primary');
    check(doc.querySelectorAll('.mf-quote').length===2,'repeat import is idempotent');
    await wait(()=>!doc.querySelector('.mf-retry'),'final archive');
    report.pass=true;
  } catch(e) {report.error=String(e);report.stack=e.stack;report.body=doc?.body?.innerText.slice(0,600);report.alert=doc?.querySelector('.mf-alert')?.textContent;report.warning=doc?.querySelector('.mf-retry')?.title;}
  await IOUtils.writeUTF8(PathUtils.join(dir,'projects.json'),JSON.stringify(report,null,2));
  Services.startup.quit(Services.startup.eAttemptQuit);
})();
