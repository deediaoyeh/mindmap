import { describe, expect, it } from 'vitest';
import {
  canRedo,
  canUndo,
  createHistory,
  pushHistory,
  redoHistory,
  undoHistory,
} from './history';
import { computeMindMapLayout } from './layout';
import { findNextSelectedNode } from './navigation';
import type { Topic } from './types';

describe('history', () => {
  it('supports push, undo, redo, and clears future on new push', () => {
    let h = createHistory(1);
    expect(canUndo(h)).toBe(false);
    expect(canRedo(h)).toBe(false);

    h = pushHistory(h, 2);
    h = pushHistory(h, 3);
    expect(h.present).toBe(3);
    expect(canUndo(h)).toBe(true);

    h = undoHistory(h);
    expect(h.present).toBe(2);
    expect(canRedo(h)).toBe(true);

    h = redoHistory(h);
    expect(h.present).toBe(3);

    h = undoHistory(h);
    h = pushHistory(h, 99);
    expect(h.present).toBe(99);
    expect(canRedo(h)).toBe(false);
  });
});

describe('arrow navigation', () => {
  it('navigates between root and left/right/vertical nodes', () => {
    const root: Topic = {
      id: 'root',
      title: 'Center',
      structureClass: 'map',
      children: {
        attached: [
          { id: 'r1', title: 'Right 1' },
          { id: 'r2', title: 'Right 2' },
          { id: 'l1', title: 'Left 1' },
        ],
      },
    };
    const { nodes } = computeMindMapLayout(root);

    const rightTarget = findNextSelectedNode(nodes, 'root', 'ArrowRight');
    expect(['r1', 'r2']).toContain(rightTarget);

    const leftTarget = findNextSelectedNode(nodes, 'root', 'ArrowLeft');
    expect(leftTarget).toBe('l1');

    const downTarget = findNextSelectedNode(nodes, 'r1', 'ArrowDown');
    expect(downTarget).toBe('r2');

    const upTarget = findNextSelectedNode(nodes, 'r2', 'ArrowUp');
    expect(upTarget).toBe('r1');
  });
});
