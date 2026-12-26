import { MindMapNode, LayoutNode, ConnectionCurve, ThemeColors, NodeShape } from '../model/types';
import { isSafeNodeImage } from '../model/nodeImage';
import { measureNode } from './layoutMetrics';

export interface MeasuredBranch {
  node: MindMapNode;
  width: number;
  height: number;
  span: number;
  children: MeasuredBranch[];
}

// Measure each visible subtree once, bottom up. Keep the result local to this
// layout so edits, collapse state and theme changes never reuse an old span.
export function measureBranches(
  nodes: MindMapNode[], level: number, reading: boolean, axis: 'height' | 'width', gap: number
): MeasuredBranch[] {
  return nodes.map(node => {
    const dimensions = measureNode(node, level, reading);
    const children = node.isExpanded !== false && node.children?.length
      ? measureBranches(node.children, level + 1, reading, axis, gap) : [];
    let extent = 0;
    for (const child of children) {
      if (extent) extent += gap;
      extent += child.span;
    }
    return { node, ...dimensions, span: Math.max(dimensions[axis], extent), children };
  });
}

// Recursively place horizontal subtree
export function layoutSubtree(
  parentNode: LayoutNode,
  children: MindMapNode[],
  side: 'left' | 'right',
  level: number,
  theme: ThemeColors,
  outNodes: LayoutNode[],
  outConnections: ConnectionCurve[],
  branchColorOffset = 0,
  branchColors: string[] = theme.branchColors,
  curveStyle: 'bezier' | 'straight' | 'rounded' = 'bezier'
) {
  const reading = theme.id === 'paper-reading';
  const childGap = reading ? 12 : 16;
  const branches = measureBranches(children, level, reading, 'height', childGap);
  placeBranches(parentNode, branches, level);

  function placeBranches(parentNode: LayoutNode, children: MeasuredBranch[], level: number) {
    const levelXGap = reading ? (level === 1 ? 88 : 48) : 64;
    const totalHeight = children.reduce((sum, c) => sum + c.span, 0) + (children.length - 1) * childGap;

    const parentCenterY = parentNode.y + parentNode.height / 2;
    let currentY = parentCenterY - totalHeight / 2;

    children.forEach((childDim, index) => {
      const { node: child, span: subHeight } = childDim;

      // Color: level 1 gets new color; subsequent levels inherit parent color
      const branchColor = level === 1
        ? branchColors[(branchColorOffset + index) % branchColors.length]
        : parentNode.color;

      let childX = 0;
      if (side === 'right') {
        childX = parentNode.x + parentNode.width + levelXGap;
      } else {
        childX = parentNode.x - levelXGap - childDim.width;
      }

      const childY = currentY + (subHeight - childDim.height) / 2;

      const childShape: NodeShape = child.shape || (isSafeNodeImage(child.image) || level === 1 ? 'rounded' : 'underline');

      const layoutChild: LayoutNode = {
        id: child.id,
        node: child,
        x: childX,
        y: childY,
        width: childDim.width,
        height: childDim.height,
        level,
        side,
        color: child.color || branchColor,
        textColor: child.textColor || theme.nodeText,
        bgColor: theme.nodeBg,
        borderColor: child.color || branchColor,
        shape: childShape,
        children: [],
        parent: parentNode
      };

      parentNode.children.push(layoutChild);
      outNodes.push(layoutChild);

      // Build connection line
      const curve = createHorizontalCurve(parentNode, layoutChild, side, child.color || branchColor, curveStyle);
      outConnections.push(curve);

      // Recurse for deeper children
      if (childDim.children.length) placeBranches(layoutChild, childDim.children, level + 1);

      currentY += subHeight + childGap;
    });
  }
}

function createHorizontalCurve(
  from: LayoutNode,
  to: LayoutNode,
  side: 'left' | 'right',
  color: string,
  curveStyle: 'bezier' | 'straight' | 'rounded' = 'bezier'
): ConnectionCurve {
  let x1 = 0, y1 = 0, x2 = 0, y2 = 0;

  if (side === 'right') {
    x1 = from.x + from.width;
    y1 = from.y + from.height / 2;
    x2 = to.x;
    y2 = to.y + to.height / 2;
  } else {
    x1 = from.x;
    y1 = from.y + from.height / 2;
    x2 = to.x + to.width;
    y2 = to.y + to.height / 2;
  }

  let path = '';
  if (curveStyle === 'straight') {
    path = `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  } else if (curveStyle === 'rounded') {
    const midX = (x1 + x2) / 2;
    const radius = Math.min(5, Math.abs(y2 - y1) / 2);
    const signY = Math.sign(y2 - y1), signX = Math.sign(x2 - x1);
    path = `M ${x1.toFixed(1)} ${y1.toFixed(1)} H ${midX.toFixed(1)} V ${(y2 - signY * radius).toFixed(1)} Q ${midX.toFixed(1)} ${y2.toFixed(1)} ${(midX + signX * radius).toFixed(1)} ${y2.toFixed(1)} H ${x2.toFixed(1)}`;
  } else {
    // bezier
    const dx = x2 - x1;
    const cp1x = x1 + dx * 0.45;
    const cp1y = y1;
    const cp2x = x1 + dx * 0.55;
    const cp2y = y2;
    path = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }

  return {
    id: `conn_${from.id}_${to.id}`,
    fromId: from.id,
    toId: to.id,
    path,
    color,
    strokeWidth: Math.max(1.5, 3.2 - to.level * 0.5)
  };
}
