// The recovery workspace remains authoritative if the optional folder is
// unavailable. The renderer can inspect status but cannot supply a write path.
interface CopyDocument {
  id: string;
  revision: number;
  updatedAt: number;
  metadata?: { zoteroItemKey?: string; mindflowUnlinkedContainer?: boolean; aiDraft?: boolean };
}
interface CopyIO {
  makeDirectory(path: string, options: {ignoreExisting: boolean}): Promise<void>;
  exists(path: string): Promise<boolean>;
  readUTF8(path: string): Promise<string>;
  writeUTF8(path: string, data: string, options: {tmpPath: string; backupFile: string; flush: boolean}): Promise<unknown>;
}
interface Host { Prefs?: {get?(name:string, global:boolean):unknown} }
interface CopyResult { folder:string; file?:string; error?:string; revision:number }
const copies = new Map<string,CopyResult>();
// While a folder is offline, keep the exact last eligible baseline. Never infer
// ownership of a reconnected file from a revision number or timestamp alone.
const interrupted = new Map<string,{folder:string; text:string}>();
const baselineLimit = 4 * 1024 * 1024;
function remember(id:string,folder:string,text:string|null) {
  if (!text || text.length > baselineLimit) return;
  interrupted.set(id,{folder,text});
  let total = 0;
  for (const entry of interrupted.values()) total += entry.text.length;
  while (total > baselineLimit || interrupted.size > 32) {
    const oldest = interrupted.keys().next().value!;
    total -= interrupted.get(oldest)!.text.length;
    interrupted.delete(oldest);
  }
}
function destination(host:Host) {
  return String(host.Prefs?.get?.('extensions.mindflow.customSavePath',true) || '').trim();
}
export function localCopyInfo(host:Host, workspace:string, id:string) {
  const last = copies.get(id);
  return { workspace, ...(last && last.folder===destination(host) ? last : {}) };
}
export async function saveLocalCopy(host:Host, paths:{join(...parts:string[]):string}, io:CopyIO, doc:CopyDocument, baseText:string|null) {
  const {id,revision,metadata}=doc;
  const previousAttempt = interrupted.get(id);
  interrupted.delete(id);
  copies.delete(id);
  if (metadata?.aiDraft || (metadata?.zoteroItemKey && !metadata.mindflowUnlinkedContainer)) return;
  let folder='';
  let baseline=baseText;
  try {
    folder=destination(host);
    if (!folder) return;
    if (previousAttempt?.folder===folder) baseline=previousAttempt.text;
    if (!/^[a-zA-Z0-9_-]{1,150}$/.test(id)) throw Error('Invalid map identifier');
    const dir=paths.join(folder,'AtlasFlow');
    const file=paths.join(dir,'map-'+id+'.mindflow');
    await io.makeDirectory(dir,{ignoreExisting:true});
    const text=JSON.stringify(doc);
    if(await io.exists(file)) {
      const old=await io.readUTF8(file);
      if(old===text) {
        copies.set(id,{folder,file,revision});
        return;
      }
      if (old!==baseText && old!==baseline) {
        baseline=null;
        throw Error('副本与本地上一版不同。请先核对并移走冲突文件，再保存导图。');
      }
      baseline=old;
      const previous=JSON.parse(old);
      if(previous.id!==id || !Number.isSafeInteger(previous.revision) ||
          previous.revision>=revision || previous.updatedAt>doc.updatedAt) {
        throw Error('副本与本地上一版不同。请先核对并移走冲突文件，再保存导图。');
      }
    }
    await io.writeUTF8(file,text,{tmpPath:file+'.tmp',backupFile:file+'.bak',flush:true});
    if(await io.readUTF8(file)!==text) throw Error('Read-back verification failed');
    copies.set(id,{folder,file,revision});
  } catch(error) {
    if (folder) remember(id,folder,baseline);
    copies.set(id,{folder,revision,error:error instanceof Error?error.message:String(error)});
  } finally {
    if(copies.size>512) copies.delete(copies.keys().next().value!);
  }
}
