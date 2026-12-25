import { msg } from '../../services/projects/messages';
import { useEffect, useState } from 'react';
import type { Evidence } from '../../core/model/types';
import { checkEvidence } from '../../services/projects/evidence';
import { openZoteroUri } from '../../services/zotero/zoteroBridge';

export function EvidencePanel({value,accept}:{value:Evidence;accept:(next:Evidence)=>void}) {
  const [result,setResult]=useState(()=>checkEvidence(value));
  useEffect(()=>{
    const update=()=>setResult(checkEvidence(value));
    const controller=new AbortController();
    update();
    window.addEventListener('focus',update,{signal:controller.signal});
    const timer=window.setInterval(update,15000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[value]);
  return <section className="mf-evidence">
    <b>{msg('evidence')} {value.page&&' · p. '+value.page}</b>
    <blockquote>{value.text}{value.comment&&<p>{value.comment}</p>}</blockquote>
    {result.state==='changed'&&<><strong>{msg('changed')}</strong>
      <blockquote>{result.next.text}<p>{result.next.comment}</p></blockquote>
      <button onClick={()=>accept(result.next)}>{msg('update')}</button></>}
    {result.state==='missing'&&<strong>{msg('deleted')}</strong>}
    {result.state==='unavailable'&&<strong>{msg('unavailable')}</strong>}
    <button onClick={()=>void openZoteroUri(value.uri)}>{msg('pdf')} ↗</button>
  </section>;
}
