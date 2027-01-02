import { AUTO_BACKUP_PENDING, clearPendingBackup } from '../src/core/model/saveStatus';
import assert from 'node:assert/strict';
import { runAutoBackup } from '../src/services/sync/autoBackup';
import { requestWebDAV } from '../src/services/sync/webdavRequest';
import { BackupService } from '../src/services/storage/backupService';
import { SettingsService } from '../src/services/storage/settingsService';
import { WebDAVService } from '../src/services/sync/webdavService';
import type { WorkspaceBackupData } from '../src/services/storage/backupService';

const config = { ...(await SettingsService.getSettings()).webdav, enabled: true, autoSyncOnSave: true,
  serverUrl: 'https://old.invalid/dav/', username: 'old', basePath: '/maps/archive/' };
const data = { documents: [] } as unknown as WorkspaceBackupData;
const original = globalThis.fetch;
const requests: string[] = [];
const cases: [string, () => Promise<void>][] = [];
const run = (name: string, task: () => Promise<void>) => cases.push([name, task]);

for (const stopAt of [0, 1, 2, 3]) {
  run('disable auto backup after ' + stopAt + ' requests', async () => {
    const controller = new AbortController();
    if (!stopAt) controller.abort();
    globalThis.fetch = async (_url, init) => {
      requests.push(init?.method || 'GET');
      if (requests.length === stopAt) controller.abort();
      return new Response(null, { status: 201 });
    };
    const result = await WebDAVService.uploadBackup(config, data, controller.signal);
    assert.deepEqual(requests, ['MKCOL', 'MKCOL', 'PUT', 'PUT'].slice(0, stopAt));
    assert.equal(result.success, false);
  });
}

run('a cancelled queued backup never writes to either account or stops manual uploads', async () => {
  const controller = new AbortController();
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  globalThis.fetch = async (url, init) => {
    requests.push(new URL(String(url)).hostname + ':' + init?.method);
    if (requests.length === 1) await blocked;
    return new Response(null, { status: 201 });
  };
  const manual = WebDAVService.uploadBackup({ ...config, serverUrl: 'https://manual.invalid/', basePath: '/' }, data);
  const mutable = { ...config };
  const automatic = WebDAVService.uploadBackup(mutable, data, controller.signal);
  mutable.username = 'new'; mutable.serverUrl = 'https://new.invalid/';
  controller.abort();
  const next = WebDAVService.uploadBackup({ ...mutable, basePath: '/' }, data);
  release();
  const results = await Promise.all([manual, automatic, next]);
  assert.deepEqual(requests, ['manual.invalid:PUT', 'manual.invalid:PUT', 'new.invalid:PUT', 'new.invalid:PUT']);
  assert.deepEqual(results.map(result => result.success), [true, false, true]);
});

for (const stage of ['permission', 'workspace']) {
  run('invalidating the save during ' + stage + ' prevents network access', async () => {
    const originalPermission = WebDAVService.hasServerPermission;
    const originalWorkspace = BackupService.getFullWorkspaceData;
    const controller = new AbortController();
    let active = true, snapshots = 0;
    globalThis.fetch = async () => { requests.push('unexpected'); return new Response(null, { status: 201 }); };
    try {
      WebDAVService.hasServerPermission = async () => { if (stage === 'permission') active = false; return true; };
      BackupService.getFullWorkspaceData = async () => { snapshots++; controller.abort(); return data; };
      assert.equal(await runAutoBackup(config, controller.signal, () => active), undefined);
      assert.equal(snapshots, stage === 'permission' ? 0 : 1);
      assert.deepEqual(requests, []);
    } finally {
      WebDAVService.hasServerPermission = originalPermission;
      BackupService.getFullWorkspaceData = originalWorkspace;
    }
  });
}

run('an abort interrupts a stalled transport and frees the queue for the next backup', async () => {
  const controller = new AbortController();
  let started!: () => void;
  const first = new Promise<void>(resolve => { started = resolve; });
  globalThis.fetch = async (_url, init) => {
    requests.push(init?.method || 'GET');
    if (requests.length === 1) { started(); return new Promise<Response>(() => {}); }
    return new Response(null, { status: 201 });
  };
  const pending = WebDAVService.uploadBackup(config, data, controller.signal);
  await first;
  const next = WebDAVService.uploadBackup({ ...config, basePath: '/' }, data);
  controller.abort();
  assert.equal((await pending).success, false);
  assert.equal((await next).success, true);
  assert.deepEqual(requests, ['MKCOL', 'PUT', 'PUT']);
});

run('resetting an obsolete pending notice preserves warnings and newer saves', async () => {
  assert.deepEqual(clearPendingBackup({ state: 'saved', message: AUTO_BACKUP_PENDING }),
    { state: 'saved', message: '已保存到本地' });
  for (const state of ['error', 'warning', 'saving', 'saved'] as const) {
    const current = { state, message: 'another operation' };
    assert.equal(clearPendingBackup(current), current);
  }
});

run('backup writes stay at the configured endpoint and do not inherit browser credentials', async () => {
  globalThis.fetch = async (_url, init) => {
    assert.equal(init?.redirect, 'error');
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.body, 'mock');
    return new Response(null, { status: 201 });
  };
  await requestWebDAV(config.serverUrl, { method: 'PUT', body: 'mock' });
});

