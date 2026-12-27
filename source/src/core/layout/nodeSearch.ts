import type { MindMapNode } from '../model/types';

/** Reuse normalized strings across queries. Preserve preorder, including collapsed children. */
export function indexNodeText(root: MindMapNode) {
  const stack = [root];
  const rows: { id: string; fields: string[] }[] = [];
  while (stack.length) {
    const node = stack.pop()!;
    const fields = [node.text, node.note || '', ...(node.tags || [])].map(value => value.toLowerCase());
    rows.push({ id: node.id, fields });
    for (let i = (node.children?.length ?? 0) - 1; i >= 0; i--) stack.push(node.children[i]);
  }
  // Only retain the latest successful or empty selection. A narrower literal can
  // only occur in rows matching the previous one. Deletion and edits start fresh.
  let previous = '';
  let candidates = rows;
  return (query: string) => {
    const key = query.toLowerCase();
    if (!key.trim()) {
      previous = '';
      candidates = rows;
      return [];
    }
    if (key !== previous) {
      const source = previous && key.includes(previous) ? candidates : rows;
      candidates = source.filter(row => row.fields.some(field => field.includes(key)));
      previous = key;
    }
    return candidates.map(row => row.id);
  };
}

export interface SearchCursor {
  query: string;
  id: string;
  index: number;
}

/** Retain the selected match through tree edits, then prefer the following match after replacement. */
export function resolveSearchIndex(cursor: SearchCursor | null, query: string, ids: readonly string[]) {
  if (!cursor || query !== cursor.query || !ids.length) return 0;
  if (ids[cursor.index] === cursor.id) return cursor.index;
  const retained = ids.indexOf(cursor.id);
  if (retained !== -1) return retained;
  return cursor.index < ids.length ? cursor.index : 0;
}
