import { updatePresentation } from './preferencePreview';

/**
 * One tablist per pane. Overview checkboxes are shortcuts to the real controls;
 * only the existing field listeners persist settings or validate changes.
 */
const sessions = new WeakMap<HTMLElement, AbortController>();

export function syncOverview(doc: Document): void {
  for (const shortcut of doc.querySelectorAll<HTMLInputElement>('#mindflow-preferences-pane [data-mirror]')) {
    const control = doc.getElementById(shortcut.dataset.mirror!) as HTMLInputElement | null;
    shortcut.disabled = !control || control.disabled;
    shortcut.checked = control?.checked ?? false;
  }
  updatePresentation(doc);
}

export function bindPreferencesPane(win: Window): void {
  const doc = win.document;
  const root = doc.getElementById('mindflow-preferences-pane');
  if (!root) return;
  sessions.get(root)?.abort();
  const controller = new AbortController();
  sessions.set(root, controller);
  const { signal } = controller;
  win.addEventListener('unload', () => controller.abort(), { once: true, signal });

  const tabs = Array.from(root.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = tabs.map(tab => doc.getElementById(tab.getAttribute('aria-controls')!)!);
  const tablist = root.querySelector<HTMLElement>('[role="tablist"]')!;
  function select(index: number, focus = true) {
    if (!tabs[index]) return;
    tabs.forEach((tab, i) => {
      const active = index === i;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute('aria-selected', String(active));
      panels[i].hidden = !active;
    });
    const panel = panels[index];
    if (!panel.dataset.visited) {
      const first = panel.querySelector('details');
      if (first) first.open = true;
      panel.dataset.visited = 'true';
    }
    if (focus) tabs[index].focus({ preventScroll: true });
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(index), { signal });
    tab.addEventListener('keydown', event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const style = win.getComputedStyle(tablist);
      const across = style.direction === 'rtl' ? -1 : 1;
      const columns = Math.max(1, style.gridTemplateColumns.split(' ').length);
      let next: number;
      switch (event.key) {
        case 'ArrowRight': next = index + across; break;
        case 'ArrowLeft': next = index - across; break;
        case 'ArrowDown': next = index + columns; break;
        case 'ArrowUp': next = index - columns; break;
        case 'Home': next = 0; break;
        case 'End': next = tabs.length - 1; break;
        default: return;
      }
      event.preventDefault();
      event.stopPropagation();
      select((next + tabs.length) % tabs.length);
    }, { signal });
  });

  for (const button of root.querySelectorAll<HTMLButtonElement>('.mindflow-step')) {
    button.addEventListener('click', () => {
      const group = doc.getElementById(button.getAttribute('aria-controls')!) as HTMLDetailsElement | null;
      if (!group) return;
      const index = panels.findIndex(p => p.contains(group));
      if (index < 0) return;
      select(index, false);
      group.open = true;
      group.querySelector('summary')?.focus({ preventScroll: true });
      group.scrollIntoView({ block: 'nearest' });
    }, { signal });
  }

  for (const shortcut of root.querySelectorAll<HTMLInputElement>('[data-mirror]')) {
    shortcut.addEventListener('change', () => {
      const control = doc.getElementById(shortcut.dataset.mirror!) as HTMLInputElement | null;
      if (control && !control.disabled && control.checked !== shortcut.checked) control.click();
      syncOverview(doc);
    }, { signal });
  }
  select(Math.max(0, tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true')), false);
  syncOverview(doc);
  bindHostSearch(root, tablist, panels, tabs, signal);
}

// Zotero skips [hidden] subtrees during native preferences search. Temporarily
// reveal matching sections, never changing field values or the selected tab.
function bindHostSearch(root:HTMLElement, tablist:HTMLElement, panels:HTMLElement[],
  tabs:HTMLButtonElement[], signal:AbortSignal):void {
  const doc=root.ownerDocument;
  const search=doc.getElementById('prefs-search') as HTMLInputElement | null;
  if (!search) return;
  const groups=Array.from(root.querySelectorAll<HTMLDetailsElement>('details'));
  const footer=root.querySelector('footer');
  const normalize=(text:string)=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/g,' ');
  let saved:boolean[] | undefined;
  const restore=()=>{
    if (!saved) return;
    const previous=saved;
    saved=undefined;
    groups.forEach((group,i)=>{group.hidden=false;group.open=previous[i];});
    panels.forEach((panel,i)=>{panel.hidden=tabs[i].getAttribute('aria-selected')!=='true';});
    if (footer) footer.hidden=false;
    tablist.hidden=false;
    root.removeAttribute('data-searching');
  };
  const reveal=()=>{
    const term=normalize(search.value || '');
    if (!term) return restore();
    saved ??= groups.map(g=>g.open);
    root.setAttribute('data-searching','true');
    tablist.hidden=true;
    const matches=(el:Element)=>normalize(el.textContent || '').includes(term);
    if (footer) footer.hidden=!matches(footer);
    panels.forEach((panel,i)=>{
      const all=matches(tabs[i]);
      for(const group of panel.querySelectorAll('details')){
        group.hidden=!all && !matches(group);
        group.open=!group.hidden;
      }
      panel.hidden=!panel.querySelector('details:not([hidden]),footer:not([hidden])');
    });
  };
  search.addEventListener('command',reveal,{capture:true,signal});
  // A pane may be created by the search itself, before its localized text exists.
  root.closest('.pane-container')?.addEventListener('showing',reveal,{capture:true,signal});
  doc.getElementById('prefs-navigation')?.addEventListener('select',()=>{
    if (!search.value) restore();
  },{signal});
  signal.addEventListener('abort',restore,{once:true});
  reveal();
}
