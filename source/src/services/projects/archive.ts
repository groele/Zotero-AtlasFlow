import type { MindMapDocument } from '../../core/model/types';
import { getZoteroPref, isZoteroWorkspace, zoteroWorkspaceStorage } from '../zotero/zoteroEnvironment';
import { saveMindMapToZoteroAttachment } from '../zotero/zoteroArchive';
import { managed, isProject, members } from './project';

type Receipt = { key:string; library:number; revision:number; updatedAt:number };
const pending = new Map<string, MindMapDocument>();
const failures = new Map<string,string>();
const confirmed = new Map<string, number>();
export function archivedRevision(id:string) { return confirmed.get(id); }
const listeners = new Set<() => void>();
let running: Promise<void> | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
function notify() { listeners.forEach(fn=>fn()); }
export function watchArchive(fn:()=>void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export const autoArchiveEnabled = () => getZoteroPref('projectAutoArchive',false);
export function archiveStatus() {
  return {paused:!autoArchiveEnabled(),count:pending.size, failure:failures.values().next().value, busy:!!running};
}
const read = async (key:string) => zoteroWorkspaceStorage('get',{key});
export async function archiveReceipt(id:string):Promise<Receipt|null> {
  const raw=await read('mindflow_receipt_'+id);
  if (raw == null) return null;
  const value=JSON.parse(raw);
  if (typeof value?.key!=='string' || !/^[A-Z0-9]{8}$/.test(value.key) ||
      !Number.isSafeInteger(value.library) || value.library<=0 ||
      !Number.isSafeInteger(value.revision) || value.revision<=0 || !Number.isFinite(value.updatedAt))
    throw new Error('归档记录无效，请核对原附件后重试');
  return value;
}
export function forgetArchive(id:string) {
  const removed=pending.delete(id);
  failures.delete(id);
  const previous=confirmed.delete(id);
  if (removed || previous) notify();
}
async function local(id:string):Promise<MindMapDocument|null> {
  const raw = await read('mindflow_doc_'+id);
  return raw ? JSON.parse(raw) : null;
}
export function queueArchive(doc:MindMapDocument) {
  if (!isZoteroWorkspace() || !managed(doc)) return;
  if ((pending.get(doc.id)?.revision || 0) > (doc.revision || 0)) return;
  pending.set(doc.id,doc);
  failures.delete(doc.id);
  notify();
  clearTimeout(timer);
  if(autoArchiveEnabled()) timer = setTimeout(()=>void drain(),750);
}
async function send(queued:MindMapDocument, manual:boolean) {
  const receipt = await archiveReceipt(queued.id);
  const doc = await local(queued.id);
  if (!doc || doc.id!==queued.id || !managed(doc) || doc.revision!==queued.revision ||
      doc.updatedAt!==queued.updatedAt || pending.get(queued.id)!==queued)
    throw new Error('本地版本已变化，请刷新后核对');
  if (isProject(doc.id) && members(doc).some(id=>pending.has(id))) throw new Error('请先完成专题内导图的归档');
  const key = 'mindflow_receipt_'+doc.id;
  if (receipt && receipt.revision>(doc.revision || 0)) throw new Error('归档版本较新，请先核对本地导图');
  if (receipt && doc.metadata?.zoteroAttachmentKey && (receipt.key!==doc.metadata.zoteroAttachmentKey ||
      receipt.library!==doc.metadata.zoteroAttachmentLibraryID)) throw new Error('归档记录与源附件不一致，已停止写入');
  if (receipt?.revision===doc.revision && receipt?.updatedAt===doc.updatedAt) return true;
  if (!manual && !autoArchiveEnabled()) return false;
  const payload = receipt ? {...doc, metadata:{...doc.metadata,
    zoteroAttachmentKey:receipt.key, zoteroAttachmentLibraryID:receipt.library}} : doc;
  const result = await saveMindMapToZoteroAttachment(payload,{silent:true, archiveToUnlinkedContainer:true});
  if (!result.success || !result.attachmentKey || !/^[A-Z0-9]{8}$/.test(result.attachmentKey) ||
      !result.attachmentLibraryID || !Number.isSafeInteger(result.attachmentLibraryID) ||
      result.attachmentLibraryID<1 || !result.usedUnlinkedContainer)
    throw new Error(result.message || '无法核对归档位置');
  const value:Receipt = { key:result.attachmentKey, library:result.attachmentLibraryID,
    revision:doc.revision!, updatedAt:doc.updatedAt };
  await zoteroWorkspaceStorage('setMany',{items:{[key]:JSON.stringify(value)}});
  return true;
}
export async function drain(retry=false, selection?:ReadonlyMap<string,MindMapDocument>):Promise<void> {
  if (running) { await running; if (retry || autoArchiveEnabled()) return drain(retry,selection); return; }
  running = (async()=>{
    const relevant=(id:string)=>!selection || selection.has(id);
    if (retry) {
      for(const id of failures.keys()) if(relevant(id))failures.delete(id);
      for(const [id,previous] of pending) {
        if(!relevant(id) || selection)continue;
        try {
          const latest=await local(id);
          if (pending.get(id)!==previous) continue;
          if (!latest || !managed(latest)) forgetArchive(id);
          else if (latest.id===id) pending.set(id,latest);
        } catch (error) { failures.set(id,previous.title+' · '+String(error)); }
      }
    }
    while (retry || autoArchiveEnabled()) {
      const next = [...pending.values()].filter(d=>relevant(d.id)&&!failures.has(d.id)&&(!selection||selection.get(d.id)===d))
        .sort((a,b)=>Number(isProject(a.id))-Number(isProject(b.id)))[0];
      if (!next) break;
      try {
        if (!await send(next,retry)) break;
        if (pending.get(next.id)===next) {
          confirmed.set(next.id,next.revision || 0);
          pending.delete(next.id);
        }
      } catch(error) {
        if (pending.get(next.id)===next) failures.set(next.id,next.title+' · '+String(error));
      }
    }
  })();
  try { await running; } finally { running=undefined; notify(); }
}
// A manual request is scoped to the displayed topic and its managed maps.
// A linked paper or a legacy map keeps its existing attachment ownership.
export async function archiveNow(doc:MindMapDocument) {
  if (!managed(doc) || !isZoteroWorkspace()) throw new Error('无法归档当前导图');
  const current = await local(doc.id);
  if (!current || current.id!==doc.id || !managed(current) || current.revision !== doc.revision || current.updatedAt !== doc.updatedAt)
    throw new Error('当前专题有更新，请重新打开后再归档');
  const selected = [current];
  if (isProject(doc.id)) {
    for (const id of members(current)) {
      const child = await local(id);
      if (child && child.id === id && managed(child) && !isProject(id)) selected.push(child);
    }
  }
  selected.forEach(queueArchive);
  await drain(true,new Map(selected.map(item=>[item.id,item])));
  for (const item of selected) {
    if (failures.has(item.id)) throw new Error(failures.get(item.id));
    if (confirmed.get(item.id) !== item.revision) throw new Error('本地版本有变化，请核对后重试');
  }
}

export async function resumeArchive() {
  if (!isZoteroWorkspace()) return;
  const keys:string[] = await zoteroWorkspaceStorage('keys');
  const existing=new Set(keys);
  const jobs:MindMapDocument[]=[];
  const errors:string[]=[];
  for (const key of keys.filter(k=>k.startsWith('mindflow_pending_'))) {
    const id=key.slice('mindflow_pending_'.length);
    if (existing.has('mindflow_deleted_doc_'+id)) continue;
    try {
    const stamp=await read(key);
    const done=await archiveReceipt(id);
    if (stamp===done?.revision+'@'+done?.updatedAt) continue;
    const doc=await local(id);
    if (doc && doc.id===id && stamp===doc.revision+'@'+doc.updatedAt) jobs.push(doc);
    } catch(error) { errors.push(id+' · '+String(error)); }
  }
  jobs.forEach(queueArchive);
  notify();
  if(autoArchiveEnabled() && pending.size && !jobs.length) void drain();
  if(errors.length) throw new Error(errors.join(' / '));
}
