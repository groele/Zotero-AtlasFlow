import assert from 'node:assert/strict';
import { createConnectionCuller, createNodeCuller, cullViewportNodes } from '../src/core/layout/viewportCull';
import { indexNodeText } from '../src/core/layout/nodeSearch';
import type { ConnectionCurve, LayoutNode, MindMapNode } from '../src/core/model/types';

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
