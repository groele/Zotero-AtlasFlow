/**
 * Zotero AtlasFlow - ItemPane CSS Style Declarations and Injection
 */

export function ensureItemPaneStyles(doc: any, getZotero?: () => any): void {
  if (!doc || doc.getElementById('mindflow-itempane-styles')) return;
  try {
    const style = doc.createElementNS
      ? doc.createElementNS('http://www.w3.org/1999/xhtml', 'style')
      : doc.createElement('style');
    style.id = 'mindflow-itempane-styles';
    style.textContent = `
      item-pane-custom-section[data-pane*="mindflow-item-pane"],
      item-pane-custom-section[data-pane*="mindflow-item-pane"] > collapsible-section,
      item-pane-custom-section[data-pane*="mindflow-item-pane"] [data-type="body"] {
        min-width: 0;
        max-width: 100%;
        box-sizing: border-box;
      }

      /* Zotero ItemPane Sidenav Icon Rail */
      item-pane-sidenav .btn[data-pane*="mindflow-item-pane"] {
        width: 28px !important;
        height: 28px !important;
        min-width: 28px !important;
        padding: 4px !important;
        overflow: hidden !important;
        font-size: 0 !important;
        line-height: 0 !important;
        color: transparent !important;
        white-space: nowrap !important;
        background-image: url("chrome://mindflow/content/icons/mindflow.svg") !important;
        background-size: 20px 20px !important;
        background-position: center !important;
        background-repeat: no-repeat !important;
      }

      item-pane-sidenav .btn[data-pane*="mindflow-item-pane"] .icon {
        display: none !important;
      }

      /* ItemPane Section Header Icon (Native & Custom fallbacks) */
      item-pane-custom-section[data-pane*="mindflow-item-pane"] .icon,
      item-pane-custom-section[data-pane*="mindflow-item-pane"] button.header .icon,
      item-pane-custom-section[data-pane*="mindflow-item-pane"] collapsible-section .icon {
        content: "" !important;
        background-image: url("chrome://mindflow/content/icons/mindflow.svg") !important;
        background-size: 16px 16px !important;
        background-position: center !important;
        background-repeat: no-repeat !important;
        display: inline-block !important;
        width: 16px !important;
        height: 16px !important;
        min-width: 16px !important;
        min-height: 16px !important;
        margin-inline-end: 6px !important;
        vertical-align: middle !important;
      }

      /* One scoped palette and spacing system for the native item pane. */
      .mf-pane-wrap {
        --accent: light-dark(#195da6, #99caff);
        --ink: var(--fill-primary, CanvasText);
        --quiet: var(--fill-secondary, light-dark(#586475, #b1becd));
        --line: color-mix(in srgb, var(--ink) 14%, transparent);
        --surface: light-dark(#ffffffa6, #ffffff0a);
        --hover: color-mix(in srgb, var(--accent) 10%, transparent);
        display: flex; flex-direction: column; gap: 8px;
        container: atlas / inline-size;
        color: var(--ink); width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box;
        padding: 5px 2px 10px; font: inherit; line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .mf-pane-wrap * { box-sizing: border-box; min-width: 0; }
      .mf-pane-wrap :is(button,select) {
        margin: 0; font: inherit; line-height: 1.4; color: inherit; max-width: 100%;
        border-radius: 6px; border: 1px solid var(--line); background-color: var(--surface);
        padding: 6px 8px; min-height: 32px; cursor: pointer; box-shadow: none;
      }
      .mf-pane-wrap button {
        appearance: none; display: flex; align-items: center; justify-content: center;
        gap: 7px; white-space: normal; text-align: center; background-image: none;
      }
      .mf-pane-wrap button:disabled { opacity: .5; cursor: default; }
      .mf-pane-wrap button:enabled:hover { background-color: var(--hover); color: var(--accent); }
      .mf-pane-wrap :is(button, select):focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
      .mf-pane-wrap .mf-header-top, .mf-pane-wrap .mf-maps-header {
        display: flex; align-items: center; gap: 6px; flex-wrap: wrap; justify-content: space-between;
      }
      .mf-pane-wrap .mf-caption, .mf-pane-wrap .mf-map-card-meta, .mf-pane-wrap .mf-status-readonly {
        font-size: 12px; color: var(--quiet);
      }
      .mf-pane-wrap .mf-header-top > :first-child, .mf-pane-wrap .mf-maps-title { font-weight: 600; }
      .mf-pane-wrap .mf-target-title {
        font-size: 1.06em; line-height: 1.45; font-weight: 500; margin-block: -4px 2px;
        display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden;
      }
      .mf-pane-wrap .mf-reading, .mf-pane-wrap .mindflow-pane-actions {
        display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 6px;
      }
      .mf-pane-wrap .mf-reading, .mf-pane-wrap .mf-maps-section {
        border-bottom: 1px solid var(--line); padding-bottom: 12px; margin-bottom: 4px;
      }
      .mf-pane-wrap .mf-create-section { display: grid; gap: 8px; grid-template-columns: minmax(0,1fr); }
      .mf-pane-wrap .mf-template-select { width: 100%; text-overflow: ellipsis; }
      .mf-pane-wrap .mf-btn-primary {
        background: var(--accent); color: light-dark(white,#102942); border-color: transparent;
        min-height: 35px; font-weight: 600;
      }
      .mf-pane-wrap .mf-btn-primary:enabled:hover { background: light-dark(#134e8d,#badcff); color: light-dark(white,#102942); }
      .mf-pane-wrap .mf-btn-primary:focus-visible { outline-color: currentColor; outline-offset: -4px; }
      .mf-pane-wrap .mindflow-pane-actions { margin-top: 5px; padding-top: 7px; border-top: 1px solid var(--line); gap: 1px 6px; }
      .mf-pane-wrap .mindflow-pane-actions button, .mf-pane-wrap .mf-tool-btn-pdf,
      .mf-pane-wrap .mf-btn-refresh, .mf-pane-wrap .mf-card-btn {
        background: transparent; border-color: transparent; min-height: 26px; padding: 3px 4px;
      }
      .mf-pane-wrap .mindflow-pane-actions button { justify-content: start; min-height: 31px; text-align: start; }
      .mf-pane-wrap [data-mindflow-action="workbench"] { grid-column: 1/-1; font-weight: 600; }
      .mf-pane-wrap [data-mindflow-action="workbench"]::after {
        content: ''; width: 6px; height: 6px; border: solid var(--quiet); border-width: 1.5px 1.5px 0 0;
        transform: rotate(45deg); margin-inline: auto 5px;
      }
      .mf-pane-wrap .mf-tool-btn-pdf { color: var(--accent); font-size: 12px; }
      .mf-pane-wrap .mf-action-status:empty { display: none; }
      .mf-pane-wrap .mf-action-status { color: light-dark(#a03629,#ffb6ab); }
      .mf-pane-wrap .mf-maps-list { display: grid; gap: 6px; max-height: 240px; overflow: auto; margin-top: 5px; }
      .mf-pane-wrap .mf-map-card { padding: 8px; background: var(--surface); border: 1px solid var(--line); border-radius: 7px; cursor: pointer; }
      .mf-pane-wrap .mf-map-card:hover { border-color: var(--accent); }
      .mf-pane-wrap .mf-map-name { display: block; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; font-weight: 600; }
      .mf-pane-wrap .mf-map-card-actions { display: flex; flex-wrap: wrap; justify-content: space-between; margin-top: 4px; font-size: 12px; }
      .mf-pane-wrap .mf-card-btn-primary { color: var(--accent); font-weight: 600; }
      .mf-pane-wrap .mf-btn-refresh { font-size: 16px; width: 28px; margin-inline-start: auto; }
      .mf-pane-wrap .mf-map-count { font-size: 12px; padding: 0 6px; border-radius: 10px; background: var(--hover); color: var(--accent); }
      .mf-pane-wrap .mf-map-card:focus-within { border-color: var(--accent); }
      .mf-pane-wrap .mf-map-card-meta { font-variant-numeric: tabular-nums; margin-top: 2px; }
      .mf-pane-wrap .mf-map-card-actions { gap: 2px; }
      .mf-pane-wrap .mf-map-card-actions button { min-height: 28px; }
      @container atlas (max-width: 270px) {
        .mf-pane-wrap .mf-map-card-actions button { padding-inline: 2px; }
        .mf-pane-wrap .mf-reading button { gap: 4px; padding-inline: 3px; }
      }
      .mf-pane-wrap button:is([data-mindflow-action], .mf-btn-primary)::before {
        content: ''; flex: none; width: 16px; height: 16px; background: currentColor; mask: var(--glyph) center / contain no-repeat;
      }
      .mf-pane-wrap .mf-reading button::before { background: var(--accent); }
      @container atlas (max-width: 207px) {
        .mf-pane-wrap .mf-reading, .mf-pane-wrap .mindflow-pane-actions { grid-template-columns: minmax(0,1fr); }
      }
      @media (forced-colors: active) { .mf-pane-wrap button { border: 1px solid ButtonText; } }
      .mf-pane-wrap [data-mindflow-action="ai"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M10 3Q10 11 2 12Q10 13 10 21Q11 13 19 12Q11 11 10 3Z M19 2V8M16 5H22'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="workspace"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M3 4H21V20H3Z M11 4V20 M14 9H18 M14 13H17'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="workbench"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M3 4H10V11H3Z M14 4H21V11H14Z M3 15H10V20H3Z M14 15H21V20H14Z'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="pdf"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M5 2H14L19 7V22H5Z M14 2V8H19 M9 12H15M9 16H13'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="import"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M12 3V15 M7 10L12 15L17 10 M4 15V21H20V15'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="blank"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M5 2H14L19 7V22H5Z M12 10V17M8.5 13.5H15.5'/></svg>"); }
      .mf-pane-wrap .mf-btn-primary { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M2 9H8V15H2Z M16 3H22V9H16Z M16 15H22V21H16Z M8 12H12V6H16 M12 12V18H16'/></svg>"); }
    `;
    (doc.head || doc.documentElement)?.appendChild(style);
  } catch (e) {
    getZotero?.()?.logError?.('[AtlasFlow] Failed to inject itemPane styles: ' + e);
  }
}
