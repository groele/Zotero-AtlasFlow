import { ArrowLeft, FileStack, Layers, ScanSearch } from 'lucide-react';
import { researchTemplates, defaultResearchTemplateId, researchSectionDefinitions } from '../../services/zotero/researchTemplates';
import { goals, intensities, text as t } from './aiResearchModalUtils';
import type { AIResearchModalContext } from './useAIResearchModal';

const icons = [ScanSearch, Layers, FileStack];
export const focusLabel=(key:string)=>t(['abstract','conclusion'].includes(key)?'goal-'+key:key);

export function AIResearchConfigFieldsets({ctx}:{ctx:AIResearchModalContext}) {
  const {template, templateId, setTemplateId, mode, setMode, focus, setFocus, focusIssue, go}=ctx;
  return <>
    <section className="ar-pair">
      <label>{t('type')}
        <select value={template.family} onChange={e=>setTemplateId(e.target.value==='experimental'?defaultResearchTemplateId:e.target.value)}>
          {['experimental','theoretical','mechanism','review'].map(key=>
            <option key={key} value={key}>{t(key==='review'?'review-type':key)}</option>)}
        </select>
      </label>
      <label>{t('template')}
        {template.family==='experimental' ? <select value={templateId} onChange={e=>setTemplateId(e.target.value)}>
          {researchTemplates.filter(item=>item.family===template.family).map(item=>
            <option key={item.id} value={item.id}>{item.name}</option>)}
        </select> : <span className="ar-static">{template.name}</span>}
      </label>
    </section>
    <details className="ar-details">
      <summary>{t('outline')} · {template.name}</summary>
      <div><p>{template.description} {template.framework}</p>
        <div className="ar-chips">{template.keys.map(key=><span key={key}>{researchSectionDefinitions[key].label}</span>)}</div>
      </div>
    </details>
    <section>
      <h3>{t('focus')}</h3>
      <div className="ar-goals" role="group" aria-label={t('focus')}>
        {goals.map(id=><button key={id} data-goal={id} aria-pressed={focus===id} onClick={()=>setFocus(id)}>
          {focusLabel(id)}</button>)}
      </div>
      {focusIssue&&<div className="ar-notice" role="status">{focusIssue}
        <button className="ar-link" onClick={()=>go(0)}><ArrowLeft size={14}/>{t('go-source')}</button>
      </div>}
    </section>
    <section>
      <h3>{t('depth')}</h3>
      <div className="ar-depth" role="group" aria-label={t('depth')}>
        {intensities.map((id,index)=>{
          const Icon=icons[index];
          return <button key={id} data-intensity={id} aria-pressed={mode===id} onClick={()=>setMode(id)}>
            <span><Icon size={15}/>{t(id)}</span><small>{t(id+'-hint')}</small>
          </button>;
        })}
      </div>
    </section>
  </>;
}
