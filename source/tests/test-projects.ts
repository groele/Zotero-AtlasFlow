import assert from 'node:assert/strict';
import {createResearchDocument,linkMaps,members,managed} from '../src/services/projects/project';
import {mergeSources} from '../src/services/projects/sources';
import {checkEvidence} from '../src/services/projects/evidence';
import {StorageService as store} from '../src/services/storage/storageService';
import {BackupService} from '../src/services/storage/backupService';
import {validateWorkspaceData} from '../src/services/storage/backupValidation';
import {updateNode} from '../src/core/model/treeOps';
import {createBlankDocument} from '../src/core/model/sampleData';
import {convertZoteroItemToNode} from '../src/services/zotero/zoteroItemConverter';
import {DocumentConflictError} from '../src/services/storage/storageService';

const a=createResearchDocument('专题 A',true);
const b=createResearchDocument('专题 B',true);
const x=createResearchDocument('光谱分析');
const y=createResearchDocument('光谱分析');
const legacy=createBlankDocument('旧导图');
legacy.metadata={zoteroItemKey:'A1234567',zoteroAttachmentKey:'B1234567'};
const original=JSON.stringify(legacy);
const source=linkMaps(a,[x,legacy,x]);
assert.deepEqual(members(source),[x.id,legacy.id]);
const detached=updateNode(source.root,source.root.children[0].id,{internalLink:undefined});
assert.equal(detached.children[0].projectMember,undefined);
assert.equal(linkMaps(source,[x]),source);
assert.deepEqual(members(linkMaps(source,[legacy],true)),[x.id]);
assert.equal(JSON.stringify(legacy),original);
assert.ok(managed(a)&&managed(x)&&!managed(legacy));
assert.ok(!managed({...a,metadata:{...a.metadata,aiDraft:true}}));
const branch=(library='library',second=false)=>convertZoteroItemToNode({
  title:'Test',authors:[],tags:[],key:'AAAABBBB',zoteroUri:'zotero://select/'+library+'/items/AAAABBBB',
  annotations:(second?['A1234567','B1234567']:['A1234567']).map(key=>({
    text:second?'updated':'original',uri:'zotero://open-pdf/'+library+'/items/ZZZZYYYY?page='+(second?3:2)+'&annotation='+key
  }))
},{includeAnnotations:true,includeAbstract:false});
const initial=mergeSources(a,[branch(),branch()]);
assert.deepEqual([initial.added,initial.excerpts,initial.skipped],[1,1,1]);
const oldEntry=initial.doc.root.children[0].children[0].children[0];
oldEntry.note='private';
const prior=JSON.stringify(initial.doc);
const extended=mergeSources(initial.doc,[branch('library',true),branch('groups/4')]);
assert.deepEqual([extended.added,extended.excerpts,extended.skipped],[1,2,0]);
assert.equal(JSON.stringify(initial.doc),prior);
assert.equal(extended.doc.root.children[0].children[0].children[0],oldEntry);
assert.equal(oldEntry.evidence?.text,'original');
assert.equal(oldEntry.note,'private');
assert.equal(mergeSources(extended.doc,[branch('library',true)]).doc,extended.doc);
console.log('Incremental import, group separation, page changes and preserved local notes passed');
const uri='zotero://open-pdf/library/items/ABCDEFGH?page=2&annotation=Z1234567';
const node=convertZoteroItemToNode({key:'Q1234567',authors:[],tags:[],title:'Paper',zoteroUri:'zotero://select/library/items/Q1234567',
  annotations:[{text:'source',uri,pageLabel:'2'}]},{includeAbstract:false,includeAnnotations:true}).children[0].children[0];
