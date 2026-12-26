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
      /* Mirror the spacing and host tokens of the BridgeFlow lookup and PDF toolbars. */
      .mf-pane-wrap {
        --mf-ink: var(--fill-primary, light-dark(#23262b,#eee));
        --mf-muted: var(--fill-secondary, light-dark(#5b616b,#bbc2cf));
        --mf-line: color-mix(in srgb, var(--mf-ink) 15%, transparent);
        --mf-soft: var(--fill-quinary, color-mix(in srgb, currentColor 7%, transparent));
        --mf-blue: var(--accent-blue, light-dark(#3267d6,#93baff));
        --mf-action: color-mix(in srgb, var(--mf-blue) 65%, var(--mf-ink));
        --mf-active: var(--accent-blue10, color-mix(in srgb, var(--mf-blue) 12%, transparent));
        --mf-outline: var(--accent-blue30, color-mix(in srgb, var(--mf-blue) 32%, transparent));
        container: atlas / inline-size;
        display: flex; flex-direction: column; gap: 7px; contain: inline-size;
        width: 100%; max-width: 100%; min-width: 0; box-sizing: border-box;
        font: inherit; line-height: 1.5; color: var(--mf-ink);
        padding: 5px 6px 7px; overflow-wrap: anywhere;
      }
      .mf-pane-wrap * { box-sizing: border-box; min-width: 0; }
      .mf-pane-wrap :is(button,select) {
        margin: 0; min-width: 0; max-width: 100%; padding: 3px 6px;
        font: inherit; line-height: 1.4; color: inherit; cursor: pointer;
        box-shadow: none; border-radius: 4px; border: 1px solid transparent;
      }
      .mf-pane-wrap button {
        appearance: none; display: inline-flex; align-items: center; justify-content: center;
        gap: 5px; min-height: 26px; background: transparent; white-space: normal;
        user-select: none; text-align: center;
        transition: background-color .12s ease, color .12s ease, border-color .12s ease;
      }
      .mf-pane-wrap button:disabled { opacity: .45; cursor: default; }
      .mf-pane-wrap button:enabled:hover { background-color: var(--mf-soft); color: var(--mf-ink); }
      .mf-pane-wrap button:enabled:active { background-color: color-mix(in srgb,currentColor 14%,transparent); }
      .mf-pane-wrap :is(button,select):focus-visible { outline: 2px solid var(--mf-blue); outline-offset: -2px; }
      .mf-pane-wrap .mf-header-top, .mf-pane-wrap .mf-maps-header {
        display: flex; gap: 6px; flex-wrap: wrap; align-items: center; min-height: 20px;
      }
      .mf-pane-wrap .mf-header-top > :last-child:not(:first-child),
      .mf-pane-wrap .mf-btn-refresh { margin-inline-start: auto; }
      .mf-pane-wrap :is(.mf-caption,.mf-status-readonly,.mf-map-card-meta) {
        font-size: 12px; color: var(--mf-muted);
      }
      .mf-pane-wrap .mf-header-top > :first-child, .mf-pane-wrap .mf-maps-title {
        color: var(--mf-ink); font-size: 13px; font-weight: 600;
      }
      .mf-pane-wrap [data-section="paper"] > .mf-caption:first-child {
        display: inline-flex; align-items: center; gap: 6px; color: var(--mf-muted); font-size: 12px; font-weight: 500;
      }
      .mf-pane-wrap [data-section="paper"] > .mf-caption:first-child::before {
        content: ''; inline-size: 3px; block-size: 12px; border-radius: 2px; background: var(--mf-blue);
      }
      .mf-pane-wrap .mf-status-readonly {
        background: var(--mf-soft); border-radius: 4px; padding-inline: 5px;
      }
      .mf-pane-wrap .mf-target-title {
        font-size: 1.04em; font-weight: 500; line-height: 1.5; user-select: text; margin-top: -4px; overflow: hidden;
        display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical;
      }
      .mf-pane-wrap .mf-reading, .mf-pane-wrap .mindflow-pane-actions {
        display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 2px 6px;
      }
      .mf-pane-wrap .mf-reading {
        border-radius: 6px; background: var(--material-background, light-dark(#ffffff90,#ffffff08));
        border: 1px solid var(--mf-line); padding: 2px; gap: 4px; position: relative;
      }
      .mf-pane-wrap .mf-reading::after {
        content: ''; position: absolute; inset-block: 7px; inset-inline-start: 50%;
        width: 1px; background: var(--mf-line); pointer-events: none;
      }
      .mf-pane-wrap .mf-reading button { padding: 3px; }
      .mf-pane-wrap .mf-tool-btn-pdf, .mf-pane-wrap .mf-btn-refresh {
        min-height: 22px; font-size: 12px; padding: 2px 4px; color: var(--mf-muted);
      }
      .mf-pane-wrap .mf-tool-btn-pdf { color: var(--mf-action); }
      .mf-pane-wrap .mf-action-status:empty { display: none; }
      .mf-pane-wrap .mf-action-status { color: light-dark(#a03629,#ffb6ab); }
      .mf-pane-wrap :is(.mf-maps-section,[data-section="create"]) {
        border-top: 1px solid var(--mf-line); padding-top: 10px; margin-top: 5px;
      }
      .mf-pane-wrap .mf-map-count {
        padding: 1px 6px; font: 600 11px/1.35 system-ui,sans-serif; border-radius: 999px;
        background: var(--mf-active); color: var(--mf-action); font-variant-numeric: tabular-nums;
      }
      .mf-pane-wrap .mf-maps-list {
        margin-top: 6px; max-height: 252px; overflow: auto; scrollbar-width: thin;
        border: 1px solid var(--mf-line); border-radius: 6px;
        background: var(--material-background, light-dark(#ffffff90,#ffffff08));
      }
      .mf-pane-wrap .mf-map-card { padding: 8px 9px 5px; cursor: pointer; }
      .mf-pane-wrap .mf-map-card + .mf-map-card { border-top: 1px solid var(--mf-line); }
      .mf-pane-wrap .mf-map-card:is(:hover,:focus-within) { background: color-mix(in srgb,var(--mf-blue) 5%,transparent); }
      .mf-pane-wrap .mf-map-card-top {
        display: grid; grid-template-columns: 14px minmax(0,1fr) auto; align-items: start; gap: 6px;
      }
      .mf-pane-wrap .mf-map-card-top::before { margin-top: 3px; }
      .mf-pane-wrap .mf-map-name {
        display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
        font-weight: 500; overflow: hidden; line-height: 1.5;
      }
      .mf-pane-wrap .mf-map-card-meta {
        font-variant-numeric: tabular-nums; font-size: 11.5px; white-space: nowrap; padding-top: 1px;
      }
      .mf-pane-wrap .mf-map-card-actions { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 4px; margin-inline-start: 15px; }
      .mf-pane-wrap .mf-card-btn { color: var(--mf-muted); font-size: 12px; min-height: 24px; padding: 2px 4px; }
      .mf-pane-wrap .mf-card-btn-primary { margin-inline-end: auto; color: var(--mf-action); font-weight: 500; }
      .mf-pane-wrap .mf-create-section {
        display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 6px; align-items: stretch;
      }
      .mf-pane-wrap .mf-template-select {
        width: 100%; min-height: 32px; padding-inline: 6px; text-overflow: ellipsis;
        border-color: var(--mf-line); background-color: var(--material-background, light-dark(#fff,#242424));
      }
      .mf-pane-wrap .mf-template-select:hover { border-color: var(--mf-outline); }
      .mf-pane-wrap .mf-btn-primary {
        background: var(--mf-active); color: var(--mf-action); border-color: var(--mf-outline);
        min-height: 32px; padding-inline: 9px; font-weight: 600;
      }
      .mf-pane-wrap .mf-btn-primary:enabled:hover {
        background: color-mix(in srgb,var(--mf-blue) 19%,transparent); color: var(--mf-action); border-color: var(--mf-blue);
      }
      .mf-pane-wrap .mindflow-pane-actions {
        grid-template-columns: repeat(3,minmax(0,1fr)); align-items: stretch;
        margin-block: 3px 1px; padding: 2px; gap: 5px;
        border: 1px solid var(--mf-line); border-radius: 6px;
        background: var(--material-background, light-dark(#ffffffa6,#ffffff08));
      }
      /* Native Zotero buttons have a fixed block size. Keep the focus and hover
         backgrounds around both the glyph and the label, including at high zoom. */
      .mf-pane-wrap .mindflow-pane-actions button {
        position: relative; flex-direction: row; gap: 4px;
        block-size: auto !important; min-block-size: 28px !important; max-block-size: none !important;
        padding: 4px 2px; border-radius: 4px; color: var(--mf-ink);
        font-size: 12px; line-height: 1.4; text-wrap: balance;
      }
      .mf-pane-wrap .mindflow-pane-actions button + button::after {
        content: ''; position: absolute; inset-inline-start: -4px; inset-block: 5px;
        inline-size: 1px; background: var(--mf-line); pointer-events: none;
      }
      .mf-pane-wrap .mindflow-pane-actions button:is(:hover,:focus-visible):enabled {
        color: var(--mf-action); background: var(--mf-active);
      }
      .mf-pane-wrap .mindflow-pane-actions button:enabled:active {
        background: color-mix(in srgb,var(--mf-blue) 20%,transparent);
      }
      .mf-pane-wrap button:is([data-mindflow-action],.mf-btn-primary,.mf-btn-refresh)::before,
      .mf-pane-wrap .mf-map-card-top::before {
        content: ''; flex: none; width: 14px; height: 14px; background-color: currentColor;
        mask: var(--glyph) center / contain no-repeat;
      }
      .mf-pane-wrap .mf-map-card-top::before, .mf-pane-wrap .mf-reading button[data-mindflow-action]::before { background-color: var(--mf-blue); }
      .mf-pane-wrap .mindflow-pane-actions button[data-mindflow-action]::before { width: 14px; height: 14px; background-color: var(--mf-muted); }
      .mf-pane-wrap .mindflow-pane-actions button[data-mindflow-action="workbench"]::before { background-color: var(--mf-action); }
      .mf-pane-wrap .mindflow-pane-actions button[data-mindflow-action]:is(:hover,:focus-visible)::before {
        background-color: var(--mf-action);
      }
      .mf-pane-wrap .mf-reading button[data-mindflow-action="workspace"]::before {
        background-color: light-dark(#17796f,#65cdbf);
      }
      .mf-pane-wrap .mf-reading button:enabled:hover { background-color: var(--mf-active); color: var(--mf-action); }
      @container atlas (max-width: 286px) {
        .mf-pane-wrap .mindflow-pane-actions button {
          flex-direction: column; gap: 3px; padding: 4px 1px; min-block-size: 44px !important;
        }
        .mf-pane-wrap .mindflow-pane-actions button + button::after { inset-block: 7px; }
      }
      @container atlas (max-width: 242px) {
        .mf-pane-wrap .mf-create-section { grid-template-columns: minmax(0,1fr); }
        .mf-pane-wrap .mf-card-btn { padding-inline: 3px; }
        .mf-pane-wrap .mf-map-card-actions { margin-inline-start: 0; }
        .mf-pane-wrap .mf-map-card { padding-inline: 7px; }
      }
      @container atlas (max-width: 195px) {
        .mf-pane-wrap .mf-reading { grid-template-columns: minmax(0,1fr); }
        .mf-pane-wrap .mf-reading::after { display: none; }
        .mf-pane-wrap .mindflow-pane-actions { gap: 2px; padding-inline: 1px; }
        .mf-pane-wrap .mindflow-pane-actions button + button::after { display: none; }
        .mf-pane-wrap .mf-map-card-top { grid-template-columns: 14px minmax(0,1fr); }
        .mf-pane-wrap .mf-map-card-meta { grid-column: 2; }
      }
      @container atlas (max-width: 217px) {
        .mf-pane-wrap .mindflow-pane-actions:lang(en) { grid-template-columns: minmax(0,1fr); gap: 1px; }
        .mf-pane-wrap .mindflow-pane-actions:lang(en) button {
          flex-direction: row; justify-content: start; gap: 7px; padding-inline: 6px; min-block-size: 28px !important;
        }
        .mf-pane-wrap .mindflow-pane-actions:lang(en) button + button::after { display: none; }
      }
      @container atlas (max-width: 163px) {
        .mf-pane-wrap .mindflow-pane-actions { grid-template-columns: minmax(0,1fr); }
        .mf-pane-wrap .mindflow-pane-actions button {
          flex-direction: row; justify-content: start; gap: 7px; padding-inline: 6px; min-block-size: 28px !important;
        }
      }
      @media (prefers-reduced-motion: reduce) { .mf-pane-wrap button { transition: none; } }
      @media (forced-colors: active) {
        .mf-pane-wrap button { border-color: ButtonText; }
        .mf-pane-wrap button::before, .mf-pane-wrap .mf-map-card-top::before { forced-color-adjust: none; background-color: ButtonText; }
      }
      .mf-pane-wrap .mf-btn-refresh { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M20 11a8 8 0 1 0-2 6M20 4v7h-7'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="ai"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M10 3Q10 11 2 12Q10 13 10 21Q11 13 19 12Q11 11 10 3Z M19 2V8M16 5H22'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="workspace"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M3 4H21V20H3Z M11 4V20 M14 9H18 M14 13H17'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="workbench"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M3 4H10V11H3Z M14 4H21V11H14Z M3 15H10V20H3Z M14 15H21V20H14Z'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="pdf"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M5 2H14L19 7V22H5Z M14 2V8H19 M9 12H15M9 16H13'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="import"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M12 3V15 M7 10L12 15L17 10 M4 15V21H20V15'/></svg>"); }
      .mf-pane-wrap [data-mindflow-action="blank"] { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M5 2H14L19 7V22H5Z M12 10V17M8.5 13.5H15.5'/></svg>"); }
      .mf-pane-wrap .mf-btn-primary, .mf-pane-wrap .mf-map-card-top { --glyph: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.8' stroke-linejoin='round' stroke-linecap='round'><path d='M2 9H8V15H2Z M16 3H22V9H16Z M16 15H22V21H16Z M8 12H12V6H16 M12 12V18H16'/></svg>"); }
    `;
    (doc.head || doc.documentElement)?.appendChild(style);
  } catch (e) {
    getZotero?.()?.logError?.('[AtlasFlow] Failed to inject itemPane styles: ' + e);
  }
}
