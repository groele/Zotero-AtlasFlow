import { getTheme } from '../source/src/core/theme/themes';

/** The sample contains no project data. Use the editor's own palette for each branch. */
type Point = [number, number];
type Tree = { root: Point; branches: [Point, ...Point[]][] };
const samples: Record<string, Tree> = {
  mindmap: {
    root: [150, 46],
    branches: [
      [[221, 23], [273, 14], [273, 32]],
      [[221, 69], [273, 69]],
      [[79, 23], [27, 23]],
      [[79, 69], [27, 60], [27, 78]],
    ],
  },
  'logic-right': {
    root: [40, 46],
    branches: [
      [[143, 16], [245, 11], [245, 25]],
      [[143, 46], [245, 46]],
      [[143, 76], [245, 67], [245, 81]],
    ],
  },
  'org-down': {
    root: [150, 16],
    branches: [
      [[42, 49], [24, 79], [60, 79]],
      [[114, 49], [114, 79]],
      [[186, 49], [186, 79]],
      [[258, 49], [240, 79], [276, 79]],
    ],
  },
};

function route([x, y]: Point, [tx, ty]: Point, vertical: boolean, curve: string): string {
  const start = `M ${x} ${y}`;
  const end = `${tx} ${ty}`;
  if (curve === 'straight' || x === tx || y === ty) return `${start} L ${end}`;
  const mx = (x + tx) / 2, my = (y + ty) / 2;
  if (curve === 'rounded') {
    const r = Math.min(5, Math.abs(tx - x) / 2, Math.abs(ty - y) / 2);
    const dx = Math.sign(tx - x) * r, dy = Math.sign(ty - y) * r;
    return vertical
      ? `${start} V${my-dy} q0 ${dy} ${dx} ${dy} H${tx-dx} q${dx} 0 ${dx} ${dy} V${ty}`
      : `${start} H${mx-dx} q${dx} 0 ${dx} ${dy} V${ty-dy} q0 ${dy} ${dx} ${dy} H${tx}`;
  }
  return vertical
    ? `${start} C ${x} ${my} ${tx} ${my} ${end}`
    : `${start} C ${mx} ${y} ${mx} ${ty} ${end}`;
}

function renderMap(doc: Document): void {
  const host = doc.getElementById('mindflow-map-preview');
  if (!host) return;
  const read = (key: string) => (doc.getElementById('mindflow-pref-' + key) as HTMLSelectElement)?.value;
  const layout = read('defaultLayout');
  const curve = read('curveStyle');
  const palette = getTheme(read('defaultThemeId'));
  const multi = (doc.getElementById('mindflow-pref-rainbowBranches') as HTMLInputElement)?.checked;
  const pattern = read('canvasBackground');
  const stamp = [layout, curve, palette.id, multi, pattern].join('/');
  if (host.dataset.preview === stamp) return;
  const tree = samples[layout] ?? samples.mindmap;
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 300 92');
  svg.setAttribute('aria-hidden', 'true');
  const draw = (tag: 'rect'|'circle'|'path', attrs: Record<string, string|number>) => {
    const child = doc.createElementNS(svg.namespaceURI, tag);
    for (const [name, value] of Object.entries(attrs)) child.setAttribute(name, String(value));
    svg.append(child);
  };
  const rect = ([x,y]: Point, w: number, h: number, r: number, fill: string, opacity = 1) =>
    draw('rect', { x:x-w/2, y:y-h/2, width:w, height:h, rx:r, fill, opacity });
  const branchColor = (i: number) => {
    const color = multi ? palette.branchColors[i % palette.branchColors.length] : palette.rootBg;
    return `light-dark(${color}, color-mix(in srgb, ${color} 64%, white))`;
  };
  const edge = (a: Point, b: Point, i: number, secondary = false) =>
    draw('path', { d:route(a, b, layout === 'org-down', curve), fill:'none', stroke:branchColor(i),
      'stroke-width':secondary ? 1.45 : 2, opacity:secondary ? 0.56 : 0.85 });
  tree.branches.forEach(([main, ...leaves], i) => {
    edge(tree.root, main, i);
    leaves.forEach(leaf => edge(main, leaf, i, true));
  });
  tree.branches.forEach(([main, ...leaves], i) => {
    const color = branchColor(i);
    const [x,y] = main;
    for (const leaf of leaves) {
      rect(leaf, 28, 10, 4, 'var(--mf-paper)');
      rect(leaf, 28, 10, 4, color, 0.14);
      rect(leaf, 16, 2, 1, color, 0.72);
    }
    rect(main, 42, 17, 5, 'var(--mf-paper)');
    draw('rect', {x:x-21,y:y-8.5,width:42,height:17,rx:5,stroke:color,fill:color,'fill-opacity':0.09,'stroke-opacity':0.62});
    draw('circle', {cx:x-12, cy:y, r:2.5, fill:color});
    rect([x+5,y], 18, 2.5, 1.25, color, 0.7);
  });
  const [x,y] = tree.root;
  rect(tree.root, 53, 25, 7, palette.rootBg);
  draw('circle', {cx:x-16, cy:y, r:3.6, fill:palette.rootText});
  rect([x+6,y-2.75], 23, 2.5, 1.25, palette.rootText);
  rect([x+2,y+2.75], 15, 2.5, 1.25, palette.rootText, 0.65);
  host.dataset.pattern = pattern;
  host.dataset.preview = stamp;
  host.replaceChildren(svg);
}