const pdf={key:'ABCDEFGH',libraryID:1,id:2};
const item={key:'Z1234567',annotationPosition:'{"pageIndex":1}',annotationText:'source',annotationPageLabel:'2',parentItemID:2,isAnnotation:()=>true};
const z={Libraries:{userLibraryID:1,get:()=>({})},Items:{getByLibraryAndKey:(_:number,k:string)=>k===pdf.key?pdf:item}};
assert.equal(checkEvidence(node.evidence!,z).state,'current');
item.annotationText='edited';
const next=checkEvidence(node.evidence!,z);
assert.equal(next.state,'changed');
if(next.state!=='changed')throw Error('missing change');
x.root.children=[{...node,note:'interpretation A',evidence:next.next}];
y.root.children=[{...node,note:'interpretation B'}];
assert.equal(y.root.children[0].evidence?.text,'source');
assert.equal(checkEvidence(node.evidence!,null).state,'unavailable');
assert.equal(checkEvidence(node.evidence!,{...z,Items:{getByLibraryAndKey:()=>false}}).state,'missing');
for(const doc of [source,linkMaps(b,[y]),x,y,legacy])await store.saveDocument(doc);
const backup=await BackupService.getFullWorkspaceData();
assert.equal(backup.series,'workbench');
const {series: _series, ...historical}=backup;
for (const version of ['5.0.0','v12.6.0','16.2.8','17.1.1','17.6.0']) {
  const data={...historical,version};
  if (version==='v12.6.0') delete data.schemaVersion;
  const preview=await BackupService.previewFullWorkspaceData(data);
  assert.equal(preview.documents,backup.documents.length);
}
for (const version of ['17.6.1','17.7.0','18.0.0','999.0.0']) {
  assert.throws(()=>validateWorkspaceData({...historical,version}),/更高版本/);
}
assert.throws(()=>validateWorkspaceData({...backup,version:'17.1.1'}),/更高版本/);
assert.throws(()=>validateWorkspaceData({...historical,version:'17.1.1',schemaVersion:3}),/架构版本/);
assert.throws(()=>validateWorkspaceData({...backup,series:'unknown'}),/版本系列/);
const old=await store.getDocument(x.id);
await store.saveDocument({...old!,title:'changed'});
await assert.rejects(store.saveDocumentDirect(old!,old!.revision!),DocumentConflictError);
const malformed=structuredClone(backup);
malformed.documents.find(d=>d.id===x.id)!.root.children[0].evidence!.uri='bad';
assert.throws(()=>validateWorkspaceData(malformed));
assert.throws(()=>validateWorkspaceData({...malformed,series:undefined,version:'17.1.1'}));
await BackupService.importFullWorkspaceData({...historical,version:'17.6.0'});
assert.equal((await store.getDocument(y.id))?.root.children[0].note,'interpretation B');
assert.deepEqual(members((await store.getDocument(a.id))!),[x.id,legacy.id]);
console.log('Historical backup restore and series/schema boundaries passed');
await BackupService.importFullWorkspaceData(backup);
assert.equal((await store.getDocument(x.id))?.title,'光谱分析');
assert.equal((await store.getDocument(y.id))?.root.children[0].note,'interpretation B');
assert.deepEqual(members((await store.getDocument(a.id))!),[x.id,legacy.id]);
assert.deepEqual((await store.getDocument(legacy.id))?.metadata,legacy.metadata);
console.log('Project membership, evidence isolation, conflicts and backup round trip passed');

// Reconstruct a pending host queue after restart. No networking or live profile.
const {resumeArchive,archiveStatus,drain,queueArchive,archiveNow}=await import('../src/services/projects/archive');
const disk:Record<string,string>={};
const writes:string[]=[];
let readOnly=true;
let holdWrite:Promise<void>|undefined;
let enteredWrite:(()=>void)|undefined;
for (const doc of [source,x]){
  doc.revision=3;
  disk['mindflow_doc_'+doc.id]=JSON.stringify(doc);
  disk['mindflow_pending_'+doc.id]='3@'+doc.updatedAt;
}
const host={
  workspaceStorage(action:string,payload:{key:string;items:Record<string,string>}){
    if(action==='keys')return Object.keys(disk);
    if(action==='get')return disk[payload.key]||null;
    if(action==='setMany')return Object.assign(disk,payload.items);
    throw Error(action);
  },
  async saveMindMapToItem({doc}:{doc:typeof x}){
    writes.push(doc.id);
    enteredWrite?.();
    if (holdWrite) await holdWrite;
    return readOnly ? {success:false,message:'read only'} :
      {success:true,usedUnlinkedContainer:true,attachmentKey:doc.id===x.id?'ATTACHAA':doc.id===y.id?'ATTACHBB':'ATTACHCC',attachmentLibraryID:1};
  }
};
Object.assign(globalThis,{window:{location:{protocol:'chrome:',host:'mindflow'},Zotero:{MindFlow:host}}});
let automatic=false;
Object.assign(window.Zotero,{Prefs:{get:(key:string)=>key.endsWith('projectAutoArchive')?automatic:undefined}});
await resumeArchive();
await drain();
assert.equal(archiveStatus().paused,true);
assert.equal(archiveStatus().count,2);
assert.equal(writes.length,0);
automatic=true;
await drain();
assert.equal(archiveStatus().count,2);
assert.match(archiveStatus().failure!,/read only/);
assert.deepEqual(writes,[x.id]);
readOnly=false;
await drain(true);
assert.deepEqual(writes,[x.id,x.id,source.id]);
assert.equal(archiveStatus().count,0);
await resumeArchive();
assert.equal(archiveStatus().count,0);
queueArchive(x);
await drain();
assert.equal(writes.length,3);
queueArchive({...x,revision:2});
await drain();
assert.equal(archiveStatus().count,1);
await drain(true);
assert.equal(archiveStatus().count,0);
assert.equal(writes.length,3);
console.log('Pending recovery, read-only failure, retry ordering and stale revision checks passed');

