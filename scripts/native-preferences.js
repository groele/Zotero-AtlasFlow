// Runs only in an isolated start-native-test profile.
(async()=>{
  const dir=Zotero.DataDirectory.dir;
  if(!dir.includes('native-test-'))throw Error('Isolated profile required');
  const result={pass:false,checks:[]};
  const delay=ms=>Zotero.Promise.delay(ms);
  const check=(ok,title)=>{if(!ok)throw Error(title);result.checks.push(title);};
  const wait=async fn=>{for(let i=0;i<130;i++){const v=fn();if(v)return v;await delay(100);}throw Error('Timed out waiting for '+fn);};
  let w;
  const { registerObserver, unregisterObserver } = Zotero.Prefs;
  const observed = new Set();
  // Track registrations in this isolated profile, including those recreated by Reset.
  Zotero.Prefs.registerObserver = function(key,...args){
    const id=registerObserver.call(this,key,...args);
    if(key==='mindflow.mindflow_app_settings'||String(key).startsWith('extensions.mindflow.'))observed.add(id);
    return id;
  };
  Zotero.Prefs.unregisterObserver = function(id,...args){
    const result=unregisterObserver.call(this,id,...args);
    observed.delete(id);
    return result;
  };
  try{
    const host=await wait(()=>Zotero.MindFlow?._preferencePaneID&&Zotero.MindFlow);
    const win=await wait(()=>Zotero.getMainWindow()?.ZoteroPane&&Zotero.getMainWindow());
    result.id=host._preferencePaneID;
    const baseline=new Set(observed);
    host.openPreferencesPane(win);
    w=await wait(()=>Array.from(Services.wm.getEnumerator(null)).find(x=>x.location.href.includes('preferences/preferences.xhtml')));
    const doc=w.document;
    const get=k=>doc.getElementById('mindflow-pref-'+k);
    const root=await wait(()=>get('projectAutoArchive')&&doc.getElementById('mindflow-preferences-pane'));
    w.resizeTo(1100,Math.min(1180,w.screen.availHeight-30));
    await delay(700);
    const cards=Array.from(root.querySelectorAll('details'));
    const observerCount=observed.size;
    check(observerCount>baseline.size,'Opening registers preference observers');
    const box=n=>n.getBoundingClientRect();
    const shot=async name=>{
      await delay(400);
      const canvas=doc.createElementNS('http://www.w3.org/1999/xhtml','canvas');
      const r=box(root);
      canvas.width=Math.ceil(r.width);
      canvas.height=Math.ceil(Math.min(r.height,w.innerHeight-r.top));
      canvas.getContext('2d').drawWindow(w,r.left,r.top,canvas.width,canvas.height,'rgb(255,255,255)');
      const data=w.atob(canvas.toDataURL('image/png').split(',')[1]);
      await IOUtils.write(PathUtils.join(dir,name+'.png'),Uint8Array.from(data,c=>c.charCodeAt(0)));
    };
    result.keys=Array.from(root.querySelectorAll('[data-setting]'),el=>el.dataset.setting).sort();
    result.titles=cards.map(c=>c.querySelector('h2').textContent);
    result.locale=Zotero.locale;
    result.dark=w.matchMedia('(prefers-color-scheme: dark)').matches;
    const tabs=Array.from(root.querySelectorAll('[role=tab]'));
    const panels=Array.from(root.querySelectorAll('[role=tabpanel]'));
    const group=key=>doc.getElementById('mindflow-group-'+key);
    const active=()=>tabs.findIndex(tab=>tab.getAttribute('aria-selected')==='true');
    const shortcut=key=>root.querySelector('[data-mirror="mindflow-pref-'+key+'"]');
    const keypress=key=>tabs[active()].dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
    const select=async i=>{tabs[i].click();await delay(60);};
    const show=async key=>{
      const card=group(key);
      const i=panels.findIndex(p=>p.contains(card));
      await select(i);
      for(const c of panels[i].querySelectorAll('details')) c.open=c===card;
      await delay(100);
    };
    check(result.keys.length===43&&new Set(result.keys).size===43,'43 distinct preferences');
    check(result.titles.every(Boolean)&&get('status').textContent,'Localized headings and status');
    check(tabs.length===6&&panels.length===6&&active()===0&&tabs.every(t=>t.textContent.trim()),'Overview is the initial tab');
    const links=Array.from(root.querySelectorAll('footer a[href]'),a=>a.getAttribute('href'));
    const repository='https://github.com/groele/Zotero-AtlasFlow';
    check(links.includes(repository)&&links.includes(repository+'/releases')&&
      links.every(url=>url===repository||url.startsWith(repository+'/')),'Footer points only to AtlasFlow');
    check(root.querySelector('[data-l10n-id="mindflow-pref-title"]')?.textContent.trim()==='Zotero AtlasFlow',
      'Preferences use the AtlasFlow display name');
    check(!root.querySelector('details details'),'Only one level of disclosure');
    const preview=doc.getElementById('mindflow-map-preview');
    const summary=key=>doc.getElementById('mindflow-value-'+key);
    const count=()=>JSON.parse(summary('quick').getAttribute('data-l10n-args')).count;
    const change=(key,value)=>{
      get(key).value=value;
      get(key).dispatchEvent(new w.Event('change',{bubbles:true}));
    };
    check(preview.querySelector('svg')&&preview.getAttribute('aria-label'),'Localized live preview');
    const initialMap=preview.dataset.preview;
    check([...root.querySelectorAll('.mindflow-summary-value')].every(el=>el.textContent.trim()),'Localized group summaries');
    result.tabs=tabs.map(t=>t.textContent.trim());
    result.heights=[];
    for(const narrow of [false,true]){
      if(narrow)root.style.width='390px';
      for(const [i,panel] of panels.entries()){
        await select(i);
        const groups=Array.from(panel.querySelectorAll('details'));
        check(active()===i&&panels.filter(p=>!p.hidden).length===1&&!panel.hidden&&tabs.filter(t=>t.tabIndex===0).length===1,'Visible tab '+i);
        check(groups[0].open&&groups.filter(g=>g.open).length===1,'Only the initial group is open '+i);
        if(!narrow)result.heights.push(Math.round(box(root).height));
        if(i===0){
          const rows=[...root.querySelectorAll('.mindflow-quick-row')];
          check(tabs.every(t=>box(t).height>=34),'Tab target height at '+root.clientWidth);
          check((box(rows[0]).top===box(rows[1]).top)===!narrow,'Shortcut columns at '+root.clientWidth);
          check(rows.every(row=>{
            const jump=box(row.querySelector('button'));
            const input=box(row.querySelector('[role=switch]'));
            const text=box(row.querySelector('.mindflow-quick-copy'));
            return jump.left<=text.left&&jump.top<=text.top&&jump.bottom>=text.bottom&&jump.right>=text.right&&jump.right<input.left&&input.height>=24;
          }),'Separate hit targets at '+root.clientWidth);
        }
        if(i===3)check(box(preview).width>0,'Editor preview at '+root.clientWidth);
        if(!narrow||i===0)await shot('preferences-'+(narrow?'narrow':panel.id.slice('mindflow-panel-'.length)));
        if(narrow&&i===3)await shot('preferences-editor-narrow');
        for(const c of groups){
          c.open=true;
          await delay(40);
          check(c.clientWidth>0&&c.scrollWidth<=c.clientWidth+1&&root.scrollWidth<=root.clientWidth+1,
            (narrow?'Narrow ':'Wide ')+c.id);
          if(!narrow&&c!==groups[0]){
            groups[0].open=false;
            await shot('preferences-'+c.id.slice('mindflow-group-'.length));
            groups[0].open=true;
          }
          c.open=c===groups[0];
        }
      }
      keypress('Home');check(active()===0,'Home navigation');
      keypress('ArrowRight');check(active()===1,'Right navigation');
      if(narrow){
        keypress('ArrowDown');check(active()===4,'Down to next row');
        keypress('ArrowUp');check(active()===1,'Up to previous row');
      }
      keypress('End');check(active()===5,'End navigation');
      keypress('ArrowRight');check(active()===0,'Wrap to first tab');
    }
    root.style.width='670px';
    await select(0);
    const rows=Array.from(root.querySelectorAll('.mindflow-quick-row'));
    check(box(rows[0]).top===box(rows[1]).top&&rows.every(row=>row.scrollWidth<=row.clientWidth+1),'Medium overview fits two columns');
    await shot('preferences-medium');
    root.style.removeProperty('width');
    await delay(100);
    const shortcuts=Array.from(root.querySelectorAll('[data-mirror]'));
    check(shortcuts.length===6,'Six shortcuts');
    for(const input of shortcuts){
      const target=doc.getElementById(input.dataset.mirror);
      const saved=target.checked;
      check(input.checked===saved&&!input.disabled,'Initial match '+target.id);
      const before=count();
      input.click();await delay(80);
      check(count()===before+(saved?-1:1),'Live count '+target.id);
      check(target.checked===!saved&&input.checked===target.checked,'Overview changes '+target.id);
      const jump=input.closest('.mindflow-quick-row').querySelector('button');
      jump.click();await delay(70);
      const card=doc.getElementById(jump.getAttribute('aria-controls'));
      check(card.open&&card.contains(target)&&panels[active()].contains(card)&&box(target).width>0,'Jump to '+target.id);
      target.click();await delay(80);
      check(target.checked===saved&&input.checked===saved,'Details change '+target.id);
      await select(0);
    }
    await select(4);
    check(group('snapshots').open&&group('cloud').open,'Open groups persist across tabs');
    await show('canvas');
    const theme=get('defaultThemeId').value;
    const originalPath=()=>preview.querySelector('path').getAttribute('d');
    const path=originalPath();
    change('defaultThemeId','forest-green');
    change('defaultLayout','logic-right');
    check(preview.dataset.preview.includes('forest-green')&&path!==originalPath(),'Theme and layout update the miniature');
    change('curveStyle','straight');
    check(originalPath().includes(' L '),'Straight line preview');
    change('curveStyle','rounded');
    change('defaultLayout','org-down');
    check(originalPath().includes(' q'),'Rounded vertical preview');
    change('canvasBackground','grid');
    check(preview.dataset.pattern==='grid','Grid preview');
    await shot('preferences-custom');
    get('rainbowBranches').click();
    const colors=new Set([...preview.querySelectorAll('path')].map(p=>p.getAttribute('stroke')));
    check(colors.size===1,'Single color preview');
    get('rainbowBranches').click();
    change('defaultThemeId',theme);
    change('defaultLayout','mindmap');
    change('curveStyle','bezier');
    change('canvasBackground','dots');
    check(initialMap===preview.dataset.preview,'Initial preview restored');
    await show('buttons');
    for(const [button,field] of [['templates','toolbarTemplatesPlacement'],['export','toolbarExportPlacement']]){
      const toggle=get('toolbarButtons-'+button),placement=get(field);
      const value=placement.value;
      toggle.click();
      check(placement.disabled,'Placement disabled '+button);
      toggle.click();
      check(!placement.disabled&&placement.value===value,'Placement preserved '+button);
    }
    await show('archive');
    check(Array.from(root.querySelectorAll('.mindflow-check-label,.mindflow-form-label')).every(n=>n.textContent.trim()),'Every setting has a visible label');
    const auto=get('projectAutoArchive');
    check(!auto.checked,'Topics are local by default');
    auto.click();await delay(150);
    check(Zotero.Prefs.get('extensions.mindflow.projectAutoArchive',true)===true,'Archive switch saved');
    Zotero.Prefs.set('extensions.mindflow.projectAutoArchive',false,true);
    await delay(200);
    check(!auto.checked&&!shortcut('projectAutoArchive').checked,'External archive change reflected');
    await show('snapshots');
    const interval=get('autoSnapshotIntervalMinutes');
    get('autoSnapshotEnabled').click();await delay(100);
    check(interval.disabled,'Snapshot interval disabled');
    const measure=doc.createElementNS('http://www.w3.org/1999/xhtml','canvas').getContext('2d');
    measure.font=w.getComputedStyle(interval).font;
    check(measure.measureText(interval.selectedOptions[0].textContent).width<box(interval).width-30,'Snapshot frequency fits the select');
    get('autoSnapshotEnabled').click();
    check(!interval.disabled,'Snapshot interval re-enabled');
    await show('cloud');
    const server=get('webdav-serverUrl');
    const base=box(group('cloud')).left;
    result.grid=[get('webdav-enabled'),get('webdav-enabled').nextElementSibling,server.closest('.mindflow-form-row')].map(n=>Math.round(box(n).left-base));
    check(result.grid.every((x,i)=>Math.abs(x-[16,40,40][i])===0),'Checkbox and child grid');
    check(server.disabled,'WebDAV starts disabled');
    get('webdav-enabled').click();
    check(!server.disabled,'WebDAV fields enabled');
    const eye=group('cloud').querySelector('.mindflow-icon-btn');
    check(eye.getAttribute('aria-label')&&eye.title,'Accessible password control');
    eye.click();
    check(get('webdav-password').type==='text'&&eye.getAttribute('aria-pressed')==='true','Visibility reflected in eye control');
    const key='mindflow.mindflow_app_settings';
    const config=JSON.parse(Zotero.Prefs.get(key,true));
    config.webdav.enabled=false;
    Zotero.Prefs.set(key,JSON.stringify(config),true);
    await delay(200);
    check(server.disabled,'External WebDAV change reflected');
    check(get('webdav-password').type==='password'&&eye.disabled&&eye.getAttribute('aria-pressed')==='false','WebDAV disable conceals password');
    await show('analysis');
    check(doc.getElementById('mindflow-pref-aiMaxPdfPages').options.length===3,'AI limit choices');
    get('projectResume').click();
    check(!Zotero.Prefs.get('extensions.mindflow.projectResume',true),'Resume switch persisted');
    await show('reset');
    const confirm=w.confirm;
    try {
      w.confirm=()=>true;
      doc.getElementById('mindflow-btn-reset-defaults').click();
    } finally {w.confirm=confirm;}
    await delay(300);
    check(get('webdav-serverUrl').disabled&&!get('autoSnapshotIntervalMinutes').disabled&&!get('projectAutoArchive').checked,'Reset restores dependencies');
    check(get('projectResume').checked,'Resume reset');
    check(get('status').getAttribute('data-l10n-id')==='mindflow-pref-status-reset','Reset confirmed');
    check(active()===5&&shortcut('projectResume').checked&&!shortcut('webdav-enabled').checked,'Reset preserves current tab and refreshes shortcuts');
    await select(0);
    shortcut('autoSnapshotEnabled').click();
    check(get('autoSnapshotIntervalMinutes').disabled,'No duplicate event handlers after reset');
    const search=doc.getElementById('prefs-search');
    const query=text=>{
      search.value=text;
      search.dispatchEvent(new w.Event('command',{bubbles:true}));
    };
    const sourceLabel=get('aiMaxPdfPages').closest('.mindflow-form-row').querySelector('label').textContent;
    const openBefore=cards.map(g=>g.open);
    query(sourceLabel);
    await wait(()=>box(get('aiMaxPdfPages')).width>0);
    await delay(700);
    check(box(get('aiMaxPdfPages')).width>0&&group('analysis').open,'Native search exposes a folded entry on another tab');
    check(!box(get('projectAutoArchive')).width,'Search omits unrelated settings');
    query('');
    await delay(250);
    check(active()===0&&panels.filter(p=>!p.hidden).length===1&&cards.every((g,i)=>g.open===openBefore[i]),'Native search restores current tab and groups');
    check(observed.size===observerCount,'Reset keeps exactly one set of observers');
    w.close();
    await wait(()=>w.closed);
    await delay(350);
    check(observed.size===baseline.size&&[...observed].every(id=>baseline.has(id)),'Closing removes all pane observers');
    host.openPreferencesPane(win);
    w=await wait(()=>Array.from(Services.wm.getEnumerator(null)).find(x=>!x.closed&&x.location.href.includes('preferences/preferences.xhtml')));
    await wait(()=>w.document.getElementById('mindflow-pref-projectAutoArchive'));
    check(observed.size===observerCount,'Reopening binds one set of observers');
    w.close();
    await wait(()=>w.closed);
    await delay(350);
    check(observed.size===baseline.size&&[...observed].every(id=>baseline.has(id)),'Second close leaves no stale observer');
    result.pass=true;
  }catch(e){result.error=String(e);result.stack=e.stack;result.body=w?.document?.getElementById('mindflow-preferences-pane')?.textContent?.slice(0,400);}
  Zotero.Prefs.registerObserver=registerObserver;
  Zotero.Prefs.unregisterObserver=unregisterObserver;
  await IOUtils.writeUTF8(PathUtils.join(dir,'preferences.json'),JSON.stringify(result,null,2));
  if(w&&!w.closed)w.close();
  Services.startup.quit(Services.startup.eAttemptQuit);
})();