/** Folded groups summarize non-sensitive values only. Never surface credentials or folder names. */
export function updatePresentation(doc: Document): void {
  if (!doc.getElementById('mindflow-map-preview')) return;
  const get = (id: string) => doc.getElementById('mindflow-pref-' + id) as HTMLInputElement;
  const set = (key: string, message: string, args?: Record<string, string|number>) => {
    const badge = doc.getElementById('mindflow-value-' + key);
    if (!badge) return;
    const id = 'mindflow-pref-value-' + message;
    const values = args ? JSON.stringify(args) : null;
    if (badge.getAttribute('data-l10n-id') === id && badge.getAttribute('data-l10n-args') === values) return;
    if (values) badge.setAttribute('data-l10n-args', values);
    else badge.removeAttribute('data-l10n-args');
    badge.setAttribute('data-l10n-id', id);
  };
  for (const key of ['quick', 'buttons', 'import', 'behavior', 'archive']) {
    const checks = [...doc.querySelectorAll<HTMLInputElement>('#mindflow-group-' + key + ' input[type="checkbox"]')];
    set(key, 'enabled', { count: checks.filter(c => c.checked).length, total: checks.length });
  }
  const select = (key: string) => (doc.getElementById('mindflow-pref-' + key) as HTMLSelectElement);
  set('start', get('zoteroWindowMode').value === 'window' ? 'window' : 'tab');
  set('workspace', get('workbenchDockPosition').value === 'right' ? 'right' : 'left');
  set('analysis', 'pages', { pages: get('aiMaxPdfPages').value });
  set('canvas', 'theme', { name: select('defaultThemeId').selectedOptions[0]?.textContent || '' });
  set('zoom', 'zoom', { step: Math.round(Number(get('zoomStep').value) * 100) });
  if (get('autoSnapshotEnabled').checked) {
    set('snapshots', 'interval', { minutes:get('autoSnapshotIntervalMinutes').value });
  } else set('snapshots', 'off');
  set('mirror', (doc.getElementById('mf-local-enabled') as HTMLInputElement | null)?.checked ? 'auto' : 'manual');
  set('cloud', !get('webdav-enabled').checked ? 'off' : get('webdav-autoSyncOnSave').checked ? 'auto' : 'manual');
  const placements = [...doc.querySelectorAll<HTMLSelectElement>('#mindflow-group-placement select')];
  set('placement', 'visible', { count: placements.filter(s => !s.disabled && s.value !== 'hidden').length });
  renderMap(doc);
}
