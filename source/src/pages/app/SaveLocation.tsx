import { useEffect, useRef, useState } from 'react';
import { Archive, BookOpen, Check, ChevronDown, Folder, HardDrive, OctagonAlert, PanelRight, Settings2, X } from 'lucide-react';
import { msg } from '../../services/projects/messages';
import { isProject } from '../../services/projects/project';
import { isZoteroWorkspace, locateItemInZotero, zoteroWorkspaceStorage } from '../../services/zotero/zoteroBridge';
import type { MindMapDocument } from '../../core/model/types';
import type { AppContext } from './appContext';

type Info = {workspace?:string;file?:string;error?:string;revision?:number};

export function SaveLocation({ctx}:{ctx:AppContext}) {
  const doc:MindMapDocument=ctx.doc;
  const [info,setInfo]=useState<Info>({});
  const [open,setOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const popover=useRef<HTMLDivElement>(null);
  const toggle=useRef<HTMLButtonElement>(null);
  const meta=doc.metadata;
  const paper=meta?.zoteroItemKey && !meta.mindflowUnlinkedContainer && !meta.aiDraft;
  useEffect(()=>{setOpen(false);setInfo({});},[doc.id]);
  useEffect(()=>{
    if(!isZoteroWorkspace())return;
    const controller=new AbortController();
    const read=()=>void zoteroWorkspaceStorage('localCopyInfo',{id:doc.id}).then(value=>{
      if (!controller.signal.aborted) setInfo(value || {});
    }).catch(()=>{if(!controller.signal.aborted)setInfo({});});
    read();
    window.addEventListener('focus',read,{signal:controller.signal});
    return ()=>controller.abort();
  },[doc.id,doc.revision,open]);
  useEffect(()=>{
    if(!open)return;
    const controller=new AbortController();
    document.addEventListener('pointerdown',e=>{
      if (!popover.current?.contains(e.target as Node) && !toggle.current?.contains(e.target as Node)) setOpen(false);
    },{signal:controller.signal});
    document.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.stopPropagation();setOpen(false);toggle.current?.focus();}
    },{signal:controller.signal,capture:true});
    return ()=>controller.abort();
  },[open]);
  const confirmed=info.file && info.revision===doc.revision;
  const Icon=info.error?OctagonAlert:paper?BookOpen:confirmed?Folder:HardDrive;
  const label=msg(info.error?'copy-failed':paper?'paper-file':confirmed?'folder-file':'local-file');
  const archive=async()=>{
    if(busy)return;
    setBusy(true);
    try {await ctx.handleSaveToZoteroAttachment();setOpen(false);}
    catch(e) {ctx.setSaveStatus({state:'warning',message:String(e)});}
    finally {setBusy(false);}
  };
  return <>
    <button ref={toggle} className="af-location" data-warning={!!info.error} title={info.error||label}
      aria-label={msg('storage-options')+' · '+label} aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Icon size={15}/><span>{label}</span><ChevronDown size={12}/>
    </button>
    <button className="af-details" aria-pressed={ctx.isPropertySidebarOpen} title={msg('details')} aria-label={msg('details')}
      onClick={()=>{
        if(!ctx.selectedNode)ctx.setSelectedId(doc.root.id);
        ctx.setIsPropertySidebarOpen(!ctx.isPropertySidebarOpen);
      }}><PanelRight size={16}/></button>
    {open&&<div ref={popover} className="af-location-pop" role="dialog" aria-label={msg('storage-options')}>
      <div><b>{msg('storage-options')}</b><button onClick={()=>setOpen(false)} aria-label={msg('back')}><X size={15}/></button></div>
      <strong><HardDrive size={15}/>{msg('local-file')}</strong>
      <p className="af-path" title={info.workspace}>{info.workspace||doc.title}</p>
      {info.error&&<p role="alert">{msg('copy-failed')} · {info.error}</p>}
      {confirmed&&<><strong><Check size={15}/>{msg('folder-file')}</strong><p className="af-path" title={info.file}>{info.file}</p></>}
      {paper&&<button className="af-paper" title={msg('source-link')} onClick={()=>void locateItemInZotero(meta.zoteroItemKey!,meta.zoteroItemTitle)}>
        <BookOpen size={15}/>{meta.zoteroItemTitle||meta.zoteroItemKey}</button>}
      <button onClick={()=>{setOpen(false);ctx.handleOpenSettings();}}><Settings2 size={15}/>{msg('open-settings')}</button>
      {ctx.isZoteroMode&&<button className="af-archive" disabled={busy} onClick={()=>void archive()}><Archive size={15}/>
        {msg(busy?'saving':isProject(doc.id)?'archive-now':'archive-current')}</button>}
    </div>}
  </>;
}
