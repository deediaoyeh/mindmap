import { getAttachedChildren } from './topicTree';
import type {
  LayoutDirection,
  LayoutEdge,
  LayoutResult,
  NodeSide,
  PositionedNode,
  Topic,
} from './types';

export interface LayoutOptions {
  horizontalGap?: number;
  verticalGap?: number;
}

const DEFAULT_H_GAP = 56;
const DEFAULT_V_GAP = 18;

/**
 * Estimates visual width of a string, treating CJK / full-width characters as ~1.8x ASCII.
 */
function estimateTextWidth(text: string, fontSize: number): number {
  const safeText = text.trim().length > 0 ? text : ' ';
  let units = 0;
  for (const ch of safeText) {
    const code = ch.codePointAt(0) ?? 0;
    const isWide =
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0xff00 && code <= 0xffef);
    units += isWide ? 1.05 : 0.58;
  }
  return Math.ceil(units * fontSize);
}

export function measureTopicSize(
  topic: Topic,
  depth: number,
): { width: number; height: number } {
  const fontSize = depth === 0 ? 17 : depth === 1 ? 14 : 13;
  const extraWidth =
    (topic.todo ? 20 : 0) +
    (topic.marker ? 22 : 0) +
    (topic.sticker ? 22 : 0) +
    (topic.illustration ? 22 : 0);
  const padX = (depth === 0 ? 44 : depth === 1 ? 32 : 24) + extraWidth;
  const height = depth === 0 ? 48 : depth === 1 ? 38 : 32;
  const minWidth = depth === 0 ? 120 : 84;
  const maxWidth = 340;
  const textWidth = estimateTextWidth(topic.title, fontSize);
  const width = Math.min(maxWidth, Math.max(minWidth, textWidth + padX));
  return { width, height };
}

interface MeasuredTree {
  topic: Topic;
  depth: number;
  width: number;
  height: number;
  subtreeHeight: number;
  subtreeWidth: number;
  children: MeasuredTree[];
}

function buildMeasuredTree(
  topic: Topic,
  depth: number,
  hGap: number,
  vGap: number,
): MeasuredTree {
  const { width, height } = measureTopicSize(topic, depth);
  const rawChildren = topic.collapsed ? [] : getAttachedChildren(topic);
  const children = rawChildren.map((child) =>
    buildMeasuredTree(child, depth + 1, hGap, vGap),
  );

  if (children.length === 0) {
    return {
      topic,
      depth,
      width,
      height,
      subtreeHeight: height,
      subtreeWidth: width,
      children,
    };
  }

  const childrenTotalHeight =
    children.reduce((sum, c) => sum + c.subtreeHeight, 0) +
    (children.length - 1) * vGap;

  const childrenTotalWidth =
    children.reduce((sum, c) => sum + c.subtreeWidth, 0) +
    (children.length - 1) * Math.round(hGap * 0.65);

  return {
    topic,
    depth,
    width,
    height,
    subtreeHeight: Math.max(height, childrenTotalHeight),
    subtreeWidth: Math.max(width, childrenTotalWidth),
    children,
  };
}

function layoutHorizontalBranch(
  parentNode: PositionedNode,
  children: MeasuredTree[],
  side: 'left' | 'right',
  hGap: number,
  vGap: number,
  nodes: PositionedNode[],
  edges: LayoutEdge[],
  layoutMode: LayoutDirection | 'ortho-right',
  branchStartIndex = 0,
  inheritedBranchIndex?: number,
): void {
  if (children.length === 0) return;

  const totalHeight =
    children.reduce((sum, c) => sum + c.subtreeHeight, 0) +
    (children.length - 1) * vGap;

  const parentCenterY = parentNode.y + parentNode.height / 2;
  let cursorY = parentCenterY - totalHeight / 2;

  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const branchIndex =
      inheritedBranchIndex !== undefined
        ? inheritedBranchIndex
        : branchStartIndex + i;

    const childY = cursorY + (child.subtreeHeight - child.height) / 2;
    const childX =
      side === 'right'
        ? parentNode.x + parentNode.width + hGap
        : parentNode.x - hGap - child.width;

    const childNode: PositionedNode = {
      topic: child.topic,
      parentId: parentNode.topic.id,
      depth: child.depth,
      side,
      branchIndex,
      x: childX,
      y: childY,
      width: child.width,
      height: child.height,
    };

    nodes.push(childNode);

    const fromX =
      side === 'right' ? parentNode.x + parentNode.width : parentNode.x;
    const fromY = parentNode.y + parentNode.height / 2;
    const toX = side === 'right' ? childNode.x : childNode.x + childNode.width;
    const toY = childNode.y + childNode.height / 2;

    edges.push({
      id: `${parentNode.topic.id}->${childNode.topic.id}`,
      fromId: parentNode.topic.id,
      toId: childNode.topic.id,
      fromX,
      fromY,
      toX,
      toY,
      side,
      depth: child.depth,
      branchIndex,
      layoutMode,
    });

    if (child.children.length > 0) {
      layoutHorizontalBranch(
        childNode,
        child.children,
        side,
        hGap,
        vGap,
        nodes,
        edges,
        layoutMode,
        0,
        branchIndex,
      );
    }

    cursorY += child.subtreeHeight + vGap;
  }
}

