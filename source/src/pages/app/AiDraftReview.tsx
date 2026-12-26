import { useMemo } from 'react';
import { BookOpen, Flag, Archive } from 'lucide-react';
import { text as t } from '../../components/modal/aiResearchModalUtils';
import { outline } from '../../services/projects/project';
import { openItemPdfInZotero } from '../../services/zotero/zoteroBridge';
import type { AppContext } from './appContext';

export function AiDraftReview({ctx}:{ctx:AppContext}) {
  const {doc, selectedId, isArchivingAiDraft, handleArchiveAiDraft, handleSelectAndCenterNode,
    setIsPropertySidebarOpen} = ctx;
  const pending = useMemo(()=>outline(doc.root).filter(({node})=>
    node.icons?.some(icon=>icon==='flag' || icon==='question')).map(({node})=>node.id), [doc.root]);
  const locate = () => {
    const id = pending[(pending.indexOf(selectedId)+1)%pending.length];
    handleSelectAndCenterNode(id);
    const target = ctx.layout.nodes.find((node:{id:string})=>node.id===id);
    if (target) ctx.centerCanvas({minX:target.x,minY:target.y,maxX:target.x+target.width,maxY:target.y+target.height});
    setIsPropertySidebarOpen(true);
  };
  const metadata=doc.metadata;
  const linkClass="inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 font-medium text-blue-700 hover:bg-blue-100 dark:text-blue-200 dark:hover:bg-blue-900";
  return <div className="af-draft flex flex-wrap items-center gap-2 border-b border-blue-200 bg-blue-50 px-4 py-2 text-[13px] text-slate-800 dark:border-blue-900 dark:bg-blue-950 dark:text-slate-100">
    <span className="mr-auto" role="status"><strong>{t('local-draft')}</strong> · {t('initial-match')} {metadata?.aiEvidenceCount||0} · {t('unverified')} {pending.length}</span>
    {pending.length>0 && <button type="button" onClick={locate} className={linkClass} data-next-claim="">
      <Flag size={14}/>{t('next-claim')}</button>}
    {metadata?.zoteroItemKey && <button type="button" className={linkClass}
      onClick={()=>void openItemPdfInZotero(metadata.zoteroItemKey,metadata.zoteroItemTitle)}>
      <BookOpen size={15}/>{t('original')}</button>}
    <button type="button" onClick={()=>void handleArchiveAiDraft()} disabled={isArchivingAiDraft||!metadata?.zoteroItemKey}
      className="inline-flex min-h-8 items-center gap-1.5 rounded-md bg-blue-600 px-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
      <Archive size={15}/>{t(isArchivingAiDraft?'archiving':'archive')}
    </button>
  </div>;
}
