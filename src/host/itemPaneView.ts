/**
 * Zotero AtlasFlow - ItemPane DOM View & Interactive Actions
 */
import { makeElementFactory, createTemplateSection } from './itemPaneDom.js';
import { hasTargetPDF, isPdfAttachmentItem, isTargetEditable, syncPaneActionStates } from './itemPaneHelpers.js';
export { renderItemPaneFallback } from './itemPaneFallback.js';
export async function renderItemPaneContent(opts: {
  openPDFForItem?: (item: any, win: any) => Promise<boolean>;
  document: any;
  body: any;
  target: any;
  item: any;
  state: any;
  host: any;
  win: any;
  Zotero: any;
  T: (zh: string, en: string) => string;
  setSectionSummary?: (summary: string) => void;
  lastPaneTargetRef: { current: any };
  lastPaneItemRef: { current: any };
  lastPaneActions: any[];
}): Promise<void> {
  const { document, body, target, item, state, host, win, Zotero, T, setSectionSummary, lastPaneTargetRef, lastPaneItemRef, lastPaneActions } = opts;
  const createEl = makeElementFactory(document);
  const maps = host.getMindflowAttachments(target);
  const totalMaps = maps.length;
  const isEditable = isTargetEditable(target);
  const hasPDF = hasTargetPDF(target, item, () => Zotero);
  const signature = JSON.stringify([
    target.id, target.getField?.('title') || '', item?.id || null, isEditable, hasPDF, host.paneText('zh', 'en'),
    maps.map((att: any) => [att.id, att.dateModified || '', att.getField?.('title') || att.attachmentFilename || '']),
    (target.getAttachments?.() || []).length,
  ]);
  if (state && state.paneSignature === signature && body.children?.length > 0 && body.children[0]?.className === 'mf-pane-wrap') {
    if (Array.isArray(state.paneActions) && state.paneActions !== lastPaneActions) {
      lastPaneActions.length = 0;
      lastPaneActions.push(...state.paneActions);
    }
    syncPaneActionStates(lastPaneActions, target, item, () => Zotero);
    return;
  }
  const template = state?.templateTarget === target.id ? state.templateSelect?.value : null;
  lastPaneActions.length = 0;
  state?.renderAbort?.abort?.();
  const Controller = win?.AbortController || Zotero.getMainWindow?.()?.AbortController || globalThis.AbortController;
  const renderCtrl = Controller ? new Controller() : null;
  if (state) state.renderAbort = renderCtrl;
  const onClick = (el: any, fn: (event: any) => unknown) => el.addEventListener('click', async (event: any) => {
    if (el.disabled) return;
    actionStatus.removeAttribute('data-l10n-id');
    actionStatus.textContent = '';
    try { await fn(event); }
    catch (error) {
      Zotero.logError?.('[AtlasFlow] Sidebar action failed: ' + error);
      actionStatus.textContent = T('操作失败，请重试。', 'The action failed. Please try again.');
    }
  }, renderCtrl?.signal ? { signal: renderCtrl.signal } : undefined);
  body.replaceChildren();
  if (state) { state.paneSignature = null; state.paneActions = []; }
  setSectionSummary?.(totalMaps ? String(totalMaps) : '');
  const wrapper = createEl('div', 'mf-pane-wrap');
  if (totalMaps > 0) wrapper.setAttribute('data-has-maps', 'true');
  const actionStatus = createEl('div', 'mf-action-status');
  actionStatus.setAttribute?.('role', 'status');
  wrapper.appendChild(actionStatus);
  const label = (key: string, zh: string, en: string) => {
    const node = createEl('span', 'mf-caption', T(zh, en));
    node.setAttribute('data-l10n-id', 'mindflow-item-pane-' + key);
    return node;
  };
  const header = createEl('div', 'mf-header-top');
  header.setAttribute('data-section', 'paper');
  header.appendChild(label('current-item', '当前文献', 'Current item'));
  if (!isEditable) {
    const badge = label('readonly-badge', '只读文献', 'Read-only');
    badge.className = 'mf-status-readonly';
    header.appendChild(badge);
  }
  wrapper.appendChild(header);
  const paperTitle = target.getField?.('title') || T('未命名文献', 'Untitled item');
  const title = createEl('div', 'mf-target-title', paperTitle);
  title.title = paperTitle;
  wrapper.appendChild(title);
  const reading = createEl('div', 'mf-reading');
  wrapper.appendChild(reading);
  const { createSection, templateSelect, templateLabel } = createTemplateSection({ createEl, isEditable, T });
  if (template) templateSelect.value = template;
  if (state) { state.templateTarget = target.id; state.templateSelect = templateSelect; }
  const createHeader = createEl('div', 'mf-header-top');
  createHeader.setAttribute('data-section', 'create');
  createHeader.appendChild(templateLabel);
  if (!totalMaps) createHeader.appendChild(label('no-map', '暂无关联导图', 'No linked maps'));
  const primaryBtn = createEl('button', 'mf-btn-primary', totalMaps ? T('新增导图', 'Add map') : T('创建导图', 'Create map'));
  primaryBtn.type = 'button';
  primaryBtn.setAttribute('data-l10n-id', totalMaps ? 'mindflow-item-pane-add-from-template' : 'mindflow-item-pane-generate-map');
  primaryBtn.disabled = !isEditable;
  if (!isEditable) primaryBtn.setAttribute('aria-disabled', 'true');
  createSection.appendChild(primaryBtn);
  lastPaneActions.push({ id: 'create', button: primaryBtn }, { id: 'template', button: templateSelect });
  onClick(primaryBtn, async (e: any = {}) => {
    const button = primaryBtn;
    e.preventDefault?.(); e.stopPropagation?.();
    const currentTarget = lastPaneTargetRef.current;
    if (button.disabled || !currentTarget || !isTargetEditable(currentTarget)) return;
    button.disabled = true;
    try {
      const currentMaps = host.getMindflowAttachments(currentTarget);
      await host.openMindFlow({
        mode: 'create_from_selection',
        items: [currentTarget],
        template: (templateSelect as any).value || 'imrad',
        forceNew: currentMaps.length > 0,
      }, win);
      state?.refresh?.();
    } catch (err) {
      actionStatus.textContent = T('操作失败，请重试。', 'The action failed. Please try again.');
      Zotero.logError?.('[AtlasFlow] Create map failed: ' + err);
    } finally {
      const latestEditable = isTargetEditable(lastPaneTargetRef.current);
      button.disabled = !latestEditable;
      if (latestEditable) button.removeAttribute?.('aria-disabled');
      else button.setAttribute?.('aria-disabled', 'true');
    }
  });
  const toolsGrid = createEl('div', 'mindflow-pane-actions');
  toolsGrid.setAttribute('lang', T('zh-CN', 'en-US'));
  const toolWorkbench = createEl('button', 'mf-tool-btn', T('工作台', 'Workspace'));
  toolWorkbench.type = 'button';
  toolWorkbench.setAttribute('data-l10n-id', 'mindflow-item-pane-action-workbench');
  toolWorkbench.setAttribute('data-mindflow-action', 'workbench');
  toolWorkbench.setAttribute('data-l10n-attrs', 'aria-description');
  toolWorkbench.setAttribute('aria-description', T('进入 AtlasFlow 总工作台，查看和管理已有导图', 'Open the AtlasFlow workspace to browse and manage maps'));
  onClick(toolWorkbench, async (e: any = {}) => {
    e.preventDefault?.(); e.stopPropagation?.();
    try {
      if (toolWorkbench.disabled) return;
      toolWorkbench.disabled = true;
      await host.openMindFlow({ mode: 'open', targetMode: 'tab' }, win);
    } catch (error) {
      Zotero.logError?.('[AtlasFlow] Open workbench failed: ' + error);
      actionStatus.textContent = host.paneText('操作失败，请重试。', 'The action failed. Please try again.');
    } finally { toolWorkbench.disabled = false; }
  });
  toolsGrid.appendChild(toolWorkbench);
  const toolSubwin = createEl('button', 'mf-tool-btn', T('伴读窗口', 'Companion'));
  toolSubwin.setAttribute('data-l10n-id', 'mindflow-item-pane-action-companion');
  toolSubwin.type = 'button';
  toolSubwin.setAttribute?.('data-mindflow-action', 'workspace');
  toolSubwin.title = T('打开轻量独立窗口，适合与 PDF 左右分屏伴读对照', 'Open a compact window to read side by side with the PDF');
  onClick(toolSubwin, async (e: any = {}) => {
    e.preventDefault?.(); e.stopPropagation?.();
    const currentTarget = lastPaneTargetRef.current;
    const currentMaps = currentTarget ? host.getMindflowAttachments(currentTarget) : [];
    if (currentMaps[0]) await host.openMindflowAttachment(currentMaps[0], win, 'window');
    else await host.openMindFlow({ mode: 'open', targetMode: 'window' }, win);
  });
  const toolAi = createEl('button', 'mf-tool-btn', T('AI 论文精读', 'AI Reading'));
  toolAi.setAttribute('data-l10n-id', 'mindflow-item-pane-action-ai');
  toolAi.type = 'button';
  toolAi.disabled = false;
  toolAi.setAttribute?.('data-mindflow-action', 'ai');
  toolAi.title = T('为本文献启动 AI 智能精读与思维导图生成', 'Start AI reading and map generation for this item');
  onClick(toolAi, async (e: any = {}) => {
    e.preventDefault?.(); e.stopPropagation?.();
    const currentTarget = lastPaneTargetRef.current;
    if (toolAi.disabled || !currentTarget) return;
    toolAi.disabled = true;
    try {
      await host.openMindFlow({ mode: 'ai_analyze', items: [currentTarget] }, win);
    } catch (err) {
      Zotero.logError?.('[AtlasFlow] AI analyze action failed: ' + err);
      actionStatus.textContent = host.paneText('操作失败，请重试。', 'The action failed. Please try again.');
    } finally {
      toolAi.disabled = !lastPaneTargetRef.current;
    }
  });
  reading.appendChild(toolAi);
  reading.appendChild(toolSubwin);
  lastPaneActions.push({ id: 'ai', button: toolAi, hasPDF: true });
  if (!hasPDF) header.appendChild(label('pdf-missing', '无 PDF', 'No PDF'));
  if (hasPDF) {
    const toolPdf = createEl('button', 'mf-tool-btn mf-tool-btn-pdf', T('打开 PDF', 'Open PDF'));
    toolPdf.setAttribute('data-l10n-id', 'mindflow-item-pane-action-pdf');
    toolPdf.type = 'button';
    toolPdf.disabled = false;
    toolPdf.setAttribute?.('data-mindflow-action', 'pdf');
    toolPdf.title = T('在 Zotero 内置阅读器中打开本文献的 PDF 全文', 'Open this item\'s PDF in the Zotero reader');
    onClick(toolPdf, async (e: any = {}) => {
      e.preventDefault?.(); e.stopPropagation?.();
      const currentTarget = lastPaneTargetRef.current;
      if (toolPdf.disabled || !currentTarget) return;
      const currentItem = lastPaneItemRef.current;
      const pdfTarget = currentItem && Number(currentItem.parentItemID) === Number(currentTarget.id) && isPdfAttachmentItem(currentItem)
        ? currentItem
        : currentTarget;
      toolPdf.disabled = true;
      try {
        if (!await (opts.openPDFForItem ?? host.openPDFForItem.bind(host))(pdfTarget, win)) throw new Error('PDF could not be opened');
        actionStatus.textContent = '';
        actionStatus.removeAttribute('data-l10n-id');
      } catch (error) {
        Zotero.logError?.('[AtlasFlow] Sidebar PDF open failed: ' + error);
        actionStatus.textContent = T('无法打开 PDF，请检查附件是否已下载。', 'Unable to open the PDF. Check that the attachment has been downloaded.');
        actionStatus.setAttribute('data-l10n-id', 'mindflow-item-pane-pdf-open-failed');
      } finally {
        const latestTarget = lastPaneTargetRef.current;
        toolPdf.disabled = !latestTarget || !hasTargetPDF(latestTarget, lastPaneItemRef.current, () => Zotero);
      }
    });
    header.appendChild(toolPdf);
    lastPaneActions.push({ id: 'pdf', button: toolPdf, hasPDF: true });
  }
  const toolImport = createEl('button', 'mf-tool-btn', T('导入导图', 'Import'));
  toolImport.setAttribute('data-l10n-id', 'mindflow-item-pane-action-import');
  toolImport.disabled = false;
  toolImport.type = 'button';
  toolImport.setAttribute?.('data-mindflow-action', 'import');
  toolImport.setAttribute('data-l10n-attrs', 'aria-description');
  toolImport.setAttribute('aria-description', T('导入 AtlasFlow、JSON、Markdown 或 OPML 导图文件', 'Import an AtlasFlow, JSON, Markdown, or OPML map file'));
  onClick(toolImport, async (e: any = {}) => {
    e.preventDefault?.(); e.stopPropagation?.();
    await host.openMindFlow({ mode: 'import_file' }, win);
  });
  toolsGrid.appendChild(toolImport);
  const toolBlank = createEl('button', 'mf-tool-btn', T('空白导图', 'Blank map'));
  toolBlank.setAttribute('data-l10n-id', 'mindflow-item-pane-action-blank');
  toolBlank.disabled = false;
  toolBlank.type = 'button';
  toolBlank.setAttribute?.('data-mindflow-action', 'blank');
  toolBlank.setAttribute('data-l10n-attrs', 'aria-description');
  toolBlank.setAttribute('aria-description', T('新建不绑定本文献的独立空白思维导图', 'Create a blank map that is not linked to this item'));
  onClick(toolBlank, async (e: any = {}) => {
    e.preventDefault?.(); e.stopPropagation?.();
    await host.openMindFlow({ mode: 'create_blank', forceNew: true }, win);
  });
  toolsGrid.appendChild(toolBlank);
  if (totalMaps > 0) {
    const mapsSection = createEl('div', 'mf-maps-section');
    const mapsHeader = createEl('div', 'mf-maps-header');
    const heading = label('linked-maps-title', '已关联导图', 'Linked maps');
    heading.className = 'mf-maps-title';
    mapsHeader.appendChild(heading);
    mapsHeader.appendChild(createEl('span', 'mf-map-count', String(totalMaps)));
    const refreshBtn = createEl('button', 'mf-btn-refresh');
    refreshBtn.type = 'button';
    refreshBtn.title = T('刷新列表', 'Refresh list');
    refreshBtn.setAttribute('aria-label', refreshBtn.title);
    onClick(refreshBtn, (e: any) => {
      e.preventDefault(); e.stopPropagation();
      state?.refresh?.();
    });
    mapsHeader.appendChild(refreshBtn);
    mapsSection.appendChild(mapsHeader);
    const mapsList = createEl('div', 'mf-maps-list');
    const now = new Date();
    for (const att of maps) {
      const rawTitle = att.getField?.('title') || att.attachmentFilename || T('思维导图', 'Mind map');
      const cleanTitle = String(rawTitle).replace(/\s*\((?:MindFlow|AtlasFlow)\s*导图源文件\)$/i, '').replace(/\.mindflow$/i, '').trim() || String(rawTitle);
      const card = createEl('div', 'mf-map-card');
      card.setAttribute('role', 'group');
      card.setAttribute('aria-label', cleanTitle);
      card.title = T(`打开导图：${cleanTitle}`, `Open map: ${cleanTitle}`);
      onClick(card, (e: any) => {
        if (e?.target?.closest?.('button')) return;
        e?.preventDefault?.(); e?.stopPropagation?.();
        host.openMindflowAttachment(att, win);
      });
      const cardTop = createEl('div', 'mf-map-card-top');
      const cardName = createEl('span', 'mf-map-name', cleanTitle);
      cardName.title = cleanTitle;
      cardTop.appendChild(cardName);
      card.appendChild(cardTop);
      if (att.dateModified) {
        const raw = String(att.dateModified);
        const date = new Date(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw) ? raw.replace(' ', 'T') + 'Z' : raw);
        if (Number.isFinite(date.getTime())) {
          const pad = (n: number) => String(n).padStart(2, '0');
          const day = pad(date.getMonth() + 1) + '/' + pad(date.getDate());
          const time = pad(date.getHours()) + ':' + pad(date.getMinutes());
          const full = date.getFullYear() + '/' + day + ' ' + time;
          const sameYear = date.getFullYear() === now.getFullYear();
          const shortDate = date.toDateString() === now.toDateString() ? time : sameYear ? day : full.slice(0, 10);
          const meta = createEl('time', 'mf-map-card-meta', shortDate);
          meta.dateTime = date.toISOString();
          meta.title = T('修改于 ' + full, 'Modified ' + full);
          meta.setAttribute('aria-label', meta.title);
          cardTop.appendChild(meta);
        }
      }
      const cardActions = createEl('div', 'mf-map-card-actions');
      const openBtn = createEl('button', 'mf-card-btn mf-card-btn-primary', T('打开', 'Open'));
      openBtn.setAttribute('data-l10n-id', 'mindflow-item-pane-card-open');
      openBtn.type = 'button';
      onClick(openBtn, async (e: any) => {
        e.preventDefault(); e.stopPropagation();
        if (openBtn.disabled) return;
        openBtn.disabled = true;
        try { await host.openMindflowAttachment(att, win); }
        finally { openBtn.disabled = false; }
      });
      openBtn.title = card.title;
      cardActions.appendChild(openBtn);
      const exportBtn = createEl('button', 'mf-card-btn', T('导出大纲', 'Export'));
      exportBtn.setAttribute('data-l10n-id', 'mindflow-item-pane-card-export');
      exportBtn.type = 'button';
      if (!isEditable) {
        exportBtn.disabled = true;
        exportBtn.setAttribute('aria-disabled', 'true');
        exportBtn.title = T('当前文献处于只读库或回收站中，无法导出大纲笔记', 'Parent item is read-only or in Trash, cannot export outline note');
      }
      if (!isEditable) exportBtn.setAttribute('aria-label', exportBtn.title);
      else exportBtn.title = T('将大纲保存为文献子笔记', 'Save the outline as a child note');
      onClick(exportBtn, async (e: any) => {
        e.preventDefault(); e.stopPropagation();
        const currentEditable = isTargetEditable(lastPaneTargetRef.current);
        if (exportBtn.disabled || !currentEditable) return;
        exportBtn.disabled = true;
        try {
          await host.exportAttachmentToNote(att, win);
        } finally {
          const latestEditable = isTargetEditable(lastPaneTargetRef.current);
          exportBtn.disabled = !latestEditable;
          if (latestEditable) exportBtn.removeAttribute?.('aria-disabled');
          else exportBtn.setAttribute?.('aria-disabled', 'true');
        }
      });
      cardActions.appendChild(exportBtn);
      lastPaneActions.push({ id: 'export', button: exportBtn });
      const locateBtn = createEl('button', 'mf-card-btn', T('定位附件', 'Locate'));
      locateBtn.setAttribute('data-l10n-id', 'mindflow-item-pane-card-locate');
      locateBtn.type = 'button';
      locateBtn.title = T('在文献库中选中此附件', 'Select this attachment in the library');
      onClick(locateBtn, (e: any) => {
        e.preventDefault(); e.stopPropagation();
        const targetWin = win?.ZoteroPane ? win : Zotero.getMainWindow?.();
        targetWin?.ZoteroPane?.selectItem?.(att.id);
      });
      cardActions.appendChild(locateBtn);
      card.appendChild(cardActions);
      mapsList.appendChild(card);
    }
    mapsSection.appendChild(mapsList);
    wrapper.appendChild(mapsSection);
  }
  if (isEditable) {
    wrapper.appendChild(createHeader);
    wrapper.appendChild(createSection);
  } else {
    wrapper.appendChild(label('readonly-hint', '只读文献无法新增导图或导出大纲。', 'Cannot add maps or export outlines to a read-only item.'));
  }
  wrapper.appendChild(toolsGrid);
  body.appendChild(wrapper);
  if (state) {
    state.paneSignature = signature;
    state.paneActions = lastPaneActions;
  }
}
