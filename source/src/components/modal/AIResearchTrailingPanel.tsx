import { RefreshCw, Settings2, ShieldCheck } from 'lucide-react';
import { getTheme } from '../../core/theme/themes';
import type { AIResearchModalContext } from './useAIResearchModal';
import { text as t } from './aiResearchModalUtils';
import { focusLabel } from './AIResearchConfigFieldsets';

export function AIResearchTrailingPanel({ctx}:{ctx:AIResearchModalContext}) {
  const {preview, enabledSources, selectedModel, modelEntryId, setModelEntryId, modelSelection, setReasoningLevel,
    mode, generatedAppearance, template, focus, selectedCharacters, sourceRows, calls, onSettings, reload}=ctx;
  if(!preview) return null;
  const selectModel = (id:string) => { setModelEntryId(id);setReasoningLevel('default'); };
  const models = preview.models.filter(m=>m.available);
  const target = selectedModel?.local ? t('on-device') : selectedModel?.host || preview.endpointHost;
  const reasoning = selectedModel?.reasoningOptions?.length ? selectedModel.reasoningOptions : [{id:'default',label:t('default')}];
  return <>
    <section>
      <div className="ar-title"><h3>{t('destination')} {target&&<span> · {target}</span>}</h3>
        <div className="ar-inline">{models.length>0 && <button type="button" className="ar-link" onClick={onSettings}><Settings2 size={15}/>{t('model-settings')}</button>}
          <button type="button" className="ar-link" data-recheck="" onClick={()=>reload()}><RefreshCw size={14}/>{t('recheck')}</button>
        </div>
      </div>
      {!models.length?<div className="ar-hint"><strong>{t('no-model')}</strong><p>{t('setup')}</p></div>:
        <div className="ar-pair">
          <label>{t('model')}<select aria-label={t('model')} value={modelEntryId} onChange={e=>selectModel(e.target.value)}>
            {!selectedModel&&<option value="" disabled>{t('model')}</option>}
            {preview.models.map(model=><option key={model.entryId} disabled={!model.available} value={model.entryId}>
              {model.model}{model.host?' · '+model.host:''}</option>)}
          </select></label>
          <label>{t('reasoning')}<select value={modelSelection.reasoningLevel} disabled={!selectedModel?.reasoningSupported}
            onChange={e=>setReasoningLevel(e.target.value)}>
            {reasoning.map(opt=><option key={opt.id} value={opt.id}>{opt.label}</option>)}
          </select></label>
        </div>}
    </section>
    <section className="ar-receipt">
      <div className="ar-title"><h3>{t('source-total')} · {selectedCharacters.toLocaleString()} {t('chars')}</h3>
        <strong>{t('calls')} {calls} {t('times')}</strong></div>
      <div className="ar-chips">{sourceRows.filter(r=>enabledSources[r.key]).map(r=>
        <span key={r.key} data-included={r.key}>{r.label} · {r.characters.toLocaleString()}</span>)}</div>
      {enabledSources.abstract&&preview.abstractText&&<details className="ar-details">
        <summary>{t('check-abstract')}</summary><div className="ar-prompt">{preview.abstractText}</div>
      </details>}
      <p>{t('paper-info')}</p>
      <p>{t('excluded')} · {sourceRows.filter(r=>!enabledSources[r.key]).map(r=>r.label).join(' / ')||'—'}</p>
      <p>{template.name} · {focusLabel(focus)} · {t(mode)} · {getTheme(generatedAppearance.themeId).name}</p>
      {modelSelection.customPrompt?.trim()&&<details className="ar-details">
        <summary>{t('instructions')}</summary><div className="ar-prompt">{modelSelection.customPrompt}</div></details>}
    </section>
    <div className="ar-disclosure">
      <ShieldCheck size={17}/><div><b>{t('via')}</b><p>{t('review-note')}</p><p>{t('result')}</p></div>
    </div>
  </>;
}
