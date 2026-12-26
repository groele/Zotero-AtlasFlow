import type { LocalBackups } from './host/backup/service';
import { updatePresentation } from './preferencePreview';
import { HTML, PREFIX } from './preferenceSchema';

declare const Zotero: any, Cc: any, Ci: any;

export function bindLocalBackups(win: Window, signal: AbortSignal) {
  const doc = win.document;
  const api: LocalBackups = Zotero.MindFlow?.Modules?.storage?.backups;
  if (!api || !doc.getElementById('mf-local')) return;
  const el = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById('mf-local-' + id) as T;
  const box = el<HTMLInputElement>('enabled');
  const hours = el<HTMLInputElement>('hours');
  const keep = el<HTMLInputElement>('keep');
  const list = el<HTMLSelectElement>('list');
  const map = el<HTMLSelectElement>('map');
  const status = el('status');
  const l10n = (doc as any).l10n;
  let busy = false;
  let verified = '';
  let generation = 0;
  const message = (id: string, args?: Record<string, string | number>) => {
    if (signal.aborted) return;
    status.toggleAttribute('data-error', id === 'failed');
    l10n.setAttributes(status, 'mindflow-local-' + id, args || null);
  };
  const option = (value: string, label: string) => {
    const item = doc.createElementNS(HTML, 'option') as HTMLOptionElement;
    item.value = value;
    item.textContent = label;
    return item;
  };
  function dependencies() {
    for (const button of doc.querySelectorAll<HTMLButtonElement>('#mf-local button')) {
      button.disabled = busy;
    }
    box.disabled = busy;
    hours.disabled = keep.disabled = busy || !box.checked;
    list.disabled = busy || !list.value;
    map.disabled = busy || !map.value;
    el<HTMLButtonElement>('verify').disabled = list.disabled;
    el<HTMLButtonElement>('restore').disabled = busy || !verified || verified !== list.value;
    el<HTMLButtonElement>('copy').disabled = map.disabled || verified !== list.value;
  }
  function sync() {
    const prefs = api.settings();
    box.checked = prefs.enabled;
    hours.value = String(prefs.hours);
    keep.value = String(prefs.keep);
    if (prefs.directory) el('path').textContent = prefs.directory;
    dependencies();
    updatePresentation(doc);
  }
  function invalidate() {
    verified = '';
    map.replaceChildren();
    dependencies();
  }
  async function refresh(selected?: string) {
    const token = ++generation;
    invalidate();
    const previous = selected || list.value;
    list.replaceChildren();
    const { snapshots, ids } = await api.details();
    if (token !== generation || signal.aborted) return;
    el('path').title = snapshots;
    el('path').textContent = snapshots.replace(/[\\/]backups[\\/]p-[0-9a-f]+[\\/]snapshots$/i, '');
    for (const id of ids) {
      const iso = id.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z-.+$/, '$1-$2-$3T$4:$5:$6Z');
      list.appendChild(option(id, new Date(iso).toLocaleString() + ' · ' + id.slice(-6)));
    }
    if (!ids.length) {
      const empty = option('', '');
      empty.setAttribute('data-l10n-id', 'mindflow-local-flow-empty-list');
      list.append(empty);
    }
    if (previous && ids.includes(previous)) list.value = previous;
    dependencies();
    message(api.settings().status === 'failed' ? 'failed' : 'count', { count: ids.length });
  }
  function action(key: string, run: () => Promise<void>) {
    el(key).addEventListener('click', async () => {
      if (busy || signal.aborted) return;
      busy = true;
      dependencies();
      message('working');
      try { await run(); }
      catch { invalidate(); message('failed'); }
      finally { busy = false; if (!signal.aborted) dependencies(); }
    }, { signal });
  }
  action('choose', async () => {
    const picker = Cc['@mozilla.org/filepicker;1'].createInstance(Ci.nsIFilePicker);
    picker.init((win as any).browsingContext ?? win, await l10n.formatValue('mindflow-local-choose'), Ci.nsIFilePicker.modeGetFolder);
    const ok = await new Promise<boolean>(resolve => picker.open((result: number) => resolve(result === Ci.nsIFilePicker.returnOK)));
    if (signal.aborted) return;
    if (ok && picker.file?.path) await api.choose(picker.file.path);
    await refresh();
  });
  action('default', async () => { await api.choose(''); await refresh(); });
  action('open', async () => { await api.open(); await refresh(); });
  action('refresh', () => refresh());
  action('save', async () => {
    const id = await api.save();
    await refresh(id);
    message(id ? 'saved' : 'empty');
  });
  list.addEventListener('change', () => { invalidate(); message('flow-selection'); }, { signal });
  action('verify', async () => {
    const id = list.value;
    const maps = await api.verify(id);
    if (signal.aborted || id !== list.value) return;
    verified = id;
    map.replaceChildren(...maps.map(m => option(m.id, (m.title || m.id) + ' · ' + m.id.slice(-6))));
    message('valid', { count: maps.length });
  });
  for (const key of ['copy', 'restore']) {
    action(key, async () => {
      const id = list.value;
      const copy = key === 'copy' ? map.value : undefined;
      const prompt = await l10n.formatValue('mindflow-local-confirm-' + key);
      if (!prompt || signal.aborted || !id || verified !== id || (key === 'copy' && !copy)) return;
      const count = await api.restore(id, () => !signal.aborted && win.confirm(prompt), copy);
      await refresh(id);
      message(count < 0 ? 'cancelled' : count ? 'restored' : 'unchanged', { count });
    });
  }
  for (const input of [box, hours, keep]) {
    input.addEventListener('change', () => {
      try { api.configure(box.checked, hours.valueAsNumber, keep.valueAsNumber); }
      catch { message('range'); }
      sync();
      void refresh().catch(() => message('failed'));
    }, { signal });
  }
  if (Zotero.Prefs.registerObserver && Zotero.Prefs.unregisterObserver) {
    for (const key of ['directory', 'auto', 'hours', 'keep', 'status']) {
      const id = Zotero.Prefs.registerObserver(PREFIX + 'backup.' + key, () => {
        if (signal.aborted || busy) return;
        sync();
        void refresh().catch(() => message('failed'));
      }, true);
      signal.addEventListener('abort', () => Zotero.Prefs.unregisterObserver(id), { once: true });
    }
  }
  sync();
  void refresh().catch(() => message('failed'));
}
