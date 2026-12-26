import type { FC } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Check, Loader2, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import { ResearchPresetsPanel } from './ResearchPresetsPanel';
import { useAIResearchModal } from './useAIResearchModal';
import { text as t, type AIResearchModalProps } from './aiResearchModalUtils';
import { AIResearchPreviewCard } from './AIResearchPreviewCard';
import { AIResearchConfigFieldsets } from './AIResearchConfigFieldsets';
import { AIResearchSourcesFieldset } from './AIResearchSourcesFieldset';
import { AIResearchTrailingPanel } from './AIResearchTrailingPanel';
import './ai-research.css';

export type { AIResearchStage } from './aiResearchModalUtils';

const steps = ['step-source', 'step-plan', 'step-review'];

export const AIResearchModal: FC<AIResearchModalProps> = (props) => {
  const ctx = useAIResearchModal(props);
  const {isOpen, stage, busy, liveStatus, dialogRef, scrollRef, preview, progress, progressPercent,
    error, onCancel, onClose, preset, setPreset, step, go, canPlan, canReview, canSend, submit,
    abstractEditor, confirmAbstract, validAbstractDraft, reload, selectedModel, onSettings} = ctx;
  if (!isOpen) return null;
  const saving = stage === 'saving';
  const saveError = stage === 'save-error';
  const running = stage === 'running';
  const sending = step === 2;
  const close = busy ? onCancel : onClose;
  const editing = step === 0 && abstractEditor;
  const needsModel = sending && !preview?.models.some(model => model.available);
  const back = step === 0 ? close : () => go(step - 1);
  const advance = !preview ? () => reload() : editing ? confirmAbstract :
    needsModel ? onSettings : sending ? submit : () => go(step + 1);
  const disabled = !preview ? false : editing ? !validAbstractDraft :
    needsModel ? false : sending ? !canSend : step === 0 ? !canPlan : !canReview;
  const action = !preview ? 'retry' : editing ? 'apply' : needsModel ? 'model-settings' :
    sending ? stage === 'error' ? 'retry-send' : 'start' : step === 0 ? 'choose' : 'review';
  return (
    <div className="ar-backdrop" role="presentation">
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="ai-research-title"
        aria-describedby="ai-research-live-status" aria-busy={busy} className="ar-dialog">
        <span id="ai-research-live-status" className="sr-only" role="status" aria-live="polite">{liveStatus}</span>
        <header className="ar-head">
          <span className="ar-icon"><Sparkles size={19}/></span>
          <h2 id="ai-research-title">{t('title')}</h2>
          {!running && !saving && !saveError && <span className="ar-safe"><ShieldCheck size={15}/>{t('local')}</span>}
          <button type="button" aria-label={t(busy?'cancel':'close')} disabled={saving} className="ar-close" onClick={close}>
            <X size={18}/>
          </button>
        </header>
        {!busy && !saveError && preview && <nav className="ar-steps" aria-label={t('form')}>
          {steps.map((item,i) => <button type="button" key={item} data-step={i}
            aria-current={i===step?'step':undefined} data-done={i<step}
            disabled={i>step && (i===1 ? !canPlan : !canReview || step===0)} onClick={()=>go(i)}>
            <span>{i<step?<Check size={14}/>:i+1}</span>{t(item)}
          </button>)}
        </nav>}
        <div className="ar-body" ref={scrollRef}>
          <div className="ar-content">
            {busy && <div className="ar-progress">
              <Loader2 size={24} className="animate-spin"/>
              <div><h3>{running ? progress?.phase || t('running') : t(saving?'saving':'loading')}</h3>
                {running && <div role="progressbar" aria-label={t('progress')} aria-valuemin={0}
                  aria-valuemax={100} aria-valuenow={progressPercent ?? undefined}>
                  <div style={{width:(progressPercent ?? 30)+'%'}} className={progressPercent===null?'animate-pulse':''}/>
                </div>}
                <p>{t(running?'running-note':saving?'saved-note':'secure')}</p>
              </div>
            </div>}
            {saveError && <div role="alert" className="ar-notice"><AlertCircle size={18}/>
              <div><b>{t('save-error')}</b><p>{error}</p><p>{t('save-help')}</p></div></div>}
            {stage==='error' && <div role="alert" className="ar-notice">
              <AlertCircle size={18}/><div><b>{t(preview?'error':'error-read')}</b><p>{error}</p></div>
            </div>}
            {!busy && !saveError && preview && <>
              <AIResearchPreviewCard ctx={ctx}/>
              {step===0 ? <AIResearchSourcesFieldset ctx={ctx}/> :
                step===1 ? <AIResearchConfigFieldsets ctx={ctx}/> : <AIResearchTrailingPanel ctx={ctx}/>}
            </>}
            <details hidden={busy || saveError || step!==1 || !preview} className="ar-details ar-presets">
              <summary>{t('advanced')}{preset.customPrompt?.trim() ? ' · '+t('custom') : ''}</summary>
              <div><ResearchPresetsPanel isOpen={isOpen} value={preset} onChange={setPreset}/></div>
            </details>
          </div>
        </div>
        {saveError && <footer className="ar-foot">
          <button type="button" className="ar-secondary" onClick={close}>{t('close')}</button>
          <button type="button" className="ar-primary" data-action="retry-save"
            onClick={()=>ctx.onRetry(ctx.mode,ctx.enabledSources,ctx.modelSelection)}>{t('retry-save')}</button>
        </footer>}
        {!saving && !saveError && <footer className="ar-foot">
          {!busy && !saveError && preview && <small>{editing ? t('unsent') :
            sending && selectedModel ? selectedModel.model : t(sending?'ready':'secure')}</small>}
          <button type="button" className="ar-secondary" onClick={busy || !preview ? close : back}>
            {!busy && !saveError && preview && step>0 && <ArrowLeft size={15}/>}{t(busy?'cancel':preview&&step>0?'back':'close')}
          </button>
          {!busy && <button type="button" data-action={action} className="ar-primary" disabled={disabled} onClick={advance}>
            {t(action)}{editing ? <Check size={16}/> : sending && !needsModel ? <Send size={15}/> : <ArrowRight size={16}/>}
          </button>}
        </footer>}
      </section>
    </div>
  );
};
