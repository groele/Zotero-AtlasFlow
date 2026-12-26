/**
 * Zotero AtlasFlow - Preferences Pane Controller
 *
 * Single Source of Truth for settings rendering, Fluent localization bindings,
 * and preference synchronizations across Zotero 10-12 host runtimes.
 * The schema, field catalogue, store and control builders live in sibling
 * modules; this file owns pane lifecycle and observer wiring only.
 *
 * Zotero 10 loads preference scripts in a pane sandbox. The generated
 * chrome/content/scripts/preferences.js must therefore publish init() on the
 * preferences window (see the assignment at the end of this file), because
 * inline fragment handlers resolve names on that window, not on sandbox
 * globals. The workspace and this pane share one AppSettings JSON preference;
 * legacy native preferences remain mirrored for host-side actions.
 */

import { ROOT, PREFIX, DEFAULTS, LEGACY, NATIVE_DEFAULTS, T } from './preferenceSchema';
import { bindLocalBackups } from './backupControls';
import { bindPreferencesPane } from './preferenceNavigation';
import { FIELDS } from './preferenceFields';
import { prefGet, getPath, readSettings, writeSettings } from './preferenceStore';
import {
  element, status, appendNotice, updateDependencies, renderGroupFields,
} from './preferenceControls';

declare const Zotero: any;

const paneSessions = new WeakMap<Document, AbortController>();

function refreshControls(doc: Document): void {
  const settings = readSettings();
  for (const fields of Object.values(FIELDS)) {
    for (const field of fields) {
      if (!field.path) continue;
      const input = doc.getElementById('mindflow-pref-' + field.path.replace(/\./g, '-')) as HTMLInputElement | HTMLSelectElement | null;
      if (!input) continue;
      const value = field.native ? prefGet(PREFIX + field.path, NATIVE_DEFAULTS[field.path]) : getPath(settings, field.path);
      if (field.type === 'check') (input as HTMLInputElement).checked = Boolean(value);
      else if (input !== doc.activeElement) input.value = String(value ?? '');
    }
  }
  updateDependencies(doc);
}

export function init(win: Window): void {
  const doc = win.document;
  paneSessions.get(doc)?.abort();
  const session = new AbortController();
  const { signal } = session;
  paneSessions.set(doc, session);
  // Zotero can tear down its pane sandbox before window unload callbacks run.
  // Dispose observers and the tab/search handlers together while the pane is live.
  win.addEventListener('pagehide', () => session.abort(), { once: true, signal });
  signal.addEventListener('abort', () => paneSessions.delete(doc), { once: true });
  try {
    const settings = readSettings();

    for (const [group, fields] of Object.entries(FIELDS)) {
      const container = doc.getElementById('mindflow-pref-' + group);
      if (!container) continue;
      container.replaceChildren();
      renderGroupFields(doc, container, fields, settings);

      if (group === 'placement') appendNotice(doc, container, '', 'mindflow-pref-notice-placement');
      if (group === 'archive') appendNotice(doc, container, '', 'mindflow-pref-notice-archive');
      if (group === 'ai') {
        appendNotice(doc, container, '', 'mindflow-pref-notice-ai');
        const button = element(doc, 'button', 'mindflow-btn-open-llm', T('打开 llm-for-zotero 设置', 'Open llm-for-zotero Preferences'));
        button.type = 'button';
        button.setAttribute('data-l10n-id', 'mindflow-pref-btn-open-llm');
        button.addEventListener('click', () => {
          const pane = 'zotero-llm@github.com.yilewang';
          try {
            if (typeof Zotero.openPreferences === 'function') {
              Zotero.openPreferences(pane);
              return;
            }
            const currentWin = win || Zotero.getMainWindow?.();
            if (currentWin && typeof (currentWin as any).openDialog === 'function') {
              (currentWin as any).openDialog(
                'chrome://zotero/content/preferences/preferences.xhtml',
                'preferences',
                'chrome,titlebar,toolbar,centerscreen,resizable=yes',
                { pane }
              );
              return;
            }
            status(doc, T('无法打开 Zotero 设置窗口。', 'Could not open Zotero Preferences dialog.'), true);
          } catch (error: any) {
            status(doc, String(error?.message || error), true);
          }
        }, { signal });
        container.appendChild(button);
      }
      if (group === 'snapshots') {
        appendNotice(doc, container, T(
          '提示：额外保存文件夹不代替文献条目下的 .mindflow 附件。历史快照与完整版本回溯可在导图工作台顶栏的「历史」面板中直接浏览与一键恢复。',
          'Tip: The extra backup folder does not replace attachments. History snapshots and rollbacks can be viewed and restored in the workspace "History" panel.'
        ), 'mindflow-pref-notice-backup');
      }
      if (group === 'webdav') {
        appendNotice(doc, container, T(
          '提示：WebDAV 作为独立于 Zotero 原生同步的工作区级二次容灾备份。连接测试、手动上传和版本恢复请在工作台操作。',
          'Tip: WebDAV serves as an independent secondary disaster recovery backup. Connection tests and manual uploads can be performed in the workspace.'
        ), 'mindflow-pref-notice-webdav');
      }
    }

    bindPreferencesPane(win, signal);
    bindLocalBackups(win, signal);
    updateDependencies(doc);

    const resetButton = doc.getElementById('mindflow-btn-reset-defaults');
    if (resetButton) {
      resetButton.addEventListener('click', () => {
        if (!win.confirm(T('恢复 AtlasFlow 默认偏好设置？已保存的思维导图、文献附件和历史快照不会被删除。', 'Restore AtlasFlow default preferences? Saved mind maps, literature items, and snapshots will not be deleted.'))) return;
        try {
          const fresh = JSON.parse(JSON.stringify(DEFAULTS));
          writeSettings(fresh, 'workbenchDockPosition');
          for (const [path, pref] of Object.entries(LEGACY)) {
            Zotero.Prefs.set(PREFIX + pref, getPath(fresh, path), true);
          }
          Zotero.Prefs.set(PREFIX + 'theme', fresh.defaultThemeId, true);
          for (const [key, value] of Object.entries(NATIVE_DEFAULTS)) {
            Zotero.Prefs.set(PREFIX + key, value, true);
          }
          Zotero.MindFlow?.Modules?.storage?.backups?.configure(true, 24, 11);
          init(win);
          status(doc, '', false, 'reset');
        } catch (error: any) {
          status(doc, T('重置失败：', 'Reset failed: ') + error, true);
        }
      }, { signal });
    }

    if (Zotero.Prefs?.registerObserver && Zotero.Prefs?.unregisterObserver) {
      for (const key of [ROOT, ...Object.keys(NATIVE_DEFAULTS).map(key => PREFIX + key)]) {
        const id = Zotero.Prefs.registerObserver(key, () => {
          if (!signal.aborted) refreshControls(doc);
        }, true);
        signal.addEventListener('abort', () => Zotero.Prefs.unregisterObserver(id), { once: true });
      }
    }

    status(doc, '', false, 'loaded');
  } catch (error: any) {
    session.abort();
    Zotero.logError?.('[AtlasFlow] Preference pane error: ' + error);
    status(win.document, T('设置面板加载失败：', 'Failed to load preferences pane: ') + error, true);
  }
}

// Zotero 10 loads preference scripts in a pane sandbox. Inline fragment
// handlers (onload="MindFlow_Preferences.init(window)") resolve names on the
// preferences window, NOT on sandbox globals. Never fall back to globalThis:
// that would silently leave the pane uninitialised when window is unavailable.
(window as any).MindFlow_Preferences = { init };
