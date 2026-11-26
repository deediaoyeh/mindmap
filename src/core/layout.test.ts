import { describe, expect, it } from 'vitest';
import { computeMindMapLayout } from './layout';
import type { LayoutDirection, Topic } from './types';

function makeTree(structureClass: LayoutDirection = 'map'): Topic {
  return {
    id: 'root',
    title: 'Center',
    structureClass,
    children: {
      attached: [
        { id: 'c1', title: 'One' },
        { id: 'c2', title: 'Two' },
        { id: 'c3', title: 'Three' },
      ],
    },
  };
}

describe('computeMindMapLayout', () => {
  it('places root centered at (0, 0) and splits children in map mode', () => {
    const { nodes, edges } = computeMindMapLayout(makeTree('map'));
    const root = nodes.find((n) => n.topic.id === 'root')!;
    expect(root.x).toBe(-root.width / 2);
    expect(root.y).toBe(-root.height / 2);

    const rightNodes = nodes.filter((n) => n.side === 'right');
    const leftNodes = nodes.filter((n) => n.side === 'left');
    expect(rightNodes.map((n) => n.topic.id)).toEqual(['c1', 'c2']);
    expect(leftNodes.map((n) => n.topic.id)).toEqual(['c3']);
    expect(edges).toHaveLength(3);
  });

  it('places all children on the right in logic-right mode', () => {
    const { nodes } = computeMindMapLayout(makeTree('logic-right'));
    const leftNodes = nodes.filter((n) => n.side === 'left');
    const rightNodes = nodes.filter((n) => n.side === 'right');
    expect(leftNodes).toHaveLength(0);
    expect(rightNodes).toHaveLength(3);
  });

  it('hides descendants when a topic is collapsed', () => {
    const tree: Topic = {
      id: 'root',
      title: 'Center',
      children: {
        attached: [
          {
            id: 'c1',
            title: 'Parent',
            collapsed: true,
            children: { attached: [{ id: 'g1', title: 'Hidden' }] },
          },
        ],
      },
    };
    const { nodes } = computeMindMapLayout(tree);
    expect(nodes.map((n) => n.topic.id)).toEqual(['root', 'c1']);
  });

  it('supports org-chart, tree-chart, timeline, and brace-map layouts', () => {
    const org = computeMindMapLayout(makeTree('org-chart'));
    const orgRoot = org.nodes.find((n) => n.topic.id === 'root')!;
    const orgChildren = org.nodes.filter((n) => n.depth === 1);
    expect(orgChildren.every((c) => c.y > orgRoot.y)).toBe(true);

    const tree = computeMindMapLayout(makeTree('tree-chart'));
    const treeChildren = tree.nodes.filter((n) => n.depth === 1);
    expect(treeChildren[1].y).toBeGreaterThan(treeChildren[0].y);
    expect(treeChildren[0].x).toBeGreaterThan(orgRoot.x);

    const timeline = computeMindMapLayout(makeTree('timeline'));
    const tlChildren = timeline.nodes.filter((n) => n.depth === 1);
    expect(tlChildren[0].y + tlChildren[0].height / 2).toBe(0);
    expect(tlChildren[1].x).toBeGreaterThan(tlChildren[0].x);
    expect(tlChildren[0].side).toBe('top');
    expect(tlChildren[1].side).toBe('bottom');

    const brace = computeMindMapLayout(makeTree('brace-map'));
    expect(brace.edges.every((e) => e.layoutMode === 'brace-map')).toBe(true);
  });
});
