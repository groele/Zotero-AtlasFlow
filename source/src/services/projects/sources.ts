import type { MindMapDocument, MindMapNode } from '../../core/model/types';
import { outline } from './project';
import { checkEvidence } from './evidence';

// Page and query order can change without changing the identity of the annotation.
function identity(uri:string) {
  try {
    const u=new URL(uri);
    const key=u.searchParams.get('annotation');
    if(key && u.hostname==='open-pdf') return u.pathname+'#'+key;
  } catch { /* Preserve nonstandard legacy links verbatim. */ }
  return uri;
}

export function mergeSources(doc:MindMapDocument, incoming:MindMapNode[]) {
  const children=[...doc.root.children];
  const index=new Map(children.map((n,i)=>[n.link,i]));
  const seen=new Set(outline(doc.root).flatMap(({node})=>node.evidence?[identity(node.evidence.uri)]:[]));
  let added=0, excerpts=0, skipped=0;
  for(const source of incoming){
    if(!source.link?.startsWith('zotero://')) { skipped++; continue; }
    const slot=index.get(source.link);
    const before=excerpts;
    const groups:MindMapNode[]=[];
    for(const group of source.children){
      if(!group.children.some(n=>n.evidence)){
        if(slot===undefined)groups.push(group);
        continue;
      }
      const fresh=group.children.filter(n=>{
        if(!n.evidence)return slot===undefined;
        const key=identity(n.evidence.uri);
        if(seen.has(key))return false;
        seen.add(key);excerpts++;return true;
      });
      if(fresh.length)groups.push({...group,children:fresh,text:group.text.replace(/\(\d+\)$/, '('+fresh.length+')')});
    }
    if(slot===undefined){
      index.set(source.link,children.length);
      children.push({...source,children:groups});added++;
    } else if(excerpts>before){
      const old=children[slot];
      const at=old.children.findIndex(g=>g.children.some(n=>n.evidence));
      const next=[...old.children];
      if(at<0)next.push(...groups);
      else {
        const group=next[at];
        const items=[...group.children,...groups.flatMap(g=>g.children)];
        const text=/^✏️ 阅读批注 \(\d+\)$/.test(group.text)?group.text.replace(/\d+/,String(items.length)):group.text;
        next[at]={...group,text,children:items};
      }
      children[slot]={...old,children:next};
    } else skipped++;
  }
  return {doc:added||excerpts?{...doc,root:{...doc.root,children}}:doc,added,excerpts,skipped};
}

export function inspectSources(root:MindMapNode) {
  const groups=[root,...root.children].map(source=>{
    const nodes=source===root?[root]:outline(source).map(r=>r.node);
    const entries=nodes.flatMap(node=>node.evidence?[{node,value:node.evidence,result:checkEvidence(node.evidence)}]:[]);
    const linked=source!==root && !source.evidence && !!source.link?.startsWith('zotero://');
    return {source,entries,linked};
  }).filter(g=>g.linked||g.entries.length);
  const entries=groups.flatMap(g=>g.entries);
  return {groups, total:entries.length, sources:groups.filter(g=>g.linked).length,
    changed:entries.filter(e=>e.result.state==='changed'||e.result.state==='missing').length};
}
