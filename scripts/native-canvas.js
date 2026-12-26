// Loaded only in a synthetic library by the native test launcher.
(async()=>{
  const dir=Zotero.DataDirectory.dir;
  if(!dir.includes('native-test-'))throw Error('Isolated profile required');
  const report={pass:false,checks:[],version:Zotero.version,errors:[]};
  // Diagnostics never store item bodies, request payloads or error messages.
  const monitor=(view,scope)=>{
    for(const type of ['error','unhandledrejection']) view.addEventListener(type,event=>{
      const cause=event.error||event.reason;
      report.errors.push({scope,type,stage:report.checks.length,
        name:cause?.name||typeof cause,lines:(cause?.stack||'').match(/:\d+:\d+$/gm)?.slice(0,4)});
    });
  };
  const wait=async(fn,label)=>{
    for(let i=0;i<180;i++){const value=await fn();if(value)return value;await Zotero.Promise.delay(120);}
    throw Error(label);
  };
  const check=(test,label)=>{if(!test)throw Error(label);report.checks.push(label);};
  try{
    const win=await wait(()=>Zotero.getMainWindow()?.Zotero_Tabs&&Zotero.getMainWindow(),'tabs');
    const tabs=win.Zotero_Tabs, host=Zotero.MindFlow;
    monitor(win,'main');
    const frame=()=>tabs.getTabContent(tabs.selectedID)?.querySelector('iframe');
    const paper=async title=>{
      const item=new Zotero.Item('journalArticle');item.setField('title',title);
      item.setField('date','2026');await item.saveTx();return item;
    };
    const first=await paper('偏振光谱与晶轴标定'),second=await paper('层间耦合的光学探测');
    const open=items=>host.openMindFlow({mode:'create_from_selection',items,forceNew:true},win);
    const pdf=new Zotero.Item('attachment');
    pdf.parentID=first.id;
    pdf.attachmentLinkMode=Zotero.Attachments.LINK_MODE_IMPORTED_FILE;
    pdf.attachmentContentType='application/pdf';
    pdf.attachmentPath='storage:source.pdf';
    await pdf.saveTx();
    open([pdf,first]);
    await wait(()=>host.getMindflowAttachments(first).length===1,'single-paper archive');
    await host._archiveWriteQueue;
    check(host.getMindflowAttachments(second).length===0,'Only the selected source owns the paper map');
    check(host.getMindflowAttachments(first).length===1,'PDF and its parent resolve to the same source');
    open([first,second]);
    const topic=await wait(async()=>{
      const list=await host.workspaceStorage('listDocs');
      return list.find(x=>x.id.startsWith('topic_'));
    },'multiple papers form one topic');
    const saved=JSON.parse(await host.workspaceStorage('get',{key:'mindflow_doc_'+topic.id}));
    check(new Set(saved.metadata.zoteroItemKeys).size===2 && !saved.metadata.zoteroItemKey,'Topic references both papers without choosing a parent');
    await Zotero.Promise.delay(1200);
    check(!Zotero.Prefs.get('extensions.mindflow.unlinkedContainerItemKey',true),'No automatic shared archive');
    check(host.getMindflowAttachments(first).length===1 && host.getMindflowAttachments(second).length===0,'Topic did not add an attachment to either source');
    const folder=PathUtils.join(dir,'local-exports');
    await IOUtils.makeDirectory(folder,{ignoreExisting:true});
    Zotero.Prefs.set('extensions.mindflow.customSavePath',folder,true);
    const previous=await host.workspaceStorage('listDocs');
    host.openMindFlow({mode:'create_blank',forceNew:true},win);
    const blank=await wait(async()=>(await host.workspaceStorage('listDocs')).find(d=>!previous.some(p=>p.id===d.id)),'blank document');
    const local=await wait(async()=>await host.workspaceStorage('localCopyInfo',{id:blank.id}).then(r=>r?.file),'standalone copy');
    const copy=JSON.parse(await IOUtils.readUTF8(local));
    check(copy.id===blank.id && !copy.metadata?.zoteroItemKey && local.startsWith(folder),'Blank map is stored in the selected local folder');
    check(!Zotero.Prefs.get('extensions.mindflow.unlinkedContainerItemKey',true),'Blank map creates no orphan attachment');
    Zotero.Prefs.clear('extensions.mindflow.customSavePath',true);
    let counter=0;
    const branch=(text,...children)=>({id:'node_'+(++counter),text,children,isExpanded:true});
    const root=branch('双层材料的光学响应',
      branch('样品与堆垛',branch('厚度与层数'),branch('层间相对位移')),
      branch('偏振拉曼',branch('晶轴方向标定'),branch('振动模式归属'),branch('角度依赖拟合')),
      branch('二次谐波',branch('偏振选择定则'),branch('畴边界定位')),
      branch('激子光谱',branch('峰位与线宽'),branch('温度依赖')),
      branch('交叉验证',branch('空间配准'),branch('对照样品')),
      branch('后续实验',branch('门电压扫描'),branch('复测与误差分析')));
    const commit=async(id,title,root)=>host.workspaceStorage('commitDocument',{expectedRevision:0,doc:{
      id,title,revision:0,createdAt:Date.now(),updatedAt:Date.now(),themeId:'research',layoutType:'mindmap',root,
      metadata:id.startsWith('topic_')?{projectArchive:true,mindflowUnlinkedContainer:true}:{}
    }});
    await commit('doc_reference','光谱采集与处理',branch('光谱处理',branch('校准'),branch('背景扣除'),branch('拟合')));
    await commit('doc_outline','组会报告大纲',branch('报告大纲',branch('问题'),branch('方法'),branch('实验结果')));
    for (const [i, documentId] of [[1,'doc_reference'],[5,'doc_outline']]) {
      Object.assign(root.children[i],{projectMember:true,internalLink:{documentId}});
    }
    const current=await commit('topic_f1001000-2030-4aba-b040-200003002300','双层材料的光学响应',root);
    host.openMindFlow({mode:'open_document',doc:current,workspaceDocumentId:current.id,forceNew:true},win);
    const f=await wait(()=>frame()?.contentDocument?.querySelector('span[title="空间配准"]')&&frame(),'study map');
    const doc=f.contentDocument;
    monitor(f.contentWindow,'workspace');
    check(!('doc' in tabs._tabs.find(t=>t.id===tabs.selectedID).data),'Document body excluded from host notifications');
    const studyFrame=f;
    const shot=async(name,width,height,f=studyFrame,doc=f.contentDocument)=>{
      f.style.cssText='position:fixed;top:0;left:0;width:'+width+'px;height:'+height+'px;z-index:999999';
      // Wait for the nested browsing context to take its new size before sampling.
      await wait(()=>f.contentWindow.innerWidth===width&&f.contentWindow.innerHeight===height,'frame resized');
      if(name==='topics')await wait(()=>doc.querySelectorAll('.mf-preview svg text').length>=6,'visible map previews');
      if(name==='canvas'||name==='properties'||name==='location'){
        await wait(()=>{
          const box=doc.querySelector('.af-canvas').getBoundingClientRect();
          const rootBox=doc.querySelector('span[title="双层材料的光学响应"]').getBoundingClientRect();
          return Math.abs((box.top+box.bottom-rootBox.top-rootBox.bottom)/2)<30 &&
            Math.abs((box.left+box.right-rootBox.left-rootBox.right)/2)<60;
        },name+' centered after resize');
        check(true,name+' centered after resize');
      }
      await Zotero.Promise.delay(440);
      check(doc.documentElement.scrollWidth<=width,name+' fits viewport');
      if(name==='canvas'||name==='properties'){
        const area=doc.querySelector('.af-canvas').getBoundingClientRect();
        const nodes=[root, ...root.children, ...root.children.flatMap(n=>n.children)];
        const boxes=nodes.map(n=>doc.querySelector('span[title="'+n.text+'"]').getBoundingClientRect());
        check(boxes.every(b=>b.width>0&&b.left>=area.left&&b.right<=area.right&&b.top>=area.top&&b.bottom<=area.bottom),
          name+' · every label inside the visible drawing area');
        const toolbar=doc.querySelector('.af-node-tools').getBoundingClientRect();
        check(boxes.every(b=>b.bottom<toolbar.top || b.top>toolbar.bottom || b.left>toolbar.right || b.right<toolbar.left),
          name+' · node controls do not cover a label');
      }
      const canvas=win.document.createElementNS('http://www.w3.org/1999/xhtml','canvas');
      canvas.width=width;canvas.height=height;
      canvas.getContext('2d').drawWindow(f.contentWindow,0,0,width,height,'rgb(255,255,255)');
      await IOUtils.write(PathUtils.join(dir,name+'.png'),Uint8Array.from(win.atob(canvas.toDataURL('image/png').split(',')[1]),c=>c.charCodeAt(0)));
    };
    if(!doc.querySelector('.af-library'))doc.querySelector('button[aria-label="文档库"]').click();
    await wait(()=>doc.querySelector('.af-filters'),'switcher');
    const filters=doc.querySelectorAll('.af-filters button');
    const kinds=['all','library','project','free'];
    await wait(()=>kinds.slice(1).every(kind=>doc.querySelector('.af-entry[data-kind="'+kind+'"]')),'library summaries loaded');
    for(const i of [1,2,3,0]){
      filters[i].click();
      await wait(()=>filters[i].getAttribute('aria-pressed')==='true'&&doc.querySelector('.af-entry'),'active filter '+i);
      const rows=[...doc.querySelectorAll('.af-entry')];
      check(i===0?kinds.slice(1).every(k=>rows.some(r=>r.dataset.kind===k)):
        rows.length>0&&rows.every(r=>r.dataset.kind===kinds[i]),'Document filter '+kinds[i]);
    }
    await shot('canvas',1440,840);
    const surface = text=>doc.querySelector('span[title="'+text+'"]').closest('.absolute.select-none');
    const color = text=>f.contentWindow.getComputedStyle(surface(text)).backgroundColor;
    check(color(root.text)==='rgb(18, 103, 245)','The paper theme renders its vivid blue root');
    check(new Set(root.children.map(node=>color(node.text))).size===6,'All six branches have distinct background colors');
    doc.querySelector('span[title="角度依赖拟合"]').click();await Zotero.Promise.delay(200);
    check(!doc.querySelector('.mindflow-inspector'),'Selecting a node leaves both sides stable');
    doc.querySelector('.af-details').click();
    await wait(()=>doc.querySelector('.mindflow-inspector'),'inspector');
    await shot('properties',1440,840);
    doc.querySelector('.af-details').click();
    doc.querySelector('.af-location').click();
    await wait(()=>doc.querySelector('.af-location-pop .af-archive'),'archive command');
    check(doc.querySelector('.af-location-pop').textContent.includes('workspace'),'Local workspace location disclosed');
    await shot('location',1150,730);
    doc.querySelector('.af-location-pop .af-archive').click();
    await wait(async()=>await host.workspaceStorage('get',{key:'mindflow_receipt_'+current.id}),'manual archive receipt');
    const archive=await host.ensureUnlinkedMapContainer();
    check(host.getMindflowAttachments(archive).length===1,'Only requested topic archived, other standalone maps stay local');
    doc.querySelector('.mf-brand').click();
    await wait(()=>doc.querySelector('.mf-actions .af-archive'),'topic overview');
    await shot('topics',1150,730);
    // Exercise the packaged React view and the real Zotero preparation channel.
    // Only the provider is synthetic. No network, no personal library.
    const runtime=host.wrappedJSObject||host;
    const originals=[runtime.getAIModels,runtime.analyzePaperWithAI,runtime.workspaceStorage];
    let calls=0,attempts=0;
    const supplied='我们利用偏振分辨光谱分析双层材料的光学响应，比较不同温度和晶轴方向下的发光峰位与偏振对比度，并用独立样品重复测量。';
    try{
      runtime.getAIModels=()=>[];
      runtime.analyzePaperWithAI=async(ref,options)=>{
        calls++;
        check(options.sources.abstract&&!options.sources.pdf&&!options.sources.notes&&!options.sources.highlights&&
          !options.sources.comments&&options.analysisFocus==='abstract','Only the reviewed sources reach the provider');
        return {title:second.getField('title'),zoteroUri:ref,libraryID:second.libraryID,
          sourceScope:{hasAbstract:true,noteCount:0,annotationCount:0,pdfTruncated:false,pdfState:'未读取',templateId:options.templateId},
          sections:{findings:[{text:'比较了不同温度下的发光峰位',basis:'paper',source:'abstract',verification:'matched',quote:'不同温度和晶轴方向下的发光峰位'},
            {text:'是否需要更多样品来区分温度和晶轴方向的影响',basis:'unresolved',source:'none',quote:''}]}};
      };
      host.openMindFlow({mode:'ai_analyze',items:[second],forceNew:true},win);
      const a=await wait(()=>frame()?.contentDocument?.querySelector('.ar-dialog')&&frame(),'open guided analysis');
      const ad=a.contentDocument,view=a.contentWindow;
      monitor(view,'review');
      check(!('items' in tabs._tabs.find(t=>t.id===tabs.selectedID).data),'Paper body excluded from host notifications');
      const el=selector=>ad.querySelector(selector);
      const get=selector=>wait(()=>el(selector),selector);
      const click=async selector=>{const node=await get(selector);if(node.disabled)throw Error('disabled '+selector);node.click();await Zotero.Promise.delay(140);};
      const snapshot=async(name,w=840,h=760)=>{
        await shot(name,w,h,a,ad);
        const dlg=el('.ar-dialog');
        if(!dlg)return;
        const box=dlg.getBoundingClientRect(),footer=el('.ar-foot').getBoundingClientRect();
        check(box.left>=0&&box.right<=w&&footer.bottom<=h&&el('.ar-body').scrollWidth<=el('.ar-body').clientWidth+1,
          name+' fits without horizontal overflow and keeps the action visible');
        check(!dlg.textContent.includes('ai-step-'),'Translated workflow labels in '+name);
      };
      const input=await get('#ar-abstract');
      check(el('[data-action=apply]').disabled,'Empty abstract cannot start a request');
      await snapshot('analysis-empty',700,650);
      Object.getOwnPropertyDescriptor(view.HTMLTextAreaElement.prototype,'value').set.call(input,supplied);
      input.dispatchEvent(new view.Event('input',{bubbles:true}));
      await wait(()=>!el('[data-action=apply]').disabled,'valid abstract');
      await click('[data-action=apply]');
      await get('[data-source=abstract]');
      check(second.getField('abstractNote')===''&&el('[data-source=abstract]').checked,'Manual text stays local and is selected');
      await click('[data-source=abstract]');
      check(el('[data-action=choose]').disabled,'An empty source selection blocks the next step');
      await click('[data-source=abstract]');
      await click('[data-action=choose]');
      await click('[data-goal=methods]');
      check(el('[data-action=review]').disabled&&!!el('.ar-notice'),'Methods requires full text');
      await click('[data-goal=abstract]');
      await snapshot('analysis-plan');
      await snapshot('analysis-narrow',440,565);
      await click('.ar-presets summary');
      const manage=await get('.ar-presets [aria-haspopup=dialog]');
      manage.focus();
      await click('.ar-presets [aria-haspopup=dialog]');
      const editor=await get('.rp-dialog[open]');
      check(editor.contains(ad.activeElement),'Advanced editor owns focus');
      await snapshot('analysis-presets',790,720);
      await snapshot('analysis-presets-narrow',440,565);
      check(editor.scrollWidth<=editor.clientWidth+1&&editor.querySelector('.rp-body').scrollWidth<=editor.querySelector('.rp-body').clientWidth+1,'Narrow preset editor fits horizontally');
      await click('.rp-chips button');
      const field=el('.rp-dialog textarea');
      check(field.value.length>0,'Preset editor edits a separate draft');
      field.dispatchEvent(new view.KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
      await Zotero.Promise.delay(140);
      check(!el('.rp-dialog')&&ad.activeElement===manage&&!el('.ar-presets textarea').value,'Escape restores focus without applying changes');
      await click('.ar-presets summary');
      await click('[data-action=review]');
      await get('[data-action=model-settings]');
      check(calls===0&&!!el('[data-included=abstract]'),'No model required to review local sources');
      runtime.getAIModels=()=>[{entryId:'mock-local',model:'AtlasFlow Test',host:'localhost',local:true,available:true,
        reasoningSupported:false,reasoningOptions:[{id:'default',label:'模型默认'}]}];
      await click('[data-recheck]');
      await get('[data-action=start]');
      check(calls===0&&!!el('[data-included=abstract]'),'Provider recheck preserves selections and sends nothing');
      await snapshot('analysis-review');
      runtime.workspaceStorage=async function(op,payload){
        if(op==='commitDocument'&&payload?.doc?.metadata?.aiDraft&&++attempts===1)throw Error('Synthetic write failure');
        return originals[2].call(host,op,payload);
      };
      await click('[data-action=start]');
      await get('[data-action=retry-save]');
      await click('[data-action=retry-save]');
      await get('.af-draft');
      check(calls===1&&attempts===2,'Retrying a local draft save never calls the model again');
      await click('[data-next-claim]');
      await get('.mindflow-inspector');
      check(host.getMindflowAttachments(second).length===0,'Review opens on the local draft without archiving');
      await snapshot('analysis-draft',1300,780);
      check(el('.af-draft').textContent.includes('待核对标记 1'),'Draft review flags match the generated map');
      await click('.af-draft button:last-child');
      await wait(()=>host.getMindflowAttachments(second).length===1&&!el('.af-draft'),'reviewed draft archived');
      check(host.getMindflowAttachments(second).length===1,'Only explicit confirmation archives the draft');
    }finally{
      [runtime.getAIModels,runtime.analyzePaperWithAI,runtime.workspaceStorage]=originals;
    }
    report.pass=true;
  }catch(error){report.error=String(error);report.stack=error.stack;}
  await IOUtils.writeUTF8(PathUtils.join(dir,'canvas.json'),JSON.stringify(report,null,2));
  Services.startup.quit(Services.startup.eAttemptQuit);
})();
