import { useMemo, useState } from 'react';
import { BookOpen, FolderOpen, FileText, LocateFixed, Plus, Search, SearchX, Trash2, X } from 'lucide-react';
import { locateItemInZotero } from '../../services/zotero/zoteroBridge';
import { msg } from '../../services/projects/messages';
import { isProject } from '../../services/projects/project';
import type { DocumentSummary } from '../../services/storage/storageService';
import type { LeftWorkbenchGroupProps } from './LeftWorkbenchTypes';

const filters=['all','library','project','free'] as const;
const kind=(d:DocumentSummary)=>isProject(d.id)?'project':d.zoteroItemKey?'library':'free';
const modified=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});

export const LeftWorkbenchDocs = ({ctx}:LeftWorkbenchGroupProps) => {
  const { activeTab, onNewDoc, docSearch, setDocSearch, docList, currentDoc, onSelectDoc, handleDeleteDoc }=ctx;
  const [filter,setFilter]=useState<typeof filters[number]>('all');
  const query=docSearch.toLocaleLowerCase().trim();
  const {matches,counts}=useMemo(()=>{
    const counts={all:0,project:0,library:0,free:0};
    const matches=activeTab!=='docs'?[]:docList.filter(d=>{
      if(query&&![d.title,d.zoteroItemTitle].some(text=>typeof text==='string'&&text.toLocaleLowerCase().includes(query)))return false;
      counts.all++;counts[kind(d)]++;
      return filter==='all'||kind(d)===filter;
    });
    return {matches,counts};
  },[activeTab,docList,filter,query]);
  if(activeTab!=='docs')return null;
  return <div className="af-library">
    <div className="af-filters" role="group" aria-label={msg('maps')}>
      {filters.map(key=><button key={key} aria-pressed={filter===key}
        title={msg(key+'-docs')+' · '+counts[key]}
        onClick={()=>setFilter(key)}>{msg(key+'-docs')}</button>)}
    </div>
    <div className="af-find"><Search size={14}/><input value={docSearch} type="search"
      onChange={e=>setDocSearch(e.target.value)} aria-label={msg('filter-hint')} placeholder={msg('filter-hint')}/>
      {docSearch&&<button aria-label={msg('clear')} title={msg('clear')} onClick={()=>setDocSearch('')}><X size={14}/></button>}</div>
    <div className="af-list">
      {matches.length===0&&<div className="af-no-results" role="status">
        <SearchX size={24}/><p>{msg(docList.length?'empty-filter':'no-maps')}</p>
        {docList.length>0&&<button onClick={()=>{setDocSearch('');setFilter('all');}}>
          {msg(query&&filter==='all'?'clear':'all')}</button>}
      </div>}
      {matches.map(d=>{
        const Icon=kind(d)==='project' ? FolderOpen : d.zoteroItemKey ? BookOpen : FileText;
        return <div className="af-entry" key={d.id} data-kind={kind(d)} data-document={d.id===currentDoc.id?'active':'idle'}>
          <button className="af-main" aria-current={d.id===currentDoc.id?'page':undefined}
            disabled={!!d.corrupt} title={[d.title,d.zoteroItemTitle].filter(Boolean).join(' · ')} onClick={()=>onSelectDoc(d.id)}>
            <Icon size={16}/><span><b>{d.title}</b><small>{d.corrupt?msg('map-unavailable'):
              msg(kind(d)+'-docs')+(Math.abs(d.updatedAt)<=8.64e15?' · '+modified.format(d.updatedAt):'')}</small></span>
          </button>
          {d.zoteroItemKey&&<button title={msg('source-link')} aria-label={msg('source-link')}
            onClick={()=>void locateItemInZotero(d.zoteroItemKey!,d.zoteroItemTitle)}><LocateFixed size={14}/></button>}
          {docList.length>1&&d.id!==currentDoc.id&&!d.corrupt&&Number.isSafeInteger(d.revision)&&<button className="af-delete" title={msg('delete-map')}
            aria-label={msg('delete-map')+' '+d.title} onClick={e=>handleDeleteDoc(d,e)}><Trash2 size={14}/></button>}
        </div>;
      })}
    </div>
    <button className="mf-create-map" onClick={onNewDoc}><Plus size={15}/>{msg('new-template')}</button>
  </div>;
};
