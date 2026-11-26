import { describe, expect, it } from 'vitest';
import {
  addChildTopic,
  addSiblingTopic,
  deleteSingleTopic,
  deleteTopic,
  duplicateTopic,
  extractBranchAsSheet,
  findTopic,
  moveTopicsToParent,
  pasteTopicAsChild,
  toggleCollapse,
  unfoldAllSubBranches,
  updateTopicTitle,
} from './topicTree';
import type { Topic } from './types';

function makeSampleTree(): Topic {
  return {
    id: 'root',
    title: 'Root',
    children: {
      attached: [
        { id: 'a', title: 'A' },
        { id: 'b', title: 'B' },
      ],
    },
  };
}

describe('topicTree operations', () => {
  it('adds a child topic and expands collapsed parent', () => {
    const collapsedRoot: Topic = {
      ...makeSampleTree(),
      collapsed: true,
    };
    const { root, newTopicId } = addChildTopic(collapsedRoot, 'root', 'C');
    expect(root.collapsed).toBe(false);
    expect(root.children?.attached?.map((t) => t.title)).toEqual(['A', 'B', 'C']);
    expect(findTopic(root, newTopicId)?.title).toBe('C');
  });

  it('adds a sibling topic right after target', () => {
    const tree = makeSampleTree();
    const res = addSiblingTopic(tree, 'a', 'A2');
    expect(res).not.toBeNull();
    expect(res!.root.children?.attached?.map((t) => t.title)).toEqual([
      'A',
      'A2',
      'B',
    ]);
  });

  it('cannot add sibling to root', () => {
    const tree = makeSampleTree();
    expect(addSiblingTopic(tree, 'root', 'X')).toBeNull();
  });

  it('updates topic title immutably', () => {
    const tree = makeSampleTree();
    const updated = updateTopicTitle(tree, 'b', 'B-updated');
    expect(findTopic(updated, 'b')?.title).toBe('B-updated');
    expect(findTopic(tree, 'b')?.title).toBe('B');
  });

  it('deletes a topic and selects nearest sibling or parent', () => {
    const tree = makeSampleTree();
    const res1 = deleteTopic(tree, 'a');
    expect(res1?.nextSelectedId).toBe('b');
    expect(res1?.root.children?.attached?.map((t) => t.id)).toEqual(['b']);

    const res2 = deleteTopic(res1!.root, 'b');
    expect(res2?.nextSelectedId).toBe('root');
    expect(res2?.root.children?.attached).toEqual([]);
  });

  it('toggles collapse only when topic has children', () => {
    const tree = makeSampleTree();
    const collapsedRoot = toggleCollapse(tree, 'root');
    expect(collapsedRoot.collapsed).toBe(true);

    const leafToggle = toggleCollapse(tree, 'a');
    expect(leafToggle.collapsed).toBeUndefined();
  });
});

describe('moveTopicsToParent', () => {
  it('moves a single topic under another parent', () => {
    const tree: Topic = {
      id: 'root',
      title: 'Root',
      children: {
        attached: [
          { id: 'a', title: 'A' },
          { id: 'b', title: 'B' },
        ],
      },
    };
    const next = moveTopicsToParent(tree, ['a'], 'b');
    expect(next.children?.attached?.map((t) => t.id)).toEqual(['b']);
    expect(findTopic(next, 'b')?.children?.attached?.map((t) => t.id)).toEqual([
      'a',
    ]);
  });

  it('moves multiple selected topics under target and prevents cycles', () => {
    const tree: Topic = {
      id: 'root',
      title: 'Root',
      children: {
        attached: [
          {
            id: 'a',
            title: 'A',
            children: { attached: [{ id: 'a1', title: 'A1' }] },
          },
          { id: 'b', title: 'B' },
          { id: 'c', title: 'C' },
        ],
      },
    };
    // Moving both parent 'a' and its child 'a1', plus 'b', onto 'c' should not duplicate 'a1'
    const next = moveTopicsToParent(tree, ['a', 'a1', 'b'], 'c');
    expect(next.children?.attached?.map((t) => t.id)).toEqual(['c']);
    const cChildren = findTopic(next, 'c')?.children?.attached ?? [];
    expect(cChildren.map((t) => t.id)).toEqual(['a', 'b']);
    expect(cChildren[0].children?.attached?.map((t) => t.id)).toEqual(['a1']);

    // Prevent dropping 'a' into its own child 'a1'
    const cycleAttempt = moveTopicsToParent(next, ['a'], 'a1');
    expect(cycleAttempt).toBe(next);
  });
});

describe('context menu tree operations', () => {
  it('duplicates, pastes, and deletes single topic promoting children', () => {
    const tree: Topic = {
      id: 'root',
      title: 'Root',
      children: {
        attached: [
          {
            id: 'a',
            title: 'A',
            collapsed: true,
            children: { attached: [{ id: 'a1', title: 'A1' }] },
          },
        ],
      },
    };

    const dup = duplicateTopic(tree, 'a');
    expect(dup?.root.children?.attached?.length).toBe(2);
    expect(dup?.root.children?.attached?.[1].title).toBe('A');
    expect(dup?.root.children?.attached?.[1].id).not.toBe('a');

    const pasted = pasteTopicAsChild(dup!.root, 'a', {
      id: 'x',
      title: 'Pasted',
    });
    expect(
      findTopic(pasted.root, 'a')?.children?.attached?.map((t) => t.title),
    ).toEqual(['A1', 'Pasted']);

    const unfolded = unfoldAllSubBranches(pasted.root, 'a');
    expect(findTopic(unfolded, 'a')?.collapsed).toBe(false);

    const singleDel = deleteSingleTopic(unfolded, 'a');
    expect(
      singleDel?.root.children?.attached?.map((t) => t.title),
    ).toEqual(['A1', 'Pasted', 'A']);

    const extracted = extractBranchAsSheet(tree.children!.attached![0]);
    expect(extracted.rootTopic.id).toBe('root');
    expect(extracted.rootTopic.title).toBe('A');
  });
});