automatic=false;
for(const d of [x,y]){
  d.revision=5;
  disk['mindflow_doc_'+d.id]=JSON.stringify(d);
  queueArchive(d);
}
await assert.rejects(()=>archiveNow({...x,revision:4}),/更新/);
await archiveNow(x);
assert.equal(archiveStatus().count,1);
assert.equal(writes.at(-1),x.id);
await drain(true);
assert.equal(writes.at(-1),y.id);
assert.equal(archiveStatus().count,0);
const tagged={key:'A1234567',title:'Test',authors:[],tags:['one'],zoteroUri:'zotero://select/library/items/A1234567'};
assert.deepEqual(convertZoteroItemToNode(tagged,{includeTags:true}).tags,['one']);
assert.equal(convertZoteroItemToNode(tagged,{includeTags:false}).tags,undefined);
console.log('Archive pause, scoped manual save and tag preferences passed');

// Stale requests cannot redirect a map that a different window has attached to a paper.
const before=writes.length;
const nextX={...x,revision:6};
disk['mindflow_doc_'+x.id]=JSON.stringify({...nextX,metadata:{...nextX.metadata,
  zoteroItemKey:'PAPERAAA',mindflowUnlinkedContainer:false}});
queueArchive(nextX);
await assert.rejects(archiveNow(nextX),/更新/);
await drain(true);
assert.equal(archiveStatus().count,0);
assert.equal(writes.length,before);
disk['mindflow_doc_'+x.id]=JSON.stringify(nextX);
const keyX='mindflow_receipt_'+x.id;
const goodReceipt=disk[keyX];
disk[keyX]=JSON.stringify({key:'bad',library:1,revision:6,updatedAt:nextX.updatedAt});
await assert.rejects(archiveNow(nextX),/记录无效/);
assert.equal(writes.length,before);
disk[keyX]=goodReceipt;

// A background drain arriving while a scoped manual write is in flight must
// finish the other queued map, even when its debounce timer has fired already.
let release!:()=>void;
holdWrite=new Promise<void>(resolve=>{release=resolve;});
const entered=new Promise<void>(resolve=>{enteredWrite=resolve;});
const manual=archiveNow(nextX);
await entered;
const nextY={...y,revision:6};
disk['mindflow_doc_'+y.id]=JSON.stringify(nextY);
queueArchive(nextY);
automatic=true;
const background=drain();
release();
await Promise.all([manual,background]);
assert.equal(archiveStatus().count,0);
assert.deepEqual(writes.slice(before),[x.id,y.id]);
automatic=false;
const finalX={...nextX,revision:7};
disk['mindflow_doc_'+x.id]=JSON.stringify(finalX);
queueArchive(finalX);
automatic=true;
const started=drain();
automatic=false;
await started;
assert.equal(archiveStatus().count,1);
assert.deepEqual(writes.slice(before),[x.id,y.id]);
await archiveNow(finalX);
assert.equal(archiveStatus().count,0);
assert.deepEqual(writes.slice(before),[x.id,y.id,x.id]);
console.log('Ownership changes, malformed receipts and overlapping manual/background archives passed');
