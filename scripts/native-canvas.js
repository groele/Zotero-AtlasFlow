// Loaded only in a synthetic library by the native test launcher.
(async()=>{
  const dir=Zotero.DataDirectory.dir;
  if(!dir.includes('native-test-'))throw Error('Isolated profile required');
  const report={pass:false,checks:[],version:Zotero.version};
  const wait=async(fn,label)=>{
    for(let i=0;i<180;i++){const value=await fn();if(value)return value;await Zotero.Promise.delay(120);}
    throw Error(label);
  };
  const check=(test,label)=>{if(!test)throw Error(label);report.checks.push(label);};
  try{
    const win=await wait(()=>Zotero.getMainWindow()?.Zotero_Tabs&&Zotero.getMainWindow(),'tabs');
    const tabs=win.Zotero_Tabs, host=Zotero.MindFlow;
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
    const shot=async(name,width,height)=>{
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
    for(const i of [1,2,3,0]){
      filters[i].click();await Zotero.Promise.delay(180);
      check(doc.querySelectorAll('.af-entry').length>0,'Document filter '+i);
    }
    await shot('canvas',1440,840);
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
    report.pass=true;
  }catch(error){report.error=String(error);report.stack=error.stack;}
  await IOUtils.writeUTF8(PathUtils.join(dir,'canvas.json'),JSON.stringify(report,null,2));
  Services.startup.quit(Services.startup.eAttemptQuit);
})();
