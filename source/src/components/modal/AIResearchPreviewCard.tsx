import { FileText, RefreshCw } from 'lucide-react';
import type { AIResearchModalContext } from './useAIResearchModal';
import { text as t } from './aiResearchModalUtils';

export function AIResearchPreviewCard({ctx}:{ctx:AIResearchModalContext}) {
  const { preview, scope:s, step, reload } = ctx;
  if(!preview || !s) return null;
  const missing=s.sectionStatus?.missing||[];
  const omitted=(s.omittedNotes||0)+(s.omittedAnnotations||0);
  const errors=(s.noteReadErrors||0)+(s.annotationReadErrors||0);
  const trimmed=!!(s.abstractTruncated||s.trimmedNotes||s.trimmedHighlights||s.trimmedComments||
    s.pdfTruncated && preview.readingMode==='full');
  const warning=omitted>0||errors>0||trimmed||missing.length>0&&(s.hasAbstract||!!s.pdfCharacters);
  const hasDetails=step===0&&(warning||s.hasAbstract||!!s.pdfCharacters||!!s.pdfAttachmentCount)||step===2&&warning;
  return <>
    <div className="ar-paper">
      <FileText size={18}/><b title={preview.title}>{preview.title}</b>
      {step===0&&<button type="button" className="ar-link" onClick={()=>reload()} title={t('refresh')}>
        <RefreshCw size={14}/>{t('refresh')}</button>}
    </div>
    {hasDetails&&<details className="ar-details" data-partial={warning}>
      <summary>{warning?t('partial'):t('source-more')}</summary>
      <div>
        {s.pdfAttachmentTitle&&<p>{s.pdfAttachmentTitle}</p>}
        <p>{s.pdfState}</p>
        {missing.length>0&&<p>{t('missing')} · {missing.map(t).join(' / ')}</p>}
        {trimmed&&<p>{t('trim')}</p>}
        {omitted>0&&<p>{t('omitted')} · {omitted}</p>}
        {errors>0&&<p>{t('read-errors')} · {errors}</p>}
        <p>{preview.archiveState}</p>
      </div>
    </details>}
  </>;
}
