import assert from 'node:assert/strict';
import { createConnectionCuller, createNodeCuller, cullViewportNodes } from '../src/core/layout/viewportCull';
import { indexNodeText, resolveSearchIndex } from '../src/core/layout/nodeSearch';
import type { ConnectionCurve, LayoutNode, MindMapNode } from '../src/core/model/types';

import { expandAncestors, replaceAllNodeText, replaceNodeText, cloneTree } from '../src/core/model/treeOps';
import { HistoryManager } from '../src/core/history/historyManager';

const nodes = Array.from({ length: 10003 }, (_, i) => ({
  id: String(i), x: (i % 100) * 180 - 400, y: Math.floor(i / 100) * 65,
  width: i % 3 === 1 ? 120 : 160, height: 42,
})) as LayoutNode[];
const query = createNodeCuller(nodes);
assert.equal(query(null), nodes);
const pinnedIds = new Set(['0', '10002', 'absent']);
for (let step = 0; step < 80; step++) {
  const bounds = {minX: step * 110, minY: step * 85, maxX: step * 110 + 1250, maxY: step * 85 + 680};
  assert.deepEqual(query(bounds, pinnedIds), cullViewportNodes(nodes, bounds, { pinnedIds }));
}
const pinned = new Set(nodes.slice(0, 1500).map(n => n.id));
const bounds = { minX: -1, minY: 0, maxX: 0, maxY: 0 };
assert.deepEqual(query(bounds, pinned), cullViewportNodes(nodes, bounds, { pinnedIds: pinned }));
let root: MindMapNode = {id:'end',text:'Topic', note:'Sample', tags:['Raman'], children:[]};
for (let i = 0; i < 12000; i++) root = {id:String(i), text:i===2?'Raman':'other',children:[root]};
const search = indexNodeText(root);
assert.deepEqual(search('RAMAN'), ['2','end']);
assert.deepEqual(search('ampl'), ['end']);
assert.deepEqual(search('TopicSample'), []);
assert.deepEqual(search('  '), []);
assert.deepEqual(indexNodeText({...root, children:[]})('Raman'), []);
console.log('Large map visibility and deep search passed');
const damaged = nodes.map((node, i) => i === 2 ? { ...node, x: NaN } : node);
const rect = {minX: -400, maxX: 180, minY: 0, maxY: 85};
const queryDamaged = createNodeCuller(damaged);
assert.deepEqual(queryDamaged(rect), cullViewportNodes(damaged, rect));
assert.ok(queryDamaged(rect, new Set(['2'])).includes(damaged[2]));
const edges = nodes.slice(1).map((to, i) => ({fromId: nodes[i].id, toId: to.id})) as ConnectionCurve[];
const queryEdges = createConnectionCuller(edges, damaged);
assert.equal(queryEdges(null), edges);
for (const box of [rect, {minX: 0, minY: 100, maxX: 740, maxY: 800}, {minX:-300, minY:6450,maxX:18000,maxY:6600}]) {
  const expected = edges.filter((_, i) => {
    const a = damaged[i], b = damaged[i+1];
    return Math.max(a.x+a.width, b.x+b.width) >= box.minX && Math.min(a.x,b.x) <= box.maxX &&
      Math.max(a.y+a.height,b.y+b.height) >= box.minY && Math.min(a.y,b.y) <= box.maxY;
  });
  assert.deepEqual(queryEdges(box), expected);
}


const evidence = { uri: 'zotero://open-pdf/library/items/ABCDE', text: 'MoS2 original', comment: 'review', page: '3' };
const annotated: MindMapNode = { id: 'p', text: 'outer', children: [
  { id: 'a', text: 'Raman MoS2', note: 'strain', evidence, children: [] },
  { id: 'b', text: 'Other', tags: ['Raman'], children: [] },
]};
const scan = indexNodeText(annotated);
for (const q of ['R', 'ra', 'rAm', 'raman', 'raman m', 'raman mx', 'raman mxy', 'raman', 'strain', '', 'Raman']) {
  assert.deepEqual(scan(q), indexNodeText(annotated)(q));
}
const match = scan('Raman');
match.pop();
assert.deepEqual(scan('RAMAN'), ['a', 'b'], 'a consumer cannot change cached results');
const history = new HistoryManager();
history.push({root: annotated, relationships: []});
const duplicate = cloneTree(annotated, true);
assert.notEqual(duplicate.children[0].id, annotated.children[0].id);
duplicate.children[0].evidence!.text = 'copy edit';
assert.equal(evidence.text, 'MoS2 original', 'copy edits do not modify source evidence');
evidence.comment = 'changed';
const undone = history.undo({root: annotated, relationships: []})!;
assert.equal(undone.root.children[0].evidence!.comment, 'review', 'undo keeps the original annotation');
evidence.comment = 'next edit';
assert.equal(history.redo(undone)!.root.children[0].evidence!.comment, 'changed', 'redo snapshot is independent');
const changed = replaceAllNodeText(annotated, 'raman', '$&');
assert.equal(changed.count, 1);
assert.equal(changed.newRoot.children[0].text, '$& MoS2');
assert.equal(changed.newRoot.children[1], annotated.children[1], 'skip unchanged branches');
assert.equal(annotated.children[0].text, 'Raman MoS2');
assert.equal(replaceAllNodeText(annotated, 'absent', 'new').newRoot, annotated);
assert.equal(replaceNodeText(annotated, 'b', 'Raman', 'new'), annotated, 'tag-only matches leave the document intact');
assert.equal(replaceNodeText(annotated, 'a', 'MoS2', 'new').children[0].evidence!.text, 'MoS2 original');
const folded = { ...root, isExpanded: false };
const revealed = expandAncestors(folded, 'end');
assert.equal(revealed.isExpanded, true);
assert.equal(expandAncestors(revealed, 'end'), revealed);
assert.equal(replaceAllNodeText(folded, 'Sample', 'example').count, 1);
assert.deepEqual(indexNodeText(replaceNodeText(folded, 'end', 'Sample', 'example'))('example'), ['end']);
console.log('Search navigation, incremental matching, replace and evidence isolation passed');

// A jump may open a folded parent. Rebuilding results must not send the next match back to #1.
const cursor = { query: 'raman', id: 'b', index: 1 };
assert.equal(resolveSearchIndex(cursor, 'raman', ['a', 'b', 'c']), 1);
assert.equal(resolveSearchIndex(cursor, 'raman', ['x', 'a', 'b', 'c']), 2);
assert.equal(resolveSearchIndex(cursor, 'raman', ['a', 'c']), 1, 'replacing #2 selects its successor');
assert.equal(resolveSearchIndex(cursor, 'raman', ['a']), 0, 'removing the last result wraps');
assert.equal(resolveSearchIndex(cursor, 'strain', ['x', 'b']), 0);
assert.equal(resolveSearchIndex(cursor, 'raman', []), 0);
