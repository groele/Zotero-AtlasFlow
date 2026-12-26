import { useLayoutEffect, useRef, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import {
  ResearchPresetService, defaultResearchPresetConfig, builtinResearchPrompts,
  type ResearchPresetConfig,
} from '../../services/zotero/researchPresets';
import { text as t } from './aiResearchModalUtils';
import { ResearchPromptEditorModal, sameConfig, PromptFields, PresetPicker } from './ResearchPromptEditorModal';
import './research-presets.css';

interface Props {
  isOpen: boolean;
  value: ResearchPresetConfig;
  onChange: (value: ResearchPresetConfig) => void;
}

export function ResearchPresetsPanel({isOpen, value, onChange}:Props) {
  const [store,setStore]=useState<ReturnType<typeof ResearchPresetService.read>>({version:1,defaultId:'',presets:[]});
  const [error,setError]=useState('');
  const [editing,setEditing]=useState(false);
  const opened=useRef(false);
  const refresh=(initialize=false)=>{
    try {
      const next=ResearchPresetService.read();
      setStore(next);setError('');
      const saved=next.presets.find(p=>p.id===next.defaultId);
      if(initialize && saved && sameConfig(value,defaultResearchPresetConfig()))onChange(saved);
    } catch(err) { setError(err instanceof Error?err.message:String(err)); }
  };
  useLayoutEffect(()=>{
    if(!isOpen){opened.current=false;setEditing(false);return;}
    if(!opened.current){opened.current=true;refresh(true);}
  },[isOpen]);

  const selected=store.presets.find(p=>sameConfig(p,value));
  const builtin=builtinResearchPrompts.find(p=>p.text===value.customPrompt);
  return <section className="rp-panel">
    <div className="rp-tools">
      <PresetPicker store={store} active={selected?.id||builtin?.id||''} value={value} select={(_,next)=>onChange(next)}/>
      <button type="button" className="ar-link" aria-haspopup="dialog" onClick={()=>setEditing(true)}>
        <SlidersHorizontal size={15}/>{t('preset-manage')}
      </button>
    </div>
    <PromptFields value={value} change={onChange}/>
    {error&&<p role="alert">{error}</p>}
    {editing&&<ResearchPromptEditorModal isOpen value={value} onApply={onChange}
      onClose={()=>{setEditing(false);refresh();}}/>}
  </section>;
}
