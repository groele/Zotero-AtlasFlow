import { createBlankDocument } from '../../core/model/sampleData';
import { generateId } from '../../core/model/treeOps';
import type { MindMapDocument, MindMapNode } from '../../core/model/types';
import type { DocumentSummary } from '../storage/storageHelpers';

export const isProject = (id: string) => /^topic_[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);
export const managed = (doc: MindMapDocument) =>
  (isProject(doc.id) || /^research_[a-z0-9-]+$/i.test(doc.id)) &&
  doc.metadata?.projectArchive === true && doc.metadata.autoSyncToZotero !== false && !doc.metadata.aiDraft &&
  (!doc.metadata.zoteroItemKey || doc.metadata.mindflowUnlinkedContainer);

export function createResearchDocument(title: string, project = false): MindMapDocument {
  if (!title.trim()) throw new Error('请输入名称');
  const doc = createBlankDocument(title.trim());
  doc.id = (project ? 'topic_' : 'research_') + crypto.randomUUID();
  doc.themeId = 'research';
  doc.root.text = doc.title;
  doc.metadata = { projectArchive: true, mindflowUnlinkedContainer: true };
  return doc;
}

export function members(doc: MindMapDocument): string[] {
  return [...new Set(outline(doc.root).flatMap(({node:n}) => n.internalLink && n.projectMember===true
    ? [n.internalLink.documentId] : []))];
}

export function linkMaps(project: MindMapDocument, maps: Pick<DocumentSummary,'id'|'title'>[], remove = false) {
  const ids = new Set(members(project));
  const selected = new Map(maps.map(m => [m.id,m.title]));
  if (remove) {
    const unlink=(node:MindMapNode):MindMapNode=>{
      const children=node.children.flatMap(child=>{
        if (child.projectMember && child.internalLink && selected.has(child.internalLink.documentId)) {
          // Preserve notes and branches the researcher has added to a link.
          if (!child.children.length && !child.note && !child.image && !child.evidence && !child.tags?.length &&
              !child.task && !child.icons?.length && !project.relationships?.some(r=>r.fromId===child.id||r.toId===child.id)) return [];
          return [unlink({...child,projectMember:undefined,internalLink:undefined})];
        }
        return [unlink(child)];
      });
      return {...node,children};
    };
    return [...selected.keys()].some(id=>ids.has(id)) ? {...project,root:unlink(project.root)} : project;
  }
  const children = [...project.root.children];
  for (const [id,text] of selected) {
    if (ids.has(id) || isProject(id)) continue;
    children.push({ id: generateId(), text, internalLink:{ documentId:id }, projectMember:true,
      color:'#317a72', children:[] });
  }
  return children.length === project.root.children.length ? project : { ...project, root:{...project.root, children} };
}

export function outline(root: MindMapNode) {
  const rows: {node:MindMapNode; depth:number}[] = [];
  function visit(node:MindMapNode,depth:number) {
    rows.push({node,depth});
    node.children.forEach(c=>visit(c,depth+1));
  }
  visit(root,0);
  return rows;
}
