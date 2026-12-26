import { ensure } from './location';
import type { createBackup } from './snapshots';

type Archive = ReturnType<typeof createBackup>;
type Records = Record<string, string>;
type Storage = {
  getWorkspaceDir(): string;
  fileFor(key: string): string;
  readFile(key: string): Promise<string | null>;
  keys(): Promise<string[]>;
  validators: {
    validateHostDocument(doc: unknown): void;
    validateHostInbox(items: unknown[]): unknown;
    validateHostSnapshots(history: unknown[], id: string): unknown;
  };
  io: any;
};
const inbox = 'mindflow_inbox_items';
const doc = 'mindflow_doc_';
const history = 'mindflow_snapshots_';
const allowed = /^mindflow_(?:inbox_items|doc_[\w-]{1,148}|snapshots_[\w-]{1,148})$/;
const format = 'atlasflow.workspace';
const filename = 'workspace.json';

export function workspaceArchive(storage: Storage, archive: Archive) {
  const { validators, io, fileFor, getWorkspaceDir, readFile } = storage;
  function validate(records: Records) {
    ensure(records && typeof records === 'object' && !Array.isArray(records));
    const seen = new Set<string>();
    for (const [key, raw] of Object.entries(records)) {
      ensure(allowed.test(key) && typeof raw === 'string' && !seen.has(key.toLowerCase()));
      seen.add(key.toLowerCase());
      const value = JSON.parse(raw);
      if (key === inbox) validators.validateHostInbox(value);
      else if (key.startsWith(history)) {
        const id = key.slice(history.length);
        ensure(Object.hasOwn(records, doc + id));
        validators.validateHostSnapshots(value, id);
      } else {
        ensure(key === doc + value.id);
        validators.validateHostDocument(value);
      }
    }
    return records;
  }
  async function capture() {
    await archive.inspectTree(getWorkspaceDir());
    const records: Records = {};
    const keys = new Set(await storage.keys());
    keys.add(inbox);
    for (const key of keys) {
      if (key.startsWith(doc)) keys.add(history + key.slice(doc.length));
    }
    let size = 0;
    for (const key of [...keys].sort()) {
      if (!allowed.test(key)) continue;
      if (key.startsWith(history) && !Object.hasOwn(records, doc + key.slice(history.length))) continue;
      for (const file of [fileFor(key), fileFor(key) + '.bak']) {
        if (await io.exists(file)) ensure((await archive.direct(file, 'regular')).size <= 128 * 1024 ** 2);
      }
      const raw = await readFile(key);
      if (raw !== null) {
        size += raw.length;
        ensure(size < 128 * 1024 ** 2);
        records[key] = raw;
      }
    }
    return validate(records);
  }
  function payload(records: Records) {
    return { [filename]: JSON.stringify({ format, schema: 1, records: validate(records) }) };
  }
  async function read(root: string, id: string): Promise<Records> {
    const files = await archive.read(root, id);
    ensure(Object.keys(files).length === 1 && Object.hasOwn(files, filename));
    const envelope = JSON.parse(files[filename]);
    ensure(envelope.format === format && envelope.schema === 1 && Object.keys(envelope).length === 3);
    return validate(envelope.records);
  }
  function maps(records: Records) {
    return Object.keys(records).filter(k => k.startsWith(doc)).map(key => ({
      id: key.slice(doc.length), title: String(JSON.parse(records[key]).title).slice(0, 160),
    }));
  }
  async function missing(key: string) {
    const path = fileFor(key);
    if (await io.exists(path) || await io.exists(path + '.bak') || await readFile(key) !== null) return false;
    if (key.startsWith(doc)) {
      const id = key.slice(doc.length);
      if (await readFile('mindflow_deleted_doc_' + id) !== null || await readFile('mindflow_pending_' + id) !== null) return false;
    }
    return true;
  }
  async function plan(records: Records, copyId?: string) {
    const additions: Records = {};
    if (copyId) {
      const key = doc + copyId;
      ensure(Object.hasOwn(records, key));
      const item = JSON.parse(records[key]);
      // Copies never inherit links that can write through to a Zotero attachment.
      const id = 'recovered_' + archive.nonce();
      item.id = id;
      item.revision = 1;
      item.updatedAt = Date.now();
      delete item.metadata;
      ensure(await missing(doc + id));
      additions[doc + id] = JSON.stringify(item);
    } else {
      for (const { id } of maps(records)) {
        if (!await missing(doc + id)) continue;
        if (!await missing(history + id)) continue;
        additions[doc + id] = records[doc + id];
        if (records[history + id]) additions[history + id] = records[history + id];
      }
      if (records[inbox] && await missing(inbox)) additions[inbox] = records[inbox];
    }
    return validate(additions);
  }
  async function restore(root: string, id: string, confirm: (count: number) => boolean, copyId?: string) {
    const input = await read(root, id);
    await archive.inspectTree(getWorkspaceDir());
    const additions = await plan(input, copyId);
    const entries = Object.entries(additions);
    if (!entries.length) return 0;
    if (!confirm(entries.length)) return -1;
    const before = await capture();
    await archive.save(root, payload(before), 'pre-restore', 11);
    const directory = getWorkspaceDir();
    await io.makeDirectory(directory, { createAncestors: true, ignoreExisting: true });
    await archive.inspectTree(directory);
    const created: [string, string][] = [];
    try {
      for (const [key, raw] of entries) {
        ensure(await missing(key));
        const file = fileFor(key);
        const staging = file + '.restore-' + archive.nonce();
        await io.writeUTF8(staging, raw, { mode: 'create', flush: true });
        ensure(await io.readUTF8(staging) === raw);
        await io.move(staging, file, { noOverwrite: true });
        created.push([file, raw]);
        ensure(await io.readUTF8(file) === raw);
      }
    } catch (error) {
      for (const [file, raw] of created.reverse()) {
        await archive.direct(file, 'regular');
        if (await io.readUTF8(file) === raw) await io.remove(file);
      }
      throw error;
    }
    return entries.length;
  }
  return { capture, payload, read, restore, maps };
}
