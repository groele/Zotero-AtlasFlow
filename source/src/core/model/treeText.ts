import type { MindMapNode } from './types';

interface PathStep {
  node: MindMapNode;
  index: number;
}

// Scan each edge at most once, retaining only the current ancestor chain.
function findPath(root: MindMapNode, targetId: string): PathStep[] | null {
  const path = [{ node: root, index: -1 }];
  while (path.length) {
    const frame = path[path.length - 1];
    if (frame.index === -1 && frame.node.id === targetId) return path;
    if (++frame.index < frame.node.children.length) {
      path.push({ node: frame.node.children[frame.index], index: -1 });
    } else {
      path.pop();
    }
  }
  return null;
}

function rebuildPath(path: PathStep[], result: MindMapNode, reveal = false): MindMapNode {
  for (let i = path.length - 2; i >= 0; i--) {
    const { node, index } = path[i];
    if (node.children[index] === result && (!reveal || node.isExpanded !== false)) {
      result = node;
      continue;
    }
    const children = node.children.slice();
    children[index] = result;
    result = reveal ? { ...node, isExpanded: true, children } : { ...node, children };
  }
  return result;
}

function literalPattern(query: string): RegExp {
  return new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
}

function replaceFields(node: MindMapNode, pattern: RegExp, replacement: string) {
  let count = 0;
  const substitute = () => { count++; return replacement; };
  const text = node.text.replace(pattern, substitute);
  const note = node.note?.replace(pattern, substitute);
  if (text === node.text && note === node.note) return { node, count: 0 };
  return { node: note === undefined ? { ...node, text } : { ...node, text, note }, count };
}

export function replaceNodeTextWithCount(root: MindMapNode, targetId: string, fromText: string, toText: string) {
  const path = fromText ? findPath(root, targetId) : null;
  if (!path) return { newRoot: root, count: 0 };
  const { node, count } = replaceFields(path[path.length - 1].node, literalPattern(fromText), toText);
  return { newRoot: count ? rebuildPath(path, node) : root, count };
}

export function replaceNodeText(root: MindMapNode, targetId: string, fromText: string, toText: string): MindMapNode {
  return replaceNodeTextWithCount(root, targetId, fromText, toText).newRoot;
}

// Copy only edited paths. Tags, annotations and their source URIs are never replacement targets.
export function replaceAllNodeText(root: MindMapNode, fromText: string, toText: string) {
  if (!fromText) return { newRoot: root, count: 0 };
  const pattern = literalPattern(fromText);
  let count = 0;
  const stack: (PathStep & { editedChildren?: MindMapNode[] })[] = [{ node: root, index: -1 }];
  while (stack.length) {
    const frame = stack[stack.length - 1];
    if (++frame.index < frame.node.children.length) {
      stack.push({ node: frame.node.children[frame.index], index: -1 });
      continue;
    }
    stack.pop();
    const edit = replaceFields(frame.node, pattern, toText);
    count += edit.count;
    const node = frame.editedChildren ? { ...edit.node, children: frame.editedChildren } : edit.node;
    if (!stack.length) return { newRoot: node, count };
    if (node !== frame.node) {
      const parent = stack[stack.length - 1];
      parent.editedChildren ??= parent.node.children.slice();
      parent.editedChildren[parent.index] = node;
    }
  }
  return { newRoot: root, count: 0 };
}

export function replaceLiteral(text: string, query: string, replacement: string): { text: string; count: number } {
  if (!query) return { text, count: 0 };
  let count = 0;
  return { text: text.replace(literalPattern(query), () => { count++; return replacement; }), count };
}

// Reveal a search/link target while preserving the target's own fold state.
export function revealNode(root: MindMapNode, id: string): MindMapNode | null {
  const path = findPath(root, id);
  return path ? rebuildPath(path, path[path.length - 1].node, true) : null;
}

export function expandAncestors(root: MindMapNode, id: string): MindMapNode {
  return revealNode(root, id) ?? root;
}
