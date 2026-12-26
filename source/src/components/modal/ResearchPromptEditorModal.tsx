import { useLayoutEffect, useRef, useState } from 'react';
import { Check, Plus, Star, Trash2, X } from 'lucide-react';
import { THEMES } from '../../core/theme/themes';
import {
  ResearchPresetService as service, builtinResearchPresentations, builtinResearchPrompts,
  MAX_RESEARCH_PROMPT_LENGTH as limit, type ResearchPresetConfig as Config, type ResearchFocus,
} from '../../services/zotero/researchPresets';
import type { LayoutType } from '../../core/model/types';
import { type PromptEditorModalProps, PROMPT_CHIPS } from './ResearchPromptEditorTypes';
import { goals, text as t } from './aiResearchModalUtils';
import { focusLabel } from './AIResearchConfigFieldsets';

const styles=builtinResearchPresentations;
const layouts=['mindmap','logic-right','org-down'] as const;
const chips=['numbers','mechanism','controls','distinguish','limits','terms'];
const sameStyle=(a:Config['presentation'],b:Config['presentation'])=>
  a?.themeId===b?.themeId && a?.layoutType===b?.layoutType;
export const sameConfig=(a:Config,b:Config)=>a.templateId===b.templateId && a.customPrompt===b.customPrompt &&
  (a.focus||'all')===(b.focus||'all') && sameStyle(a.presentation,b.presentation);

type LibraryProps={
  store:ReturnType<typeof service.read>;
  active:string;
  value:Config;
  select:(id:string,next:Config,label:string)=>void;
  reset?:()=>void;
};
export function PresetPicker({store,active,value,select,reset}:LibraryProps){
  return <label>{t('preset-library')}
    <select value={active} onChange={e=>{
      const id=e.target.value;
      const saved=store.presets.find(p=>p.id===id);
      const builtin=builtinResearchPrompts.find(p=>p.id===id);
      if(saved)select(id,saved,saved.name);
      else if(builtin)select(id,{...value,customPrompt:builtin.text,category:builtin.category},t('preset-'+id));
      else reset?.();
    }}>
      <option value="" disabled={!reset}>{t('preset-current')}</option>
      {builtinResearchPrompts.map(p=><option key={p.id} value={p.id}>{t('preset-'+p.id)}</option>)}
      {store.presets.length>0&&<optgroup label={t('preset-library')}>
        {store.presets.map(p=><option key={p.id} value={p.id}>{p.name}{p.id===store.defaultId?' · '+t('preset-default'):''}</option>)}
      </optgroup>}
    </select>
  </label>;
}

export function PromptFields({value,change,expanded=false}:{value:Config;change:(next:Config)=>void;expanded?:boolean}){
  const style=value.presentation;
  const id=styles.find(p=>sameStyle(p.value,style))?.id||'custom';
  const applyStyle=(presentation:Config['presentation'])=>change({...value,presentation});
  return <>
    <label className="rp-prompt">
      <span>{t('instructions')}<small>{value.customPrompt.length} / {limit} {t('chars')}</small></span>
      <textarea rows={expanded?6:3} maxLength={limit} aria-label={t('instructions')} value={value.customPrompt}
        onChange={e=>change({...value,customPrompt:e.target.value})}/>
      <small>{t('preset-tip')}</small>
    </label>
    <div className="rp-styles">
      <label>{t('preset-style')}
        <select value={id} onChange={e=>{
          const option=styles.find(p=>p.id===e.target.value);
          applyStyle(option?option.value:{themeId:'classic-blue',layoutType:'mindmap'});
        }}>
          {styles.map(p=><option key={p.id} value={p.id}>{t('preset-'+p.id)}</option>)}
          <option value="custom">{t('preset-custom')}</option>
        </select>
      </label>
      {style&&<>
        <label>{t('preset-theme')}
          <select value={style.themeId} onChange={e=>applyStyle({...style,themeId:e.target.value})}>
            {Object.values(THEMES).map(theme=><option key={theme.id} value={theme.id}>{theme.name}</option>)}
          </select>
        </label>
        <label>{t('preset-layout')}
          <select value={style.layoutType} onChange={e=>applyStyle({...style,layoutType:e.target.value as LayoutType})}>
            {layouts.map(layout=><option key={layout} value={layout}>{t('preset-'+layout)}</option>)}
          </select>
        </label>
      </>}
    </div>
  </>;
}

