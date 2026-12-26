import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../host-fixture.mjs';

const write = (host,doc,expectedRevision=0) => host.workspaceStorage('commitDocument',{doc,expectedRevision,queueProject:true});
const info = (host,id) => host.workspaceStorage('localCopyInfo',{id});
test('a local copy is stable across renames and retains exactly the previous contents',async()=>{
  const {host,map,disk,prefs}=fixture();
  prefs.set('extensions.mindflow.customSavePath','/research');
  const first=await write(host,map('doc_mirror'));
  const {file}=await info(host,first.id);
  assert.ok(file.endsWith('map-doc_mirror.mindflow'));
  await write(host,{...first,title:'Renamed'},first.revision);
  assert.equal((await info(host,first.id)).file,file);
  assert.equal(JSON.parse(disk.get(file)).title,'Renamed');
  assert.equal(JSON.parse(disk.get(file+'.bak')).title,first.title);
  assert.equal((await host.workspaceStorage('keys')).some(key=>key.startsWith('mindflow_pending_')),false);
});
test('foreign or newer copies are preserved without rolling back workspace edits',async()=>{
  const {host,map,disk,prefs}=fixture();
  prefs.set('extensions.mindflow.customSavePath','/research');
  let doc=await write(host,map('doc_safe'));
  const {file}=await info(host,doc.id);
  for (const existing of [JSON.stringify({...doc,title:'Edited elsewhere'}),'malformed',JSON.stringify({...doc,id:'someone_else'}),JSON.stringify({...doc,revision:90})]) {
    disk.set(file,existing);
    doc=await write(host,{...doc,title:'Edited '+doc.revision},doc.revision);
    assert.ok((await info(host,doc.id)).error);
    assert.equal(disk.get(file),existing);
    assert.equal(JSON.parse(await host.workspaceStorage('get',{key:'mindflow_doc_'+doc.id})).title,doc.title);
  }
});
test('missing folders, AI drafts and bound paper maps never create unbound copies',async()=>{
  const {host,map,disk,prefs}=fixture();
  await write(host,map('doc_unconfigured'));
  prefs.set('extensions.mindflow.customSavePath','/research');
  await write(host,{...map('doc_draft'),metadata:{aiDraft:true}});
  await write(host,{...map('doc_paper'),metadata:{zoteroItemKey:'ABC'}});
  assert.equal([...disk.keys()].some(file=>file.endsWith('.mindflow')),false);
});
test('failed mirror writes leave a recoverable local version and clear after retry',async()=>{
  const {host,map,prefs,IOUtils}=fixture();
  prefs.set('extensions.mindflow.customSavePath','/research');
  const original=IOUtils.writeUTF8;
  IOUtils.writeUTF8=async (file,...args)=>{
    if(file.endsWith('.mindflow')) throw new Error('folder read only');
    return original(file,...args);
  };
  const saved=await write(host,map('doc_readonly'));
  assert.ok((await info(host,saved.id)).error);
  IOUtils.writeUTF8=original;
  const next=await write(host,saved,saved.revision);
  const receipt=await info(host,saved.id);
  assert.equal(receipt.error,undefined);
  assert.equal(receipt.revision,next.revision);
});
