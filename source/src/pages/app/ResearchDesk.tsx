import { MapPreview } from './MapPreview';
import { MindFlowMark } from '../../components/brand/MindFlowMark';
import { LayoutGrid, List, ArrowRight, Clock3, Quote, RefreshCw, FolderInput, Layers, LibraryBig, FolderPlus, SearchX } from 'lucide-react';
import { msg } from '../../services/projects/messages';
import { inspectSources, mergeSources } from '../../services/projects/sources';
import { SourceBoard } from './SourceBoard';
import { updateNode } from '../../core/model/treeOps';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, ChevronRight, FileText, FolderOpen, Library, Maximize2, Network, Plus, Search, Workflow, X } from 'lucide-react';
import { StorageService as store, type DocumentSummary } from '../../services/storage/storageService';
import { safeStorage } from '../../services/storage/safeStorage';
import { createResearchDocument, isProject, linkMaps, members, outline } from '../../services/projects/project';
import { archiveNow, archivedRevision, archiveStatus, drain, resumeArchive, watchArchive } from '../../services/projects/archive';
import { convertZoteroItemToNode, getZoteroInstance, getZoteroSelectionSnapshot, openZoteroUri } from '../../services/zotero/zoteroBridge';
import type { MindMapDocument, MindMapNode } from '../../core/model/types';
import { generateId } from '../../core/model/treeOps';
import type { AppContext } from './appContext';
import { useReadingPosition } from './useReadingPosition';
import './research.css';
import './catalog.css';
import './editor.css';
import './workspace.css';
import './canvas-workspace.css';
import { SaveLocation } from './SaveLocation';
import { Archive } from 'lucide-react';

