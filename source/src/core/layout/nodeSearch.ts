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
  return (query: string) => {
    const key = query.toLowerCase();
    const ids: string[] = [];
    if (key.trim()) {
      for (const row of rows) {
        for (const field of row.fields) {
          if (field.includes(key)) { ids.push(row.id); break; }
        }
      }
    }
    return ids;
  };
}
