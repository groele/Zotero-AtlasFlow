import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { root, fixture } from '../host-fixture.mjs';

async function host(t) {
  const home = await fs.mkdtemp(path.join(os.tmpdir(), 'atlasflow-test-'));
  t.after(() => fs.rm(home, { force: true, recursive: true }));
  const prefs = new Map();
  const z = {
    Profile: { dir: path.join(home, 'profile') }, DataDirectory: { dir: path.join(home, 'data') },
    Prefs: { get: k => prefs.get(k), set: (k,v) => prefs.set(k,v), clear: k => prefs.delete(k) },
    getMainWindow: () => ({ crypto: webcrypto, Uint8Array, TextEncoder }), isWin: process.platform === 'win32',
  };
  const io = {
    exists: p => fs.access(p).then(() => true, () => false),
    stat: async p => { const s = await fs.lstat(p); return { size:s.size, type:s.isDirectory()?'directory':s.isFile()?'regular':'link' }; },
    getFile: async p => ({ path:p,target:p,fileSize:0,isSymlink:()=>false }),
    getChildren: async p => (await fs.readdir(p)).map(n=>path.join(p,n)),
    makeDirectory: (p,opt) => fs.mkdir(p,{recursive:Boolean(opt.createAncestors)}),
    readUTF8: p => fs.readFile(p,'utf8'),
    writeUTF8: (p,s,opt) => fs.writeFile(p,s,{flag:opt?.mode==='create'?'wx':'w'}),
    move: async (p,q,opt) => { if(opt?.noOverwrite) assert.equal(await io.exists(q),false); await fs.rename(p,q); },
    remove: async p => (await fs.stat(p)).isDirectory()?fs.rmdir(p):fs.unlink(p),
  };
  const scope = vm.createContext({ console });
  for (const name of ['constants','backup-snapshots','backup-service','storage']) {
    vm.runInContext(await fs.readFile(path.join(root,'chrome/content/scripts/modules',name+'.js'),'utf8'),scope);
  }
  const storage = scope.MindFlowStorage.createStorageModule({
    Zotero:z, IOUtils:io, PathUtils:{join:path.join,parent:path.dirname,filename:path.basename,normalize:path.normalize},
    version:'test', constants:scope.MindFlowConstants, createBackup:scope.MindFlowBackupFiles.createBackup,
    createLocalBackups:scope.MindFlowBackupService.createLocalBackups,
  });
  const api=storage.backups;
  const folder=path.join(home,'backup');
  await api.choose(folder);
  const doc=fixture().map();
  const write=(d=doc)=>storage.workspaceStorage('commitDocument',{doc:d,expectedRevision:d.revision-1});
  const file=storage.fileFor('mindflow_doc_doc_a');
  return { api,storage,folder,file,write,doc,prefs,z,io };
}
test('snapshot format, allowlist, integrity and profile isolation',async t=>{
  const {api,storage,folder,file,write,prefs,z}=await host(t);
  assert.equal(await api.save(),'');
  await write();
  await storage.workspaceStorage('setMany',{items:{mindflow_app_settings:'{"password":"private"}',mindflow_pending_abc:'token'}});
  const id=await api.save();
  const {snapshots}=await api.details();
  assert.ok(snapshots.startsWith(path.join(folder,'AtlasFlow','backups')));
  const manifest=JSON.parse(await fs.readFile(path.join(snapshots,id,'manifest.json')));
  assert.equal(manifest.plugin,'AtlasFlow');
  assert.equal(manifest.addonId,'mindflow@groele.org');
  const payload=path.join(snapshots,id,'data','workspace.json');
  const raw=await fs.readFile(payload,'utf8');
  assert.doesNotMatch(raw,/private|pending|token|password/);
  assert.equal((await api.verify(id))[0].id,'doc_a');
  await assert.rejects(api.verify('../'+id));
  const original=z.Profile.dir;
  z.Profile.dir+='2';
  assert.equal((await api.details()).ids.length,0);
  await assert.rejects(api.verify(id));
  z.Profile.dir=original;
  await fs.writeFile(payload,raw.replace('classic-blue','classic-gray'));
  await assert.rejects(api.restore(id,()=>true));
  assert.equal(JSON.parse(await fs.readFile(file)).revision,1);
  await assert.rejects(api.choose(z.DataDirectory.dir));
  await assert.rejects(api.choose(path.join(folder,'BridgeFlow')));
  assert.equal(prefs.get('extensions.mindflow.backup.directory'),folder);
});
test('restore leaves changed and intentionally deleted documents alone, supports independent copies',async t=>{
  const {api,storage,file,write,doc}=await host(t);
  doc.metadata={projectArchive:true,zoteroItemKey:'EXAMPLE'};
  await write();
  const id=await api.save();
  await write({...doc,revision:2,title:'current'});
  assert.equal(await api.restore(id,()=>true),0);
  assert.equal(await api.restore(id,()=>false,'doc_a'),-1);
  assert.equal(await api.restore(id,()=>true,'doc_a'),1);
  const values=await storage.workspaceStorage('getAll');
  const key=Object.keys(values).find(k=>k.startsWith('mindflow_doc_recovered_'));
  assert.equal(JSON.parse(values[key]).metadata,undefined);
  assert.equal(JSON.parse(await fs.readFile(file)).title,'current');
  await storage.workspaceStorage('deleteDocument',{id:'doc_a',expectedRevision:2});
  assert.equal(await api.restore(id,()=>true),0);
  assert.equal(await storage.readFile('mindflow_doc_doc_a'),null);
});
test('interrupted additive restore rolls back new files and keeps a safety snapshot',async t=>{
  const {api,storage,file,write,doc,io}=await host(t);
  await write();
  const snapshot={id:'s',docId:doc.id,title:'history',timestamp:100,data:JSON.stringify(doc)};
  await storage.workspaceStorage('mutateSnapshots',{docId:doc.id,snapshots:[snapshot]});
  await storage.workspaceStorage('mutateInbox',{additions:[{id:'a',text:'saved',createdAt:10,isProcessed:false}]});
  const id=await api.save();
  for(const key of await storage.workspaceStorage('keys')) await fs.unlink(storage.fileFor(key));
  const move=io.move;
  io.move=async (p,q,opt)=>{ if(q.includes('mindflow_snapshots_'))throw Error('simulated failure'); await move(p,q,opt); };
  await assert.rejects(api.restore(id,()=>true));
  assert.equal(await io.exists(file),false);
  assert.equal((await api.details()).ids.length,2);
  io.move=move;
  assert.equal(await api.restore(id,()=>true),3);
  assert.equal(JSON.parse(await fs.readFile(file)).title,doc.title);
  assert.equal(await api.restore(id,()=>true),0);
});
test('automatic backups honor schedule, deduplicate, rotate and preserve manual copies',async t=>{
  const {api,write,doc,prefs}=await host(t);
  await write();
  api.configure(false,1,2);
  await api.due();
  assert.equal((await api.details()).ids.length,0);
  api.configure(true,1,2);
  const manual=await api.save();
  async function due(){prefs.delete('extensions.mindflow.backup.checked'); await api.due();}
  await due();
  assert.equal((await api.details()).ids.length,1);
  for(let revision=2;revision<=5;revision++){
    await write({...doc,revision,title:String(revision)});
    await due();
  }
  const {ids}=await api.details();
  assert.equal(ids.length,3);
  assert.ok(ids.includes(manual));
  await api.stop();
  await assert.rejects(api.save());
});