export function ResearchPromptEditorModal({isOpen,value,onClose,onApply}:PromptEditorModalProps){
  const ref=useRef<HTMLDialogElement>(null);
  const [store,setStore]=useState<ReturnType<typeof service.read>>({version:1,defaultId:'',presets:[]});
  const [draft,setDraft]=useState(value);
  const [name,setName]=useState('');
  const [active,setActive]=useState('');
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [confirm,setConfirm]=useState(false);
  const selected=store.presets.find(p=>p.id===active);
  const isDefault=selected&&store.defaultId===active;
  function clear(){setConfirm(false);setError('');setMessage('');}
  function change(next:Config){clear();setDraft(next);}
  function select(id:string,next:Config,label:string){change(next);setActive(id);setName(label);}
  function run(action:()=>void){
    clear();
    try {action();} catch(err) {setError(err instanceof Error?err.message:String(err));}
  }
  useLayoutEffect(()=>{
    const dialog=ref.current;
    if(!isOpen||!dialog)return;
    const opener=document.activeElement instanceof HTMLElement?document.activeElement:null;
    run(()=>{
      const next=service.read();
      setStore(next);
      const match=next.presets.find(p=>sameConfig(p,value));
      select(match?.id||'',value,match?.name||'');
    });
    dialog.showModal();
    return ()=>{dialog.close();if(opener?.isConnected)opener.focus({preventScroll:true});};
  },[isOpen]);

  function save(id?:string){
    run(()=>{
      const next=service.save(name,draft,id);
      setStore(next);setActive(id||next.presets[next.presets.length-1].id);
      setName(name.trim());setMessage(t('preset-saved'));
    });
  }
  if(!isOpen)return null;
  return <dialog ref={ref} className="rp-dialog" role="dialog" aria-modal="true" aria-labelledby="prompt-editor-title"
    onCancel={e=>{e.preventDefault();onClose();}}>
    <header className="ar-head">
      <h2 id="prompt-editor-title">{t('preset-title')}</h2>
      <button type="button" className="ar-close" aria-label={t('close')} onClick={onClose}><X size={18}/></button>
    </header>
    <div className="rp-panel rp-body">
      <div className="rp-tools">
        <PresetPicker store={store} active={active} value={draft} select={select} reset={()=>select('',value,'')}/>
        <button type="button" className="ar-link" onClick={()=>select('',value,'')}>{t('preset-reset')}</button>
      </div>
      <div className="rp-styles">
        <label>{t('preset-name')}<input value={name} maxLength={60} onChange={e=>{clear();setName(e.target.value);}}/></label>
        <label>{t('focus')}
          <select value={draft.focus||'all'} onChange={e=>change({...draft,focus:e.target.value as ResearchFocus})}>
            {goals.map(id=><option key={id} value={id}>{focusLabel(id)}</option>)}
          </select>
        </label>
      </div>
      <PromptFields value={draft} change={change} expanded/>
      <div role="group" className="rp-chips" aria-label={t('preset-chips')}>
        {PROMPT_CHIPS.map((chip,i)=><button type="button" key={chip} onClick={()=>{
          const next=[draft.customPrompt.trimEnd(),chip].filter(Boolean).join('\n');
          if(next.length>limit){clear();setError(t('preset-limit'));return;}
          change({...draft,customPrompt:next});
        }}><Plus size={12}/>{t('preset-'+chips[i])}</button>)}
      </div>
      <div className="rp-commands">
        <button type="button" disabled={!name.trim()} onClick={()=>save()}>{t('preset-save')}</button>
        {selected&&<>
          <button type="button" disabled={!name.trim()} onClick={()=>save(active)}>{t('preset-update')}</button>
          <button type="button" aria-pressed={!!isDefault} onClick={()=>run(()=>{
            setStore(service.setDefault(isDefault?'':active));setMessage(t('preset-saved'));
          })}><Star size={14}/>{t(isDefault?'preset-unset':'preset-set')}</button>
          <button type="button" className="rp-remove" onClick={()=>{
            if(!confirm){setConfirm(true);return;}
            run(()=>{setStore(service.remove(active));setActive('');setMessage(t('preset-removed'));});
          }}><Trash2 size={14}/>{t(confirm?'preset-confirm':'preset-delete')}</button>
        </>}
      </div>
      {(message||error)&&<p role={error?'alert':'status'}>{error||message}</p>}
    </div>
    <footer className="ar-foot">
      <button type="button" className="ar-secondary" onClick={onClose}>{t('cancel')}</button>
      <button type="button" className="ar-primary" onClick={()=>{onApply(draft);onClose();}}><Check size={15}/>{t('preset-apply')}</button>
    </footer>
  </dialog>;
}
