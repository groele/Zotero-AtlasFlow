import { useState } from 'react';
import { BookOpen, FolderOpen, FileText, LocateFixed, Plus, Search, Trash2 } from 'lucide-react';
import { locateItemInZotero } from '../../services/zotero/zoteroBridge';
import { msg } from '../../services/projects/messages';
import { isProject } from '../../services/projects/project';
import type { DocumentSummary } from '../../services/storage/storageService';
import { formatDate } from './LeftWorkbenchUtils';
import type { LeftWorkbenchGroupProps } from './LeftWorkbenchTypes';

const filters=['all','library','project','free'] as const;
const kind=(d:DocumentSummary)=>isProject(d.id)?'project':d.zoteroItemKey?'library':'free';

export const LeftWorkbenchDocs = ({ctx}:LeftWorkbenchGroupProps) => {
  const { activeTab, onNewDoc, docSearch, setDocSearch, docList, currentDoc, onSelectDoc, handleDeleteDoc }=ctx;
  const [filter,setFilter]=useState<typeof filters[number]>('all');
  if(activeTab!=='docs')return null;
  const query=docSearch.toLocaleLowerCase().trim();
  const matches=docList.filter(d=>(filter==='all'||kind(d)===filter) &&
    [d.title,d.zoteroItemTitle].some(text=>text?.toLocaleLowerCase().includes(query)));
  return <div className="af-library">
    <div className="af-filters">
      {filters.map(key=><button key={key} aria-pressed={filter===key}
        onClick={()=>setFilter(key)}>{msg(key+'-docs')}</button>)}
    </div>
    <div className="af-find"><Search size={14}/><input value={docSearch} type="search"
      onChange={e=>setDocSearch(e.target.value)} aria-label={msg('filter-hint')} placeholder={msg('filter-hint')}/></div>
    <div className="af-list">
      {matches.length===0&&<p>{msg('empty-filter')}</p>}
      {matches.map(d=>{
        const Icon=kind(d)==='project' ? FolderOpen : d.zoteroItemKey ? BookOpen : FileText;
        return <div className="af-entry" key={d.id} data-document={d.id===currentDoc.id?'active':'idle'}>
          <button className="af-main" aria-current={d.id===currentDoc.id?'page':undefined}
            title={d.title} onClick={()=>onSelectDoc(d.id)}>
            <Icon size={16}/><span><b>{d.title}</b><small>{msg(kind(d)+'-docs')} · {formatDate(d.updatedAt)}</small></span>
          </button>
          {d.zoteroItemKey&&<button title={msg('source-link')} aria-label={msg('source-link')}
            onClick={()=>void locateItemInZotero(d.zoteroItemKey!,d.zoteroItemTitle)}><LocateFixed size={14}/></button>}
          {docList.length>1&&d.id!==currentDoc.id&&<button className="af-delete" title={msg('delete-map')}
            aria-label={msg('delete-map')+' '+d.title} onClick={e=>handleDeleteDoc(d.id,e)}><Trash2 size={14}/></button>}
        </div>;
      })}
    </div>
    <button className="mf-create-map" onClick={onNewDoc}><Plus size={15}/>{msg('new-template')}</button>
  </div>;
};
