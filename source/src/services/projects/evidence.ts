import type { Evidence } from '../../core/model/types';
import { annotationLink } from '../zotero/zoteroItemExtractor';
import { getZoteroInstance } from '../zotero/zoteroEnvironment';

export function checkEvidence(snapshot: Evidence, z = getZoteroInstance()) {
  try {
    const match = /^zotero:\/\/open-pdf\/(library|groups\/(\d+))\/items\/([a-z0-9]+)\?/i.exec(snapshot.uri);
    const key = new URL(snapshot.uri).searchParams.get('annotation');
    if (!match || !key || !z?.Items) return {state:'unavailable'} as const;
    const library = match[2] ? z.Groups.getLibraryIDFromGroupID(Number(match[2])) : z.Libraries.userLibraryID;
    if (!library) return {state:'unavailable'} as const;
    const pdf = z.Items.getByLibraryAndKey(library,match[3]);
    const item = z.Items.getByLibraryAndKey(library,key);
    if (pdf?.deleted || item?.deleted || pdf === false || item === false) return {state:'missing'} as const;
    if (!item || !pdf || item.parentItemID !== pdf.id || !item.isAnnotation?.()) return {state:'unavailable'} as const;
    const next = {uri:annotationLink(pdf,item,z) || snapshot.uri, text:item.annotationText || '',
      comment:item.annotationComment || '', page:item.annotationPageLabel || ''};
    const changed = (Object.keys(next) as (keyof Evidence)[]).some(k=>snapshot[k]!==next[k]);
    return changed ? {state:'changed',next} as const : {state:'current'} as const;
  } catch { return {state:'unavailable'} as const; }
}
