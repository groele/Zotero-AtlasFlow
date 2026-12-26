import { selectedResearchSources, researchSources } from '../../../../src/common/researchScope';
import React, { useState } from 'react';
import type {
  ResearchSourceSelection, ResearchModelSelection, ResearchReasoningLevel,
  ResearchReadingMode, ResearchAnalysisIntensity, ResearchFocus,
} from '../../services/zotero/researchAnalysis';
import { getResearchTemplate } from '../../services/zotero/researchTemplates';
import { defaultResearchPresetConfig, type ResearchPresetConfig } from '../../services/zotero/researchPresets';
import { getProgressPercent, getLiveStatus, focusUnavailableReason, text } from './aiResearchModalUtils';
import type { AIResearchModalProps } from './aiResearchModalUtils';

export const useAIResearchModal = ({
  appearance, isOpen, stage, preview, progress, error, onStart, onRetry, onCancel, onClose, onRefresh, onSettings,
}: AIResearchModalProps) => {
  const [mode, setMode] = useState<ResearchAnalysisIntensity>('standard');
  const [readingMode, setReadingMode] = useState<ResearchReadingMode>('abstract');
  const [modelEntryId, setModelEntryId] = useState('');
  const [reasoningLevel, setReasoningLevel] = useState<ResearchReasoningLevel>('default');
  const [preset, setPreset] = useState<ResearchPresetConfig>(defaultResearchPresetConfig);
  const templateId = preset.templateId;
  const setTemplateId = (id: string) => setPreset(current => ({ ...current, templateId: id }));
  const generatedAppearance = preset.presentation || appearance;
  const [abstractEditor, setAbstractEditor] = useState(false);
  const [abstractDraft, setAbstractDraft] = useState('');
  const [excerptSelection, setExcerptSelection] = useState('');
  const captureExcerptSelection = (event: React.SyntheticEvent<HTMLTextAreaElement>) => {
    const target = event.currentTarget;
    setExcerptSelection(target.value.slice(target.selectionStart, target.selectionEnd));
  };
  const validAbstractDraft = abstractDraft.trim().length >= 50 && abstractDraft.trim().length <= 12000;
  const template = getResearchTemplate(templateId);
  const selectedModel = preview?.models?.find((entry) => entry.entryId === modelEntryId);
  const focus = preset.focus || 'all';
  const setFocus = (newFocus: ResearchFocus) => setPreset(current => ({ ...current, focus: newFocus }));
  const modelSelection: ResearchModelSelection = { modelEntryId, templateId, customPrompt: preset.customPrompt,
    presentation: preset.presentation,
    analysisFocus: focus,
    reasoningLevel: selectedModel?.reasoningSupported ? reasoningLevel : 'default' };
  const [sources, setSources] = useState<ResearchSourceSelection>({
    abstract: true, pdf: true, notes: false, highlights: false, comments: false,
  });
  const scope = preview?.sourceScope;
  const [step, setStep] = useState(0);
  const [draftDirty, setDraftDirty] = useState(false);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const sourceRows = researchSources.map(key => ({
    key, label: text(key),
    count: ({abstract: 0, pdf: 0, notes: scope?.noteCount, highlights: scope?.highlightCount, comments: scope?.commentCount})[key],
    characters: preview?.sourceCharacters?.[key] || 0,
    available: (preview?.sourceCharacters?.[key] || 0) > 0,
  }));
  const enabledSources = selectedResearchSources(sources, preview?.sourceCharacters || {});
  const selectedCharacters = sourceRows.reduce((sum, row) => sum +
    (enabledSources[row.key] ? row.characters : 0), 0);
  const hasSelectedContent = selectedCharacters > 0;
  const hasAvailableContent = sourceRows.some(row => row.available);
  const focusIssue = focusUnavailableReason(focus, preview?.readingMode, enabledSources.pdf,
    enabledSources.abstract, scope?.sectionStatus?.missing);
  const canPlan = hasSelectedContent && !abstractEditor;
  const canReview = canPlan && !focusIssue;
  const canSend = canReview && !!selectedModel?.available && !!preview && step === 2 &&
    (stage === 'ready' || stage === 'error');
  const calls = mode === 'deep' && enabledSources.pdf && preview?.readingMode === 'full' ? preview.deepCalls : 1;
  const confirmAbstract = () => {
    if (!validAbstractDraft || !preview) return;
    setSources(s => ({...s, abstract:true}));
    onRefresh('abstract',{preparedId:preview.preparedId,text:abstractDraft.trim()});
  };
  const updateDraft = (value:string) => { setDraftDirty(true); setAbstractDraft(value); };
  const reload = (next = readingMode) => {
    if (!preview) { onRefresh(next); return; }
    const keep = next === 'abstract' && preview.readingMode === 'abstract' &&
      ['pdf-selected','manual'].includes(scope?.abstractSource || '') && preview.abstractText;
    if (next !== preview.readingMode) {
      if (['manual','pdf-selected'].includes(scope?.abstractSource || '')) setDraftDirty(true);
      setStep(0);
      setSources(s=>({...s, pdf:next==='abstract'?s.pdf:true, abstract:next==='abstract'?true:s.abstract}));
    }
    onRefresh(next, keep ? {preparedId:preview.preparedId,text:keep} : undefined);
  };
  const go = (next:number) => {
    if (next===0 || next===1 && canPlan || next===2 && canReview) setStep(next);
  };
  const submit = () => {
    if (canSend) (stage==='error'?onRetry:onStart)(mode, enabledSources, modelSelection);
  };
  const busy = stage === 'preparing' || stage === 'running' || stage === 'saving';
  const progressPercent = getProgressPercent(progress);
  const liveStatus = getLiveStatus(stage, progress, error);
  const dialogRef = React.useRef<HTMLElement>(null);
  const focusableControls = () => Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
    'button, input:not([type="hidden"]), select, textarea, a[href], [tabindex]') || [])
    .filter(control => !control.matches(':disabled, [tabindex="-1"]')
      && !control.closest('[hidden], [inert]') && control.getClientRects().length > 0);
  const previewPaperRef = React.useRef('');
  // Initialize a new preview before controls can receive input. A delayed
  // passive effect could overwrite a user's freshly selected model.
  React.useLayoutEffect(() => {
    if (preview?.preparedId) {
      setExcerptSelection('');
      const samePaper = previewPaperRef.current === preview.zoteroUri;
      previewPaperRef.current = preview.zoteroUri;
      const applied = preview.abstractText && abstractDraft.trim() === preview.abstractText.trim();
      if (!samePaper || !draftDirty || applied) {
        setAbstractDraft(preview.abstractText || '');
        setDraftDirty(false);
      }
      const empty = !sourceRows.some(row => row.available && (samePaper ? sources[row.key] : ['abstract','pdf'].includes(row.key)));
      setAbstractEditor(!hasAvailableContent && preview.readingMode === 'abstract');
      if (!samePaper || empty) setStep(0);
      else if (focusIssue && step>1) setStep(1);
      if (!samePaper) setSources({ abstract: true, pdf: true, notes: false, highlights: false, comments: false });
      setReadingMode(preview.readingMode);
      const model = samePaper && modelEntryId ? preview.models.find(entry => entry.entryId === modelEntryId && entry.available) :
        preview.models.find(entry => entry.entryId === preview.defaultModelEntryId && entry.available);
      setModelEntryId(model?.entryId || '');
      if (!samePaper || model?.entryId !== modelEntryId || !model?.reasoningSupported ||
          !model.reasoningOptions.some(option => option.id === reasoningLevel)) setReasoningLevel('default');
    }
  }, [preview?.preparedId]);
  React.useLayoutEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (previous?.isConnected) previous.focus(); };
  }, [isOpen]);
  React.useLayoutEffect(() => {
    if (!isOpen || !dialogRef.current) return;
    const active = document.activeElement;
    if (scrollRef.current) scrollRef.current.scrollTop=0;
    const controls = focusableControls();
    // A stage change can disable or unmount the focused control. Keep typing
    // and Tab inside the dialog even while saving has no enabled controls.
    if (!active || !dialogRef.current.contains(active) || !controls.includes(active as HTMLElement)) {
      (controls[0] || dialogRef.current).focus();
    }
  }, [isOpen, stage, step]);
  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const inner = dialogRef.current?.querySelector<HTMLElement>('[role="dialog"]');
      if (event.isComposing) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (inner) { inner.querySelector<HTMLButtonElement>('button[aria-label]')?.click(); return; }
        if (stage !== 'saving') (busy ? onCancel : onClose)();
      } else if (event.key === 'Tab') {
        event.stopPropagation();
        const controls = focusableControls().filter(n => !inner || inner.contains(n));
        if (!controls.length) {
          event.preventDefault(); dialogRef.current?.focus(); return;
        }
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (!controls.includes(document.activeElement as HTMLElement)) {
          event.preventDefault(); (event.shiftKey ? last : first).focus();
        } else if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, stage, busy, onCancel, onClose]);

  return {
    appearance, isOpen, stage, preview, progress, error,
    onStart, onRetry, onCancel, onClose, onRefresh, onSettings,
    mode, setMode,
    readingMode, setReadingMode,
    modelEntryId, setModelEntryId,
    reasoningLevel, setReasoningLevel,
    preset, setPreset,
    focus, setFocus,
    templateId, setTemplateId,
    generatedAppearance,
    abstractEditor, setAbstractEditor,
    abstractDraft, setAbstractDraft,
    excerptSelection, setExcerptSelection,
    captureExcerptSelection,
    validAbstractDraft,
    template,
    selectedModel,
    modelSelection,
    sources, setSources,
    scope,
    sourceRows,
    enabledSources,
    selectedCharacters,
    hasSelectedContent,
    hasAvailableContent,
    step, go, confirmAbstract, updateDraft, draftDirty, reload, submit, calls, scrollRef,
    focusIssue, canPlan, canReview, canSend,
    busy,
    progressPercent,
    liveStatus,
    dialogRef,
  };
};

export type AIResearchModalContext = ReturnType<typeof useAIResearchModal>;