function layoutOrgChartBranch(
  parentNode: PositionedNode,
  children: MeasuredTree[],
  hGap: number,
  vGap: number,
  nodes: PositionedNode[],
  edges: LayoutEdge[],
  inheritedBranchIndex?: number,
): void {
  if (children.length === 0) return;

  const gapX = Math.round(hGap * 0.65);
  const gapY = vGap * 2.2;
  const totalWidth =
    children.reduce((sum, c) => sum + c.subtreeWidth, 0) +
    (children.length - 1) * gapX;

  const parentCenterX = parentNode.x + parentNode.width / 2;
  let cursorX = parentCenterX - totalWidth / 2;
  const childY = parentNode.y + parentNode.height + gapY;

  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const branchIndex =
      inheritedBranchIndex !== undefined ? inheritedBranchIndex : i;

    const childX = cursorX + (child.subtreeWidth - child.width) / 2;
    const childNode: PositionedNode = {
      topic: child.topic,
      parentId: parentNode.topic.id,
      depth: child.depth,
      side: 'bottom',
      branchIndex,
      x: childX,
      y: childY,
      width: child.width,
      height: child.height,
    };

    nodes.push(childNode);
    edges.push({
      id: `${parentNode.topic.id}->${childNode.topic.id}`,
      fromId: parentNode.topic.id,
      toId: childNode.topic.id,
      fromX: parentNode.x + parentNode.width / 2,
      fromY: parentNode.y + parentNode.height,
      toX: childNode.x + childNode.width / 2,
      toY: childNode.y,
      side: 'bottom',
      depth: child.depth,
      branchIndex,
      layoutMode: 'org-chart',
    });

    if (child.children.length > 0) {
      layoutOrgChartBranch(
        childNode,
        child.children,
        hGap,
        vGap,
        nodes,
        edges,
        branchIndex,
      );
    }

    cursorX += child.subtreeWidth + gapX;
  }
}

function layoutTreeChartBranch(
  parentNode: PositionedNode,
  children: MeasuredTree[],
  vGap: number,
  nodes: PositionedNode[],
  edges: LayoutEdge[],
  startY: number,
  inheritedBranchIndex?: number,
): number {
  let cursorY = startY;
  const indentX = 42;

  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    const branchIndex =
      inheritedBranchIndex !== undefined ? inheritedBranchIndex : i;

    const childX = parentNode.x + indentX;
    const childY = cursorY;

    const childNode: PositionedNode = {
      topic: child.topic,
      parentId: parentNode.topic.id,
      depth: child.depth,
      side: 'right',
      branchIndex,
      x: childX,
      y: childY,
      width: child.width,
      height: child.height,
    };

    nodes.push(childNode);
    edges.push({
      id: `${parentNode.topic.id}->${childNode.topic.id}`,
      fromId: parentNode.topic.id,
      toId: childNode.topic.id,
      fromX: parentNode.x + 18,
      fromY: parentNode.y + parentNode.height,
      toX: childNode.x,
      toY: childNode.y + childNode.height / 2,
      side: 'right',
      depth: child.depth,
      branchIndex,
      layoutMode: 'tree-chart',
    });

    cursorY += child.height + vGap;
    if (child.children.length > 0) {
      cursorY = layoutTreeChartBranch(
        childNode,
        child.children,
        vGap,
        nodes,
        edges,
        cursorY,
        branchIndex,
      );
    }
  }

  return cursorY;
}

function measureHorizontalSpan(tree: MeasuredTree, hGap: number): number {
  if (tree.children.length === 0) return tree.width;
  const maxChildSpan = Math.max(
    ...tree.children.map((c) => measureHorizontalSpan(c, hGap)),
  );
  return tree.width + hGap + maxChildSpan;
}

