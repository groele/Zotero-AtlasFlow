import { useState } from 'react';
import { ArrowUpRight, BookOpen, FolderPlus, Import, RefreshCw, Search, X } from 'lucide-react';
import { msg } from '../../services/projects/messages';
import type { inspectSources } from '../../services/projects/sources';
import type { Evidence } from '../../core/model/types';
import { openZoteroUri } from '../../services/zotero/zoteroBridge';

type Props={
  data:ReturnType<typeof inspectSources>; busy:boolean; report:string; review:boolean;
  add:(collection:boolean)=>void; refresh:()=>void; open:(id:string)=>void;
  update:(id:string,value:Evidence)=>void;
};

export function SourceBoard({data,busy,report,review,add,refresh,open,update}:Props){
  const [query,setQuery]=useState('');
  const [onlyChanges,setOnlyChanges]=useState(review);
  const term=query.trim().toLowerCase();
  const visible=data.groups.flatMap(({source,entries,linked})=>{
    const match=[source.text,source.note].join(' ').toLowerCase().includes(term);
    const filtered=entries.filter(({value,node,result})=>{
      if(onlyChanges && result.state!=='changed' && result.state!=='missing')return false;
      const next=result.state==='changed'?result.next:null;
      return match || [node.text,node.note,value.text,value.comment,value.page,next?.text,next?.comment]
        .join(' ').toLowerCase().includes(term);
    });
    return filtered.length || (match&&!onlyChanges)?[{source,filtered,linked}]:[];
  });
  return <>
    <div className="mf-actions">
      <button className="mf-primary" disabled={busy} onClick={()=>add(false)}><Import size={15}/>{msg('import-selection')}</button>
      <button disabled={busy} onClick={()=>add(true)}><FolderPlus size={15}/>{msg('collection')}</button>
      <button disabled={busy} onClick={refresh}><RefreshCw size={14}/>{msg('recheck')}</button>
      {report&&<span role="status">{report}</span>}
    </div>
    <div className="mf-tools mf-source-tools">
      <button aria-pressed={!onlyChanges} onClick={()=>setOnlyChanges(false)}>{msg('resources')}<small>{data.sources}</small></button>
      <button aria-pressed={onlyChanges} onClick={()=>setOnlyChanges(true)}>{msg('changes')}<small>{data.changed}</small></button>
      <div className="mf-search"><Search size={15}/><input aria-label={msg('source-search')} placeholder={msg('source-search')}
        value={query} onChange={e=>setQuery(e.target.value)}/>
        {query&&<button aria-label={msg('clear')} onClick={()=>setQuery('')}><X size={14}/></button>}</div>
    </div>
    {!visible.length&&<p className="mf-empty">{msg(term?'no-match':onlyChanges?'no-change':'no-sources')}</p>}
    {visible.map(({source,filtered,linked})=><section className="mf-source" key={source.id}>
      <div className="mf-source-head">
        <BookOpen size={16}/><button onClick={()=>open(source.id)}>{source.text}</button>
        <small>{filtered.length} {msg('excerpts')}</small>
        {linked&&<button onClick={()=>void openZoteroUri(source.link!)}>{msg('locate')}<ArrowUpRight size={14}/></button>}
      </div>
      {filtered.map(({node,value,result})=><div key={node.id} className="mf-quote">
        <div className="mf-quote-actions">
          <button onClick={()=>open(node.id)}>{msg('node-jump')}</button>
          <button onClick={()=>void openZoteroUri(value.uri)}>{msg('pdf')} {value.page&&'· '+value.page}<ArrowUpRight size={13}/></button>
          {result.state!=='current'&&<strong>{msg(result.state==='missing'?'deleted':result.state)}</strong>}
        </div>
        <div className="mf-compare">
          <blockquote>{value.text}{value.comment&&<p>{value.comment}</p>}</blockquote>
          {result.state==='changed'&&<blockquote>{result.next.text}{result.next.comment&&<p>{result.next.comment}</p>}
            <button disabled={busy} onClick={()=>update(node.id,result.next)}>{msg('update')}</button></blockquote>}
        </div>
        {node.note&&<p><b>{msg('comment')}</b>　{node.note}</p>}
      </div>)}
    </section>)}
  </>;
}
