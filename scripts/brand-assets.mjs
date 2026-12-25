import { Resvg } from '@resvg/resvg-js';

// The two page paths have transparent branches. They also work as a single
// foreground colour in Zotero's contextual sidebar, without any white overlay.
export function renderBrandAssets(mark) {
  const glyph = mark.replace(/<defs>[^]*?<\/defs>\s*/, '')
    .replace(/fill="url\(#[\w-]+\)"/g, 'fill="context-fill currentColor"')
    .replace('<svg ', '<svg width="16" height="16" ');
  if (glyph.includes('url(') || !glyph.includes('context-fill')) {
    throw new Error('The contextual icon must use the host foreground colour');
  }

  const files = new Map();
  const add = (name, data) => {
    if (name !== 'icon.svg') files.set('chrome/content/icons/' + name, data);
    files.set('chrome/content/assets/icons/' + name, data);
  };
  for (const name of ['icon.svg', 'mindflow.svg', 'mindflow-toolbar.svg', 'toolbar-mindflow.svg', 'icon-accent.svg']) {
    add(name, Buffer.from(mark));
  }
  add('sidebar-tab-mindflow.svg', Buffer.from(glyph));
  for (const size of [16, 32, 48, 64, 96, 128, 256, 512]) {
    const image = new Resvg(mark, { fitTo: { mode: 'width', value: size } }).render();
    if (image.width !== size || image.height !== size) throw new Error('Expected a square AtlasFlow icon');
    add(`icon${size}.png`, image.asPng());
  }
  return files;
}
