import { ArrowRight, ClipboardPenLine } from 'lucide-react';
import type { AIResearchModalContext } from './useAIResearchModal';
import { scopes, text as t } from './aiResearchModalUtils';

export function AIResearchSourcesFieldset({ctx}:{ctx:AIResearchModalContext}) {
  const {preview, scope, sources, sourceRows, setSources, abstractEditor, setAbstractEditor,
    abstractDraft, updateDraft, draftDirty, excerptSelection,
    captureExcerptSelection, reload, readingMode, hasAvailableContent, hasSelectedContent} = ctx;
  if(!preview||!scope) return null;
  const hasPdf=!!scope.pdfAttachmentCount;
  const abstractMode=readingMode==='abstract';
  const origin=({manual:'manual',pdf:'from-pdf',zotero:'from-item','pdf-selected':'from-selection',none:''})[scope.abstractSource||'none'];
  const recover=!scope.hasAbstract && !scope.pdfCharacters;
  const showEditor=abstractEditor||draftDirty;
  const emptyHelp=!hasPdf ? 'no-pdf' : scope.pdfState.includes('尚未下载') ? 'not-downloaded' :
    scope.sectionStatus?.missing?.length&&!abstractMode ? 'no-match' : 'local-help';
  return <>
    <section>
      <h3>{t('scope')}</h3>
      <div className="ar-modes" role="group" aria-label={t('scope')}>
        {scopes.map(id=><button type="button" key={id} data-scope={id} aria-pressed={readingMode===id}
          onClick={()=>{if(id!==readingMode)reload(id);}}>{t(id)}</button>)}
      </div>
      {readingMode==='key-sections' && <p>{t('section-hint')}</p>}
    </section>
    {recover&&<div className="ar-hint">
      <strong>{t(abstractMode?'no-text':'missing-source')}</strong><p>{t(emptyHelp)}</p>
      {hasAvailableContent && <p>{t('scope-notes')}</p>}
      <div className="ar-inline">
        {hasPdf && readingMode!=='full' && <button className="ar-link" onClick={()=>reload('full')}>
          {t('read-full')}<ArrowRight size={14}/></button>}
        {!abstractMode && <button className="ar-link" onClick={()=>reload('abstract')}>{t('add')}</button>}
      </div>
    </div>}
    {hasAvailableContent&&<section>
      <div className="ar-title"><h3>{t('send-list')}</h3>
        <small>{hasSelectedContent ? ctx.selectedCharacters.toLocaleString()+' '+t('chars') : t('check-one')}</small>
      </div>
      <div className="ar-sources">{sourceRows.filter(r=>r.available).map(r=>
        <label key={r.key} data-picked={sources[r.key]}>
          <input type="checkbox" checked={sources[r.key]} data-source={r.key}
            onChange={e=>{const checked=e.currentTarget.checked;setSources(s=>({...s,[r.key]:checked}));}}/>
          <span>{r.label}{r.count ? ' · '+r.count : ''}{r.key==='abstract'&&origin&&<small>{t(origin)}</small>}</span>
          <small>{r.characters.toLocaleString()} {t('chars')}</small>
        </label>)}</div>
    </section>}
    {abstractMode&&<section>
      {!abstractEditor&&<button type="button" className="ar-link" onClick={()=>setAbstractEditor(true)}>
        <ClipboardPenLine size={15}/>{t(draftDirty?'retain':scope.hasAbstract?'edit':preview.abstractExcerpt?'select':'add')}
      </button>}
      {abstractEditor&&<div className="ar-compose">
        {preview.abstractExcerpt&&<details className="ar-details" open={!scope.hasAbstract||undefined}>
          <summary>{t('select')}</summary>
          <p>{t('excerpt')}</p>
          <textarea readOnly value={preview.abstractExcerpt} aria-label={t('excerpt')}
            onSelect={captureExcerptSelection} onMouseUp={captureExcerptSelection} onKeyUp={captureExcerptSelection}/>
          <button type="button" disabled={!excerptSelection.trim()} className="ar-link"
            onClick={()=>updateDraft(excerptSelection.trim())}>{t('use-text')}</button>
        </details>}
        <label className="ar-title" htmlFor="ar-abstract">{t('draft')}
          <small>{abstractDraft.trim().length.toLocaleString()} / 12,000</small>
        </label>
        <textarea id="ar-abstract" value={abstractDraft} maxLength={12000} placeholder={t('draft-hint')}
          onChange={event=>updateDraft(event.target.value)}/>
        <div className="ar-inline">
          {hasAvailableContent && <button type="button" className="ar-link" onClick={()=>setAbstractEditor(false)}>{t('keep')}</button>}
        </div>
      </div>}
    </section>}
    {!abstractMode && showEditor&&<button className="ar-link" onClick={()=>reload('abstract')}>{t('retain')}</button>}
  </>;
}