function layoutTimeline(
  rootNode: PositionedNode,
  milestones: MeasuredTree[],
  hGap: number,
  vGap: number,
  nodes: PositionedNode[],
  edges: LayoutEdge[],
): void {
  let cursorX = rootNode.x + rootNode.width + hGap;
  let prevSpineNode: PositionedNode = rootNode;
  const axisY = 0;
  const subHGap = Math.round(hGap * 0.72);

  for (let i = 0; i < milestones.length; i += 1) {
    const m = milestones[i];
    const isTop = i % 2 === 0;
    const side: 'top' | 'bottom' = isTop ? 'top' : 'bottom';

    // Milestones sit directly on the horizontal main axis (y centered at 0).
    const mNode: PositionedNode = {
      topic: m.topic,
      parentId: rootNode.topic.id,
      depth: m.depth,
      side,
      branchIndex: i,
      x: cursorX,
      y: axisY - m.height / 2,
      width: m.width,
      height: m.height,
    };
    nodes.push(mNode);

    // Straight horizontal spine connecting root -> m1 -> m2 -> ...
    edges.push({
      id: `${prevSpineNode.topic.id}->${mNode.topic.id}`,
      fromId: prevSpineNode.topic.id,
      toId: mNode.topic.id,
      fromX: prevSpineNode.x + prevSpineNode.width,
      fromY: axisY,
      toX: mNode.x,
      toY: axisY,
      side: 'right',
      depth: m.depth,
      branchIndex: i,
      layoutMode: 'timeline',
    });

    // Depth-2 nodes branch off the milestone's vertical stem;
    // Depth >= 3 nodes expand horizontally to the right with orthogonal brackets.
    const stemX = mNode.x + mNode.width / 2;
    const stemY = isTop ? mNode.y : mNode.y + mNode.height;
    const childX = stemX + 34;

    let maxBranchRight = mNode.x + mNode.width;
    let subCursorY = isTop
      ? mNode.y - vGap * 1.5
      : mNode.y + mNode.height + vGap * 1.5;

    for (const d2 of m.children) {
      const sliceHeight = d2.subtreeHeight;
      const d2Y = isTop
        ? subCursorY - sliceHeight + (sliceHeight - d2.height) / 2
        : subCursorY + (sliceHeight - d2.height) / 2;

      const d2Node: PositionedNode = {
        topic: d2.topic,
        parentId: mNode.topic.id,
        depth: d2.depth,
        side,
        branchIndex: i,
        x: childX,
        y: d2Y,
        width: d2.width,
        height: d2.height,
      };
      nodes.push(d2Node);
      edges.push({
        id: `${mNode.topic.id}->${d2Node.topic.id}`,
        fromId: mNode.topic.id,
        toId: d2Node.topic.id,
        fromX: stemX,
        fromY: stemY,
        toX: d2Node.x,
        toY: d2Node.y + d2Node.height / 2,
        side: 'right',
        depth: d2.depth,
        branchIndex: i,
        layoutMode: 'tree-chart',
      });

      if (d2.children.length > 0) {
        layoutHorizontalBranch(
          d2Node,
          d2.children,
          'right',
          subHGap,
          vGap,
          nodes,
          edges,
          'ortho-right',
          0,
          i,
        );
      }

      const spanRight = childX + measureHorizontalSpan(d2, subHGap);
      maxBranchRight = Math.max(maxBranchRight, spanRight);
      subCursorY = isTop
        ? subCursorY - sliceHeight - vGap
        : subCursorY + sliceHeight + vGap;
    }

    prevSpineNode = mNode;
    cursorX = maxBranchRight + Math.round(hGap * 0.9);
  }
}

export function computeMindMapLayout(
  root: Topic,
  options: LayoutOptions = {},
): LayoutResult {
  const hGap = options.horizontalGap ?? DEFAULT_H_GAP;
  const vGap = options.verticalGap ?? DEFAULT_V_GAP;
  const direction: LayoutDirection = root.structureClass ?? 'map';

  const measuredRoot = buildMeasuredTree(root, 0, hGap, vGap);
  const rootNode: PositionedNode = {
    topic: measuredRoot.topic,
    parentId: null,
    depth: 0,
    side: 'center' satisfies NodeSide,
    branchIndex: 0,
    x: -measuredRoot.width / 2,
    y: -measuredRoot.height / 2,
    width: measuredRoot.width,
    height: measuredRoot.height,
  };

  const nodes: PositionedNode[] = [rootNode];
  const edges: LayoutEdge[] = [];

  if (measuredRoot.children.length === 0) {
    return { nodes, edges };
  }

  if (direction === 'org-chart') {
    layoutOrgChartBranch(
      rootNode,
      measuredRoot.children,
      hGap,
      vGap,
      nodes,
      edges,
    );
    return { nodes, edges };
  }

  if (direction === 'tree-chart') {
    layoutTreeChartBranch(
      rootNode,
      measuredRoot.children,
      vGap,
      nodes,
      edges,
      rootNode.y + rootNode.height + vGap,
    );
    return { nodes, edges };
  }

  if (direction === 'timeline') {
    layoutTimeline(rootNode, measuredRoot.children, hGap, vGap, nodes, edges);
    return { nodes, edges };
  }

  if (direction === 'logic-right' || direction === 'brace-map') {
    layoutHorizontalBranch(
      rootNode,
      measuredRoot.children,
      'right',
      hGap,
      vGap,
      nodes,
      edges,
      direction,
      0,
    );
    return { nodes, edges };
  }

  // Balanced mind map: split root children between right and left sides.
  const splitIndex = Math.ceil(measuredRoot.children.length / 2);
  const rightChildren = measuredRoot.children.slice(0, splitIndex);
  const leftChildren = measuredRoot.children.slice(splitIndex);

  layoutHorizontalBranch(
    rootNode,
    rightChildren,
    'right',
    hGap,
    vGap,
    nodes,
    edges,
    'map',
    0,
  );
  layoutHorizontalBranch(
    rootNode,
    leftChildren,
    'left',
    hGap,
    vGap,
    nodes,
    edges,
    'map',
    splitIndex,
  );

  return { nodes, edges };
}