type View = 'overview'|'papers'|'map'|'writing';
const tabs = [['overview',msg('overview'),Library],['papers',msg('papers'),BookOpen],['map',msg('map'),Workflow],['writing',msg('writing'),FileText]] as const;
const latest = 'mindflow_last_topic';
const modified=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const remember = (value:string)=>{ try {safeStorage.setItem(latest,value);} catch { /* optional preference */ } };
export function ResearchDesk({ctx}:{ctx:AppContext}) {
  const current:MindMapDocument=ctx.doc;
  const [view,setView]=useState<View>('map');
  const [topics,setTopics]=useState<MindMapDocument[]>([]);
  const [all,setAll]=useState<DocumentSummary[]>([]);
  const [active,setActive]=useState(()=>safeStorage.getItem(latest)||'');
  const [checked,setChecked]=useState<string[]>([]);
  const [grid,setGrid]=useState(()=>safeStorage.getItem('mindflow_map_view')!=='list');
  const changeView=(next:boolean)=>{
    setGrid(next);
    try { safeStorage.setItem('mindflow_map_view',next?'grid':'list'); } catch { /* preference only */ }
  };
  const [query,setQuery]=useState('');
  const [report,setReport]=useState('');
  const [review,setReview]=useState(false);
  const [epoch,refreshSources]=useState(0);
  useEffect(()=>{setReport('');setReview(false);},[active,view==='map']);
  const [name,setName]=useState('');
  const [creating,setCreating]=useState<'map'|'topic'|null>(null);
  const [mode,setMode]=useState<'members'|'unfiled'|'all'>('members');
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState(archiveStatus);
  const sequence=useRef(0);
  const topic=topics.find(d=>d.id===active);
  const byTopic=useMemo(()=>new Map(topics.map(t=>[t.id,members(t)])),[topics]);
  const ids=useMemo(()=>byTopic.get(active)||[],[active,byTopic]);
  const membership=useMemo(()=>new Set(ids),[ids]);
  const assigned=useMemo(()=>new Set([...byTopic.values()].flat()),[byTopic]);
  const maps=useMemo(()=>all.filter(d=>!isProject(d.id)).sort((a,b)=>b.updatedAt-a.updatedAt),[all]);
  const term=query.trim().toLocaleLowerCase();
  const filtered=useMemo(()=>view!=='overview'?[]:maps.filter(d=>
    (mode==='all'||(mode==='unfiled'?!assigned.has(d.id):membership.has(d.id))) &&
    (!term||[d.title,d.zoteroItemTitle].some(value=>typeof value==='string'&&value.toLocaleLowerCase().includes(term)))
  ),[maps,assigned,membership,term,mode,view]);
  const selectable=new Set(filtered.filter(m=>!m.corrupt&&(mode==='members'||!membership.has(m.id))).map(m=>m.id));
  const selected=new Set(checked.filter(id=>selectable.has(id)));
  const panel=view!=='map' && !ctx.isZenMode && !ctx.isGraphOpen;
  const position=useReadingPosition(ctx,topic,view,setView);
  async function refresh() {
    const token=++sequence.current;
    const currentId=ctx.currentDocIdRef.current;
    const docs=await store.getDocumentList();
    const list=await Promise.all(docs.filter(d=>isProject(d.id)&&!d.corrupt).map(async d=>{
      try { return await store.getDocument(d.id,{trackRevision:false}); }
      catch (error) { if(token===sequence.current)fail(error); return null; }
    }));
    if(token!==sequence.current) return;
    const valid=list.filter((d):d is MindMapDocument=>!!d);
    setAll(docs); setTopics(valid);
    setActive(old=>{
      const linked=valid.filter(t=>t.id===currentId||members(t).includes(currentId));
      return linked.find(t=>t.id===old)?.id || linked[0]?.id || valid.find(t=>t.id===old)?.id || valid[0]?.id || '';
    });
  }
  const fail=(e:unknown)=>setError(e instanceof Error?e.message:String(e));
  useEffect(()=>{void refresh().catch(fail);},[current.id,isProject(current.id)?current.revision:0]);
  useEffect(()=>{
    const stop=watchArchive(()=>{
      const next=archiveStatus();
      setStatus(next);
    });
    void resumeArchive().catch(fail);
    const controller=new AbortController();
    let paused=archiveStatus().paused;
    window.addEventListener('focus',()=>{
      const next=archiveStatus();
      if(paused&&!next.paused) void resumeArchive().catch(fail);
      paused=next.paused;
      setStatus(next);
    },{signal:controller.signal});
    return ()=>{controller.abort();stop();};
  },[]);
  useEffect(()=>{
    if(!panel)return;
    const shell=ctx.containerRef.current?.closest('.mindflow-app');
    const hidden=Array.from(shell?.querySelectorAll('.mindflow-toolbar,.mf-editor') || []) as HTMLElement[];
    hidden.forEach(el=>{el.inert=true;});
    const controller=new AbortController();
    window.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!e.isComposing){
        e.preventDefault();
        if(creating)setCreating(null);
        else if(query){setQuery('');setChecked([]);}
        else setView('map');
      }
      e.stopPropagation();
    },{capture:true,signal:controller.signal});
    return ()=>{controller.abort();hidden.forEach(el=>{el.inert=false;});};
  },[panel,creating,!!query]);
  function browse(next:typeof mode){
    setMode(next);setView('overview');setChecked([]);setCreating(null);setQuery('');setReport('');
  }
  function newTopic(){browse('members');setCreating('topic');setName('');}
  async function run(action:()=>Promise<void>) {
    if(busy)return;
    setBusy(true);setError('');
    try { if(await ctx.flushCurrentDocument()) await action(); else setError(msg('flush')); }
    catch(e){fail(e);} finally{setBusy(false);}
  }
  async function show(next:View) {
    if(next!=='map') await refresh();
    if(next==='overview')setMode('members');
    setReview(false);
    setCreating(null);setChecked([]);setQuery('');setView(next);
    ctx.setIsGraphOpen(false);
  }
  async function editTopic(change:(d:MindMapDocument)=>MindMapDocument) {
    if(!topic)throw new Error(msg('required'));
    const base=await store.getDocument(topic.id,{trackRevision:false});
    if(!base || base.revision!==topic.revision){await refresh();throw new Error(msg('conflict'));}
    const next=change(base);
    if(next===base)return;
    if(ctx.currentDocIdRef.current!==current.id)throw new Error(msg('conflict'));
    const live=ctx.latestDocRef.current;
    if(current.id===base.id && (live!==ctx.cleanDocRef.current || live.revision!==base.revision))
      throw new Error(msg('conflict'));
    const saved=await store.saveDocumentDirect(next,base.revision||0);
    if(ctx.currentDocIdRef.current===saved.id && ctx.latestDocRef.current===live){
      ctx.historyRef.current.push({root:live.root,relationships:ctx.latestRelationshipsRef.current});
      ctx.syncHistoryState();
      ctx.latestDocRef.current=ctx.cleanDocRef.current=saved;
      ctx.cleanRelationshipsRef.current=ctx.latestRelationshipsRef.current;
      ctx.setDoc(saved);
      ctx.setSaveStatus({state:'saved',message:msg('local')});
    }
    await refresh();
  }
  async function create() {
    const project=creating==='topic';
    const saved=await store.saveDocument(createResearchDocument(name,project));
    setName('');
    if(project){
      await ctx.openDocumentAt(saved.id);
      if(ctx.currentDocIdRef.current!==saved.id)throw new Error(msg('invalid'));
      await refresh();setActive(saved.id);remember(saved.id);setMode('members');setChecked([]);setView('overview');
    } else {
      await editTopic(d=>linkMaps(d,[saved]));
      await open(saved.id);
    }
    setCreating(null);
  }
  async function open(id:string,nodeId?:string) {
    await ctx.openDocumentAt(id,nodeId);
    if(ctx.currentDocIdRef.current!==id)throw new Error(msg('invalid'));
    setView('map');ctx.setIsWelcomeOpen(false);
    ctx.setSaveStatus({state:'saved',message:msg('local')});
    if(window.innerWidth>=1080)ctx.setIsWorkbenchOpen(true);
    if(!nodeId)ctx.setIsPropertySidebarOpen(false);
    if(nodeId)ctx.setIsPropertySidebarOpen(true);
    if(!nodeId) window.requestAnimationFrame(()=>{if(ctx.currentDocIdRef.current===id)ctx.centerCanvas();});
  }
  async function addSources(collection=false){
    setReport('');
    let branches:MindMapNode[]=[];
    if(collection){
      const z=getZoteroInstance();
      const c=z?.getActiveZoteroPane?.()?.getSelectedCollections?.()?.[0];
      if(!c?.key)throw new Error(msg('choose-collection'));
      const group=z.Libraries.get(c.libraryID)?.groupID;
      branches=[{id:generateId(),text:c.name,link:'zotero://select/'+(group?'groups/'+group:'library')+'/collections/'+c.key,children:[]}];
    }else{
      const {items,available}=await getZoteroSelectionSnapshot(true);
      if(!available || items.some(i=>i.sourceReadWarnings?.annotationReadErrors || i.sourceReadWarnings?.noteReadErrors))
        throw new Error(msg('read-failed'));
      if(!items.length)throw new Error(msg('choose-paper'));
      branches=items.map(item=>convertZoteroItemToNode(item));
    }
    let summary='';
    await editTopic(d=>{
      const result=mergeSources(d,branches);
      summary=[msg('added')+' '+result.added,msg('new-excerpts')+' '+result.excerpts,msg('skipped')+' '+result.skipped].join(' · ');
      return result.doc;
    });
    setReport(summary);
    refreshSources(v=>v+1);
  }
  useEffect(()=>{
    if(!panel)return;
    const controller=new AbortController();
    window.addEventListener('focus',()=>refreshSources(v=>v+1),{signal:controller.signal});
    return ()=>controller.abort();
  },[panel]);
  const data=useMemo(()=>topic&&panel&&view!=='writing'?inspectSources(topic.root):
    {groups:[],total:0,sources:0,changed:0},[topic,panel,view,epoch]);
  const rows=panel&&view==='writing'?outline(current.root):[];
  const broken=useMemo(()=>{
    const available=new Set(maps.filter(m=>!m.corrupt).map(m=>m.id));
    return ids.filter(id=>!available.has(id));
  },[maps,ids]);

  if(ctx.isZenMode)return null;
  return <>
    <nav className="mf-strip" aria-label={msg('desk')}>
      <button className="mf-brand" disabled={busy} onClick={()=>void run(()=>show('overview'))}><MindFlowMark className="mf-mark"/><b>{topic && topic.id!==current.id && view==='map' && membership.has(current.id) ? topic.title : msg('topics')}</b><ChevronRight size={14}/></button>
      {tabs.map(([key,label,Icon])=><button key={key} aria-pressed={!ctx.isGraphOpen&&view===key}
        onClick={()=>void run(()=>show(key))}><Icon size={15}/>{label}</button>)}
      <button aria-pressed={ctx.isGraphOpen} onClick={()=>void run(async()=>{setView('map');ctx.setIsGraphOpen(!ctx.isGraphOpen);})}><Network size={16}/>{msg('graph')}</button>
      <span className="mf-flex"/>
      {!!current.revision && archivedRevision(current.id)===current.revision && ctx.cleanDocRef.current===current && status.count===0&&<small role="status">{msg('archived')}</small>}
      {status.count>0 && <button className="mf-retry" title={status.failure} onClick={()=>void drain(true)}>
        {status.failure?msg('retry'):status.paused?msg('pending'):msg('saving')} · {status.count}</button>}
      {!panel&&!ctx.isGraphOpen&&<SaveLocation ctx={ctx}/>}
      <button title={msg('zen')} aria-label={msg('zen')} onClick={()=>{setView('map');ctx.setIsGraphOpen(false);void ctx.toggleZen();}}><Maximize2 size={16}/></button>
    </nav>
    {error && <div className="mf-alert" role="alert">{error}<button aria-label={msg('ai-close')} onClick={()=>setError('')}><X size={15}/></button></div>}
    {panel&&<section className="mf-desk" aria-label={msg('topics')}>
      <aside>
        <button className="mf-new" disabled={busy||creating==='topic'} onClick={newTopic}><Plus size={16}/>{msg('new')}</button>
        <h3>{msg('topics')} · {topics.length}</h3>
        {topics.map(t=><button key={t.id} disabled={busy} title={t.title} aria-pressed={active===t.id&&(view==='papers'||mode==='members')} onClick={()=>{
          void run(async()=>{await position?.(t,false);setActive(t.id);remember(t.id);browse('members');});
        }}><FolderOpen size={15}/><span>{t.title}</span><small>{byTopic.get(t.id)?.length}</small></button>)}
        <h3>{msg('maps')}</h3>
        {(['unfiled','all'] as const).map(k=><button key={k} disabled={busy} aria-pressed={mode===k&&view==='overview'} onClick={()=>browse(k)}>
          {k==='all'?<Layers size={15}/>:<FolderInput size={15}/>}<span>{k==='all'?msg('all'):msg('unfiled')}</span><small>{k==='all'?maps.length:maps.filter(d=>!assigned.has(d.id)).length}</small></button>)}
      </aside>
      <main key={view+mode+active} aria-busy={busy}>
        <div className="mf-heading"><h2>{creating==='topic'?msg('new'):view==='writing'?current.title:view==='papers'? [msg('project-papers'),topic?.title].filter(Boolean).join(' · '):mode==='unfiled'?msg('unfiled'):mode==='all'?msg('all'):topic?.title||msg('start')}</h2>
          <button className="mf-back" title={msg('back')} aria-label={msg('back')} onClick={()=>setView('map')}><X size={17}/></button></div>
        {creating&&<form key={creating} onSubmit={e=>{e.preventDefault();if(name.trim())void run(create);}}>
          <input autoFocus required maxLength={120} value={name} aria-label={msg(creating==='topic'?'project-name':'map-name')} placeholder={creating==='topic'?msg('project-name'):msg('map-name')} onChange={e=>setName(e.target.value)}/>
          <button className="mf-primary" disabled={busy||!name.trim()}>{msg('create')}</button>
          <button type="button" onClick={()=>setCreating(null)}>{msg('cancel')}</button></form>}
        {view==='overview'&&creating!=='topic'&&<>
          {topic&&mode==='members'&&!creating&&<div className="mf-actions">
            <button className="mf-primary" onClick={()=>{setName('');setCreating('map');}}><Plus size={15}/>{msg('new-map')}</button>
            <button onClick={()=>void run(()=>open(topic.id))}><Workflow size={15}/>{msg('links')}</button>
            <button onClick={()=>{setReview(false);setView('papers');}}><LibraryBig size={15}/>{msg('resources')} · {data.sources}</button>
            <button className="af-archive" disabled={busy} title={msg('archive-note')} onClick={()=>void run(async()=>{
              setReport('');await archiveNow(topic);setReport(msg('archived'));await refresh();
            })}><Archive size={15}/>{msg('archive-now')}</button>
            {position&&<button className="mf-resume" onClick={()=>void run(position)}>{msg('continue')}<ArrowRight size={15}/></button>}
          </div>}
          {report&&<div className="af-report" role="status">{report}</div>}
          {topic&&mode==='members'&&<div className="mf-summary">
            <span><Workflow size={15}/><b>{ids.length}</b> {msg('count')}</span><span><Quote size={15}/><b>{data.total}</b> {msg('excerpts')}</span>
            <button data-changed={data.changed>0} onClick={()=>{setReview(true);setView('papers');}}><RefreshCw size={14}/><b>{data.changed}</b> {msg('changes')}</button>
            {broken.length>0&&<strong>{broken.length} {msg('missing')}</strong>}
          </div>}
          {topic&&mode!=='members'&&<div className="af-target" title={topic.title}>
            <FolderInput size={15}/>{msg('add')} <b>{topic.title}</b>
            <button onClick={()=>browse('members')}>{msg('overview')}<ChevronRight size={14}/></button></div>}
          {(topic||mode!=='members')&&<div className="mf-tools af-map-tools">
            <h3><Clock3 size={15}/>{msg('recent')}</h3>
            {topic&&mode==='members'&&maps.some(m=>!m.corrupt&&!membership.has(m.id))&&
              <button className="af-link-existing" disabled={busy} onClick={()=>browse('all')}><FolderPlus size={15}/>{msg('link-existing')}</button>}
            <div className="mf-search"><Search size={15}/><input aria-label={msg('search')} placeholder={msg('search')} value={query} onChange={e=>{setQuery(e.target.value);setChecked([]);}}/>
            {query&&<button aria-label={msg('clear')} onClick={()=>{setQuery('');setChecked([]);}}><X size={13}/></button>}</div>
            <div className="mf-switch">{[true,false].map(g=>{
              const label=msg(g?'grid':'list');
              return <button key={label} title={label} aria-label={label} aria-pressed={grid===g}
                onClick={()=>changeView(g)}>{g?<LayoutGrid size={16}/>:<List size={16}/>}</button>;
            })}</div>
            {topic&&selectable.size>0&&<button className="mf-select-all" onClick={()=>setChecked(selected.size===selectable.size?[]:[...selectable])}>
              {msg(selected.size===selectable.size?'clear-selection':'select-all')}</button>}
            {topic&&selected.size>0&&<button className="mf-batch" disabled={busy} onClick={()=>void run(async()=>{
              await editTopic(d=>linkMaps(d,maps.filter(m=>selected.has(m.id)),mode==='members'));setChecked([]);
              if(mode!=='members')browse('members');
            })}><span>{mode==='members'?msg('remove'):msg('add')+' '+topic.title}</span> · {selected.size}</button>}</div>}
          {!filtered.length&&!creating&&<div className="mf-empty" role="status">
            {term?<SearchX size={24}/>:<FolderOpen size={24}/>}
            <p>{msg(term?'no-results':mode!=='members'?'no-maps':topic?'empty':'first')}</p>
            {term?<button onClick={()=>setQuery('')}>{msg('clear')}</button>:!topic?
              <button className="mf-primary" onClick={newTopic}><Plus size={15}/>{msg('new')}</button>:
              mode==='unfiled'&&<button onClick={()=>browse('all')}>{msg('all')}</button>}
          </div>}
          <div className={grid?'mf-catalog is-grid':'mf-catalog is-list'}>
          {filtered.map(m=><div className="mf-row" key={m.id} data-selected={selected.has(m.id)} data-current={m.id===current.id}>
            {topic&&<input type="checkbox" disabled={!selectable.has(m.id)} aria-label={msg('select')+' '+m.title} checked={selected.has(m.id)}
              onChange={e=>setChecked(e.target.checked?[...checked,m.id]:checked.filter(id=>id!==m.id))}/>}
            <button className="mf-open" title={m.title} disabled={m.corrupt} onClick={()=>void run(()=>open(m.id))}>
              {grid?<MapPreview map={m}/>:<Workflow size={16}/>}
              <span className="mf-map-title">{m.title}</span>
              <small>{m.corrupt?msg('map-unavailable'):<>
                {mode!=='members'&&membership.has(m.id)?<em>{msg('linked')}</em>:m.id===current.id&&<em>{msg('current')}</em>}
                {Math.abs(m.updatedAt)<=8.64e15&&modified.format(m.updatedAt)}</>}</small>
            </button></div>)}</div>
        </>}
        {view==='papers'&&<>
          {topic?<SourceBoard data={data} busy={busy} report={report} review={review}
            add={collection=>void run(()=>addSources(collection))}
            refresh={()=>void run(async()=>{await refresh();refreshSources(v=>v+1);setReport('');})}
            open={id=>void run(()=>open(topic.id,id))}
            update={(id,evidence)=>void run(()=>editTopic(d=>({...d,root:updateNode(d.root,id,{evidence,link:evidence.uri})})))}
          />:<div className="mf-empty"><LibraryBig size={24}/><p>{msg('no-topic')}</p>
            <button className="mf-primary" onClick={newTopic}><Plus size={15}/>{msg('new')}</button></div>}
        </>}
        {view==='writing'&&<>
          <div className="mf-actions"><button className="mf-primary" onClick={()=>{setView('map');void ctx.showWorkbenchTab('outline');}}>{msg('edit')}</button>
          <button onClick={()=>void run(async()=>{await ctx.handleSaveToZoteroNote();setView('map');})}>{msg('note')}</button></div>
          {rows.map(({node:n,depth})=><article key={n.id} style={{marginInlineStart:Math.min(6,depth)*16}}>
            <button onClick={()=>void run(()=>open(current.id,n.id))}>{n.text}</button>
            {n.evidence&&<blockquote>{n.evidence.text} {n.evidence.comment}</blockquote>}
            {n.note&&<p>{n.note}</p>}
            {n.link?.startsWith('zotero://')&&<button onClick={()=>void openZoteroUri(n.link!)}>{msg('return')} ↗</button>}</article>)}
        </>}
      </main>
    </section>}
  </>;
}
