import { memo, useEffect, useRef, useState } from 'react';
import { Workflow } from 'lucide-react';
import { computeLayout } from '../../core/layout/layoutEngine';
import { getTheme } from '../../core/theme/themes';
import { StorageService } from '../../services/storage/storageService';
import type { DocumentSummary } from '../../services/storage/storageService';
import type { MindMapDocument } from '../../core/model/types';
import { msg } from '../../services/projects/messages';

function thumbnail(doc: MindMapDocument) {
  // Bound layout work even for deeply nested documents. The editor owns the full tree.
  const queue=[doc.root];
  for(let i=0;i<queue.length;i++){
    if(queue.length+queue[i].children.length>100)return null;
    if(queue[i].isExpanded!==false)queue.push(...queue[i].children);
  }
  const {nodes,connections,bounds:b}=computeLayout(doc.root,doc.layoutType,getTheme(doc.themeId));
  const width=Math.max(340,b.maxX-b.minX+60);
  const height=Math.max(150,b.maxY-b.minY+46);
  const box=[(b.maxX+b.minX-width)/2,(b.maxY+b.minY-height)/2,width,height].join(' ');
  return <svg viewBox={box} width="100%" height="100%" aria-hidden="true">
    {connections.map((c,i)=><path key={i} d={c.path} fill="none" stroke={c.color} strokeWidth="2.5" />)}
    {nodes.map(n=>{
      const label=Array.from(n.node.text.trim());
      const max=Math.max(3,Math.floor((n.width-14)/14));
      return <g key={n.id}>
        <rect x={n.x} y={n.y} width={n.width} height={n.height} rx={Math.min(10,n.height/3)}
          stroke={n.level?n.borderColor:n.bgColor} fill={n.bgColor==='transparent'?'var(--mf-paper)':n.bgColor} strokeWidth="1.5"/>
        <text x={n.x+n.width/2} y={n.y+n.height/2} textAnchor="middle" dominantBaseline="central"
          fontSize="14" fontWeight={n.level?500:650} fill={n.bgColor==='transparent'?'var(--mf-text)':n.textColor}>
          {label.length>max?label.slice(0,max-1).join('')+'…':label.join('')}
        </text>
      </g>;
    })}
  </svg>;
}

export const MapPreview=memo(function MapPreview({map}:{map:DocumentSummary}){
  const ref=useRef<HTMLSpanElement>(null);
  const [picture,setPicture]=useState<React.ReactNode>(null);
  useEffect(()=>{
    let active=true;
    setPicture(null);
    async function read(){
      try {
        const doc=await StorageService.getDocument(map.id,{trackRevision:false});
        if(active&&doc)setPicture(thumbnail(doc));
      }catch { /* Keep a neutral icon when the original is unavailable. */ }
    }
    if(!ref.current||map.corrupt)return;
    // Zotero can throttle observer callbacks while an embedded tab is opening.
    const box=ref.current.getBoundingClientRect();
    if(box.width && box.bottom>=0 && box.top<window.innerHeight) {
      void read();
      return ()=>{active=false;};
    }
    const observer=new IntersectionObserver(entries=>{
      if(entries.some(e=>e.isIntersecting)){observer.disconnect();void read();}
    },{rootMargin:'100px'});
    observer.observe(ref.current);
    return ()=>{active=false;observer.disconnect();};
  },[map.id,map.updatedAt,map.corrupt]);
  return <span ref={ref} className="mf-preview" aria-hidden="true">
    {picture||<Workflow size={32}/>}
    {map.corrupt&&<span>{msg('unavailable')}</span>}
  </span>;
});
