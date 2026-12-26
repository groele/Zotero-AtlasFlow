import type { createBackup as BackupFactory } from './snapshots';
import { workspaceArchive } from './workspace';
import { ensure } from './location';

const prefix = 'extensions.mindflow.backup.';
type Exclusive = <T>(work: () => Promise<T>) => Promise<T>;
type Storage = Parameters<typeof workspaceArchive>[0];

export function createLocalBackups(z: any, path: any, version: string, storage: Storage, exclusive: Exclusive, createBackup: typeof BackupFactory) {
  const archive = createBackup({
    plugin: 'AtlasFlow', addonId: 'mindflow@groele.org', version,
    host: { Zotero: z, PathUtils: path, IOUtils: storage.io },
    sources: () => [storage.getWorkspaceDir()],
  });
  const workspace = workspaceArchive(storage, archive);
  const get = (key: string) => z.Prefs.get(prefix + key, true);
  const set = (key: string, value: string | number | boolean) => z.Prefs.set(prefix + key, value, true);
  const root = () => String(get('directory') || '');
  function number(key: string, fallback: number, min: number, max: number) {
    const n = get(key);
    return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  }
  const settings = () => ({
    enabled: get('auto') !== false, hours: number('hours', 24, 1, 168),
    keep: number('keep', 11, 2, 100), directory: root(), status: String(get('status') || ''),
  });
  async function details() {
    const dir = root();
    const { snapshots } = await archive.folders(dir);
    const ids = await archive.list(dir);
    return { snapshots, ids };
  }
  async function choose(dir: string) {
    const target = await archive.validateRoot(dir);
    set('directory', dir ? target : '');
    set('checked', '');
    set('status', '');
  }
  async function open() {
    const dir = await archive.validateRoot(root());
    const { snapshots } = await archive.folders(dir);
    await storage.io.makeDirectory(snapshots, { createAncestors: true, ignoreExisting: true });
    await archive.inspectTree(snapshots);
    z.launchFile(snapshots);
  }
  let active = false;
  let closed = false;
  let pending: Promise<unknown> | undefined;
  function run<T>(job: () => Promise<T>): Promise<T> {
    if (active || closed) return Promise.reject(new Error('Backup unavailable'));
    active = true;
    const result = Promise.resolve().then(job).finally(() => { active = false; });
    pending = result.catch(() => {});
    return result;
  }
  async function save(kind: 'manual' | 'auto') {
    const dir = root();
    const records = await exclusive(workspace.capture);
    if (!Object.keys(records).length) return '';
    if (kind === 'auto' && (!settings().enabled || closed)) return '';
    const destination = await archive.save(dir, workspace.payload(records), kind, settings().keep);
    if (root() === dir) {
      set('status', path.filename(destination));
      set('checked', String(Date.now()));
    }
    return path.filename(destination) as string;
  }
  async function due() {
    const { enabled, hours } = settings();
    const elapsed = Date.now() - Number(get('checked') || 0);
    if (closed || active || !enabled || (elapsed >= 0 && elapsed < hours * 3600000)) return;
    await run(() => save('auto')).catch(() => { set('status', 'failed'); });
  }
  let timer: { cancel(): void } | undefined;
  function start(schedule: (callback: () => void, delay: number) => { cancel(): void }) {
    if (timer || closed) return;
    const tick = () => {
      if (closed) return;
      timer = schedule(tick, 15 * 60_000);
      void due().catch(() => z.logError?.('[AtlasFlow] Backup unavailable'));
    };
    timer = schedule(tick, 20_000);
  }
  async function stop() {
    closed = true;
    timer?.cancel();
    await pending;
  }
  return {
    start, stop, due, settings, details, open: () => run(open),
    choose: (dir: string) => run(() => choose(dir)),
    save: () => run(() => save('manual')),
    verify: (id: string) => run(async () => workspace.maps(await workspace.read(root(), id))),
    restore: (id: string, confirm: (n: number) => boolean, copyId?: string) =>
      run(() => exclusive(() => workspace.restore(root(), id, confirm, copyId))),
    configure(enabled: boolean, hours: number, keep: number) {
      ensure(typeof enabled === 'boolean' && Number.isInteger(hours) && hours >= 1 && hours <= 168);
      ensure(Number.isInteger(keep) && keep >= 2 && keep <= 100);
      set('auto', enabled);
      set('hours', hours);
      set('keep', keep);
    },
  };
}
export type LocalBackups = ReturnType<typeof createLocalBackups>;

export const MindFlowBackupService = { createLocalBackups };
(function (global: any) { global.MindFlowBackupService = MindFlowBackupService; })(globalThis);