run('abort frees a blocked response reader even if the transport ignores its signal', async () => {
  let cancelled = 0;
  const stream = new ReadableStream<Uint8Array>({ cancel() { cancelled++; } });
  globalThis.fetch = async () => new Response(stream);
  const controller = new AbortController();
  const request = requestWebDAV(config.serverUrl, { signal: controller.signal });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(stream.locked);
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
  assert.equal(cancelled, 1);
  assert.ok(!stream.locked);
});

run('the connection probe skips an unused response body', async () => {
  let cancelled = 0;
  const stream = new ReadableStream<Uint8Array>({ cancel() { cancelled++; } });
  globalThis.fetch = async () => new Response(stream, { status: 207 });
  const response = await requestWebDAV(config.serverUrl, { method: 'PROPFIND' }, { timeoutMs: 50, statusOnly: true });
  assert.equal(response.status, 207);
  assert.equal(cancelled, 1);
});

run('reject malformed UTF-8 before it can silently replace text in a restored backup', async () => {
  globalThis.fetch = async () => new Response(new Uint8Array([34, 0xc3, 0x28, 34]));
  await assert.rejects(requestWebDAV(config.serverUrl, {}), /UTF-8/i);
});

run('directory parsing rejects DTDs and oversized listings before DOM allocation', async () => {
  globalThis.fetch = async () => new Response('<!DOCTYPE multistatus><multistatus/>', { status: 207 });
  await assert.rejects(WebDAVService.listBackupVersions(config), /DOCTYPE/);
  globalThis.fetch = async () => new Response('small', { status: 207, headers: { 'Content-Length': String(9 * 1024 * 1024) } });
  await assert.rejects(WebDAVService.listBackupVersions(config), /上限/);
});

run('directory response includes each valid UTC backup once and ignores unrelated paths', async () => {
  const file = 'mindflow-workspace-20240229T135959Z-aabbccdd.json';
  const bad = file.replace('20240229', '20230229');
  const hrefs = [file, file, bad, 'https://other.invalid/' + file, '../' + file];
  const originalParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString() {
      return { getElementsByTagName: (tag: string) => tag === 'parsererror' ? [] :
        hrefs.map(textContent => ({ localName: 'href', textContent })) };
    }
  } as unknown as typeof DOMParser;
  globalThis.fetch = async () => new Response('<multistatus/>', { status: 207 });
  try {
    assert.deepEqual(await WebDAVService.listBackupVersions(config),
      [{ fileName: file, createdAt: Date.UTC(2024, 1, 29, 13, 59, 59) }]);
  } finally { globalThis.DOMParser = originalParser; }
});

run('invalid WebDAV configuration returns a recoverable result before any request', async () => {
  globalThis.fetch = async () => { requests.push('unexpected'); return new Response(null, { status: 200 }); };
  for (const invalid of [{ basePath: '/maps/../secret' }, { serverUrl: 'ftp://other.invalid/data' },
    { serverUrl: 'https:///missing-host' }, { serverUrl: 'https://old.invalid/dav/?' }, { basePath: '/maps/%00' }]) {
    const bad = { ...config, ...invalid };
    assert.equal((await WebDAVService.testConnection(bad)).success, false);
    assert.equal((await WebDAVService.downloadBackup(bad)).success, false);
    assert.equal((await WebDAVService.uploadBackup(bad, data)).success, false);
  }
  assert.equal(requests.length, 0);
  assert.equal(WebDAVService.buildUrl('host.invalid:8443/dav/', '/maps'), 'https://host.invalid:8443/dav/maps');
});

run('folder creation uses one server even if the original settings change mid-request', async () => {
  const mutable = { ...config };
  globalThis.fetch = async url => {
    requests.push(new URL(String(url)).origin);
    mutable.serverUrl = 'https://other.invalid/';
    return new Response(null, { status: 201 });
  };
  assert.equal(await WebDAVService.ensureRemoteFolder(mutable), true);
  assert.deepEqual(requests, ['https://old.invalid', 'https://old.invalid']);
});

run('a pending latest pointer is not reported as a completed backup', async () => {
  globalThis.fetch = async url => new Response(null, { status: String(url).endsWith('backup.json') ? 202 : 201 });
  const result = await WebDAVService.uploadBackup(config, data);
  assert.equal(result.success, false);
  assert.equal(result.statusCode, 202);
  assert.match(result.message, /历史版本/);
});

run('direct restore rejects a timestamp that would be skipped by the listing', async () => {
  globalThis.fetch = async () => { requests.push('unexpected'); return new Response('{}'); };
  const result = await WebDAVService.downloadBackup(config, 'mindflow-workspace-20250229T130000Z-aabbccdd.json');
  assert.equal(result.success, false);
  assert.equal(requests.length, 0);
});

let failures = 0;
for (const [name, task] of cases) {
  requests.length = 0;
  try { await task(); console.log('PASS', name, requests); }
  catch (error) { failures++; console.error('FAIL', name, requests, String(error)); }
  finally { globalThis.fetch = original; }
}
assert.equal(failures, 0);
