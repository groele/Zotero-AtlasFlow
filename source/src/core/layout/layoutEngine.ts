import { MindMapNode, LayoutNode, ConnectionCurve, LayoutType, ThemeColors } from '../model/types';
import { isSafeNodeImage } from '../model/nodeImage';
import { measureNodeWithLines } from './layoutMetrics';
import { computeMindmapLayout } from './layoutMindmap';
import { computeLogicRightLayout, computeOrgDownLayout } from './layoutStructured';

export { measureNode, measureNodeWithLines, wrapReadingText } from './layoutMetrics';

interface LayoutResult {
  nodes: LayoutNode[];
  connections: ConnectionCurve[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface LayoutOptions {
  rainbowBranches?: boolean;
  curveStyle?: 'bezier' | 'straight' | 'rounded';
}

export const RAINBOW_BRANCH_COLORS = [
  '#3b82f6', // 经典蓝
  '#10b981', // 翡翠绿
  '#f59e0b', // 暖琥珀
  '#ec4899', // 霓虹粉
  '#8b5cf6', // 优雅紫
  '#06b6d4', // 清透青
  '#f97316', // 活力橙
  '#14b8a6', // 松柏青
  '#e11d48', // 胭脂红
  '#6366f1', // 靛青蓝
];

export function computeLayout(
  root: MindMapNode,
  layoutType: LayoutType,
  theme: ThemeColors,
  options?: LayoutOptions
): LayoutResult {
  const nodes: LayoutNode[] = [];
  const connections: ConnectionCurve[] = [];
  const reading = theme.id === 'paper-reading';
  const curveStyle = reading ? 'rounded' : options?.curveStyle || 'bezier';
  const research = theme.id === 'research';
  const branchColors = research && options?.rainbowBranches === false
    ? [theme.rootBg] : !reading && !research && options?.rainbowBranches ? RAINBOW_BRANCH_COLORS : theme.branchColors;

  switch (layoutType) {
    case 'mindmap':
      computeMindmapLayout(root, theme, nodes, connections, branchColors, curveStyle);
      break;
    case 'logic-right':
      computeLogicRightLayout(root, theme, nodes, connections, branchColors, curveStyle);
      break;
    case 'org-down':
      computeOrgDownLayout(root, theme, nodes, connections, branchColors, curveStyle);
      break;
  }

  for (const n of nodes) {
    if (!isSafeNodeImage(n.node.image)) {
      const measured = measureNodeWithLines(n.node, n.level, reading);
      if (measured.lines && (reading || measured.lines.length > 1)) n.textLines = measured.lines;
    }
    n.readingStyle = reading;
    n.researchStyle = research;
    if (research && n.level === 1 && n.shape !== 'underline' && !n.node.textColor && /^#[0-9a-f]{6}$/i.test(n.color)) {
      // Use the same opaque tint for the canvas, thumbnails and all export formats.
      const channel = (offset:number) => parseInt(n.color.slice(offset,offset+2),16);
      const blend = (weight:number, base:number) => '#' + [1,3,5].map(i =>
        Math.round(channel(i) * weight + base * (1 - weight)).toString(16).padStart(2,'0')).join('');
      n.bgColor = blend(.12,255);
      n.textColor = blend(.51,21);
      n.borderColor = blend(.78,255);
    }
    if (reading) {
      n.bgColor = n.level === 0 ? theme.rootBg : n.level === 1 ? '#e2efea' : 'transparent';
      n.borderColor = n.level === 1 ? '#c7ded6' : 'transparent';
    }
  }
  if (reading) {
    connections.forEach(connection => { connection.strokeWidth = 1; });
  }
  // Calculate overall bounds
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.x + n.width > maxX) maxX = n.x + n.width;
    if (n.y < minY) minY = n.y;
    if (n.y + n.height > maxY) maxY = n.y + n.height;
  }

  if (nodes.length === 0) {
    minX = -100; maxX = 100; minY = -50; maxY = 50;
  }

  return {
    nodes,
    connections,
    bounds: { minX, maxX, minY, maxY }
  };
}
