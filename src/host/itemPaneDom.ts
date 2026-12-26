/**
 * Zotero AtlasFlow - shared XHTML element factory for ItemPane views.
 */
const XHTML_NS = 'http://www.w3.org/1999/xhtml';

export function makeElementFactory(document: any) {
  return (tag: string, className = '', text: string | null = null) => {
    const el = document.createElementNS
      ? document.createElementNS(XHTML_NS, tag)
      : document.createElement(tag);
    if (className) el.className = className;
    if (text !== null && text !== undefined) el.textContent = text;
    return el;
  };
}

export function createTemplateSection(opts: {
  createEl: ReturnType<typeof makeElementFactory>;
  isEditable: boolean;
  T: (zh: string, en: string) => string;
}) {
  const { createEl, isEditable, T } = opts;
  const createSection = createEl('div', 'mf-create-section');
  const templateLabel = createEl('span', 'mf-template-label', T('导图模板', 'Template'));
  templateLabel.setAttribute('data-l10n-id', 'mindflow-item-pane-template-label');
  const templateSelect = createEl('select', 'mf-template-select');
  templateSelect.setAttribute('aria-label', T('导图模板', 'Map template'));
  templateSelect.setAttribute('data-l10n-id', 'mindflow-item-pane-template-select');
  const templates = [
    { id: 'imrad', name: T('论文结构 (IMRaD)', 'Research paper (IMRaD)') },
    { id: 'review', name: T('文献对比与综述', 'Literature review') },
    { id: 'critical', name: T('批判性精读', 'Critical reading') },
    { id: 'outline', name: T('极简大纲', 'Minimal outline') },
    { id: 'blank', name: T('空白思维导图', 'Blank map') },
  ];
  for (const t of templates) {
    const opt = createEl('option', '', t.name);
    (opt as HTMLOptionElement).value = t.id;
    opt.setAttribute('data-l10n-id', 'mindflow-item-pane-option-' + t.id);
    templateSelect.appendChild(opt);
  }
  templateSelect.disabled = !isEditable;
  createSection.appendChild(templateSelect);
  return { createSection, templateSelect, templateLabel };
}
