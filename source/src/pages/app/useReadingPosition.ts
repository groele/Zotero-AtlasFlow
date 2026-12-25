import { useEffect, useRef } from 'react';
import { getZoteroPref } from '../../services/zotero/zoteroEnvironment';
import { safeStorage } from '../../services/storage/safeStorage';
import type { MindMapDocument } from '../../core/model/types';
import { members } from '../../services/projects/project';
import { findNode } from '../../core/model/treeOps';
import type { AppContext } from './appContext';

type Position = { id:string; node:string; viewport:{x:number;y:number;scale:number}; view:string };
function position(id:string):Position|null {
  try {
    const p=JSON.parse(safeStorage.getItem('mindflow_read_'+id)||'null');
    return p && typeof p.id==='string' && [p.viewport?.x,p.viewport?.y,p.viewport?.scale].every(Number.isFinite)
      && p.viewport.scale>0 && p.viewport.scale<=10 ? p : null;
  } catch {return null;}
}
export function useReadingPosition(ctx:AppContext, topic:MindMapDocument|undefined, view:string,
  setView:(view:'overview'|'papers'|'map'|'writing')=>void) {
  const initialized=useRef(false);
  const restoring=useRef(false);
  const id=topic?.id;
  const belongs=topic && (topic.id===ctx.doc.id || members(topic).includes(ctx.doc.id));
  function restore(p:Position){
    restoring.current=true;
    window.setTimeout(()=>{
      restoring.current=false;
      if(ctx.currentDocIdRef.current!==p.id)return;
      const node=ctx.latestDocRef.current?.root;
      if(node && p.node && findNode(node,p.node))ctx.setSelectedId(p.node);
      ctx.setViewport(p.viewport);
    },100);
  }
  useEffect(()=>{
    if(!id || initialized.current)return;
    initialized.current=true;
    const p=position(id);
    const action=(window as any)._mindflowInitialAction || (window.frameElement as any)?._mindflowInitialAction || window.arguments?.[0];
    if(getZoteroPref('projectResume',true) && p && belongs && p.id===ctx.doc.id && (!action?.mode || action.workspaceDocumentId===p.id)) {
      restore(p);
      if(p.view==='writing'||p.view==='papers'||p.view==='overview')setView(p.view);
    }
  },[id]);
  useEffect(()=>{
    if(!id || !belongs || restoring.current)return;
    const p:Position={id:ctx.doc.id,node:ctx.selectedId,viewport:ctx.viewport,view};
    const save=()=>{try {safeStorage.setItem('mindflow_read_'+id,JSON.stringify(p));} catch { /* nonessential preference */ }};
    const timer=setTimeout(save,300);
    return ()=>clearTimeout(timer);
  },[id,belongs,ctx.doc.id,ctx.selectedId,ctx.viewport,view]);
  if(!topic)return;
  return async (target=topic, resume=true)=>{
    const p=position(target.id);
    const valid=(resume || getZoteroPref('projectResume',true)) && p && (target.id===p.id || members(target).includes(p.id));
    const docId=valid?p.id:target.id;
    if(ctx.currentDocIdRef.current!==docId)await ctx.openDocumentAt(docId);
    if(ctx.currentDocIdRef.current!==docId){
      await ctx.openDocumentAt(target.id);setView('overview');return;
    }
    if(valid)restore(p);
    setView(resume?'map':'overview');
  };
}
