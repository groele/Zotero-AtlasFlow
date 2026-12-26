import type { ConnectionCurve, LayoutNode, ViewportTransform } from '../model/types';

export interface WorldViewportBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function computeWorldViewport(
  viewport: ViewportTransform,
  containerWidth: number,
  containerHeight: number,
  overscanPx = 400
): WorldViewportBounds | null {
  if (!Number.isFinite(containerWidth) || !Number.isFinite(containerHeight) ||
      containerWidth <= 0 || containerHeight <= 0 ||
      !Number.isFinite(viewport.x) || !Number.isFinite(viewport.y) ||
      !Number.isFinite(viewport.scale) || viewport.scale <= 0) {
    return null;
  }
  const pad = overscanPx / viewport.scale;
  return {
    minX: -viewport.x / viewport.scale - pad,
    maxX: (containerWidth - viewport.x) / viewport.scale + pad,
    minY: -viewport.y / viewport.scale - pad,
    maxY: (containerHeight - viewport.y) / viewport.scale + pad,
  };
}

function rectsIntersect(
  ax1: number, ay1: number, ax2: number, ay2: number,
  b: WorldViewportBounds
): boolean {
  return ax2 >= b.minX && ax1 <= b.maxX && ay2 >= b.minY && ay1 <= b.maxY;
}

export function cullViewportNodes(
  nodes: LayoutNode[],
  worldBounds: WorldViewportBounds | null,
  options: { threshold?: number; pinnedIds?: Set<string> } = {}
): LayoutNode[] {
  const threshold = options.threshold ?? 120;
  if (!worldBounds || nodes.length <= threshold) return nodes;
  const pinned = options.pinnedIds;
  return nodes.filter((n) =>
    Boolean(pinned?.has(n.id)) ||
    rectsIntersect(n.x, n.y, n.x + n.width, n.y + n.height, worldBounds)
  );
}

const blockSize = 32;

function blockBounds(count: number, read: (i: number) => WorldViewportBounds) {
  const blocks: WorldViewportBounds[] = [];
  for (let start = 0; start < count; start += blockSize) {
    const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (let i = start; i < Math.min(start + blockSize, count); i++) {
      const r = read(i);
      // A malformed coordinate must not poison the bounding box of its neighbours.
      if (Number.isNaN(r.minX) || Number.isNaN(r.minY) || Number.isNaN(r.maxX) || Number.isNaN(r.maxY)) continue;
      box.minX = Math.min(box.minX, r.minX);
      box.minY = Math.min(box.minY, r.minY);
      box.maxX = Math.max(box.maxX, r.maxX);
      box.maxY = Math.max(box.maxY, r.maxY);
    }
    blocks.push(box);
  }
  return blocks;
}

// This index belongs to one layout. Panning and zooming only change the query
// rectangle, so avoid rebuilding the node lookup and all edge bounds per frame.
export function createConnectionCuller(
  connections: ConnectionCurve[],
  nodes: LayoutNode[],
  threshold = 120
): (bounds: WorldViewportBounds | null) => ConnectionCurve[] {
  if (nodes.length <= threshold || !connections.length) return () => connections;
  const byId = new Map<string, LayoutNode>();
  for (const n of nodes) byId.set(n.id, n);
  const edges: (WorldViewportBounds & { connection: ConnectionCurve })[] = [];
  for (const conn of connections) {
    const from = byId.get(conn.fromId);
    const to = byId.get(conn.toId);
    if (!from || !to) continue;
    edges.push({
      connection: conn,
      minX: Math.min(from.x, to.x), minY: Math.min(from.y, to.y),
      maxX: Math.max(from.x + from.width, to.x + to.width),
      maxY: Math.max(from.y + from.height, to.y + to.height),
    });
  }
  const blocks = edges.length >= 512 ? blockBounds(edges.length, i => edges[i]) : null;
  return bounds => {
    if (!bounds) return connections;
    const visible: ConnectionCurve[] = [];
    for (let start = 0; start < edges.length; start += blockSize) {
      const box = blocks?.[start / blockSize];
      if (box && !rectsIntersect(box.minX, box.minY, box.maxX, box.maxY, bounds)) continue;
      const end = Math.min(start + blockSize, edges.length);
      for (let i = start; i < end; i++) {
        const edge = edges[i];
        if (rectsIntersect(edge.minX, edge.minY, edge.maxX, edge.maxY, bounds)) visible.push(edge.connection);
      }
    }
    return visible;
  };
}

export function cullViewportConnections(
  connections: ConnectionCurve[],
  nodes: LayoutNode[],
  worldBounds: WorldViewportBounds | null,
  threshold = 120
): ConnectionCurve[] {
  if (!worldBounds) return connections;
  return createConnectionCuller(connections, nodes, threshold)(worldBounds);
}

/** Most layouts place siblings next to each other. Skip whole offscreen runs
 * without changing paint order or dropping selected and edited nodes. */
export function createNodeCuller(nodes: LayoutNode[]) {
  if (nodes.length < 512) {
    return (bounds: WorldViewportBounds | null, pinnedIds?: Set<string>) =>
      cullViewportNodes(nodes, bounds, { pinnedIds });
  }
  const blockForId = new Map<string, number>();
  const blocks = blockBounds(nodes.length, i => {
    const n = nodes[i];
    blockForId.set(n.id, Math.floor(i / blockSize));
    return { minX: n.x, minY: n.y, maxX: n.x + n.width, maxY: n.y + n.height };
  });
  return (bounds: WorldViewportBounds | null, pinnedIds?: Set<string>) => {
    if (!bounds) return nodes;
    if ((pinnedIds && pinnedIds.size > blocks.length) || blockForId.size !== nodes.length)
      return cullViewportNodes(nodes, bounds, { pinnedIds });
    const pinned = new Set<number>();
    pinnedIds?.forEach(id => {
      const index = blockForId.get(id);
      if (index !== undefined) pinned.add(index);
    });
    const visible: LayoutNode[] = [];
    for (let b = 0; b < blocks.length; b++) {
      const box = blocks[b];
      if (!pinned.has(b) && !rectsIntersect(box.minX, box.minY, box.maxX, box.maxY, bounds)) continue;
      const end = Math.min((b + 1) * blockSize, nodes.length);
      for (let i = b * blockSize; i < end; i++) {
        const n = nodes[i];
        if (pinnedIds?.has(n.id) || rectsIntersect(n.x, n.y, n.x + n.width, n.y + n.height, bounds)) visible.push(n);
      }
    }
    return visible;
  };
}
