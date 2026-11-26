import type { Sheet, Topic } from './types';

let fallbackCounter = 0;

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().slice(0, 8);
  }
  fallbackCounter += 1;
  return `id-${Date.now().toString(36)}-${fallbackCounter}`;
}

export function createInitialSheet(): Sheet {
  return {
    id: createId(),
    class: 'sheet',
    title: '心智圖 1',
    rootTopic: {
      id: 'root',
      title: '我的心智圖',
      structureClass: 'map',
      children: {
        attached: [
          {
            id: createId(),
            title: '資料模型 (Sheet / Topic)',
            children: {
              attached: [
                { id: createId(), title: '相容 XMind content.json' },
                { id: createId(), title: '不可變樹狀更新' },
              ],
            },
          },
          {
            id: createId(),
            title: '快捷鍵操作',
            children: {
              attached: [
                { id: createId(), title: 'Tab：新增子節點' },
                { id: createId(), title: 'Enter：新增同級節點' },
                { id: createId(), title: '雙擊或 F2：編輯文字' },
                { id: createId(), title: 'Delete：刪除節點' },
              ],
            },
          },
          {
            id: createId(),
            title: '畫布互動',
            children: {
              attached: [
                { id: createId(), title: '拖曳空白處：平移畫布' },
                { id: createId(), title: '滾輪 / Ctrl+滾輪：縮放' },
              ],
            },
          },
        ],
      },
    },
  };
}

export function getAttachedChildren(topic: Topic): Topic[] {
  return topic.children?.attached ?? [];
}

export function findTopic(root: Topic, id: string): Topic | null {
  if (root.id === id) return root;
  for (const child of getAttachedChildren(root)) {
    const found = findTopic(child, id);
    if (found) return found;
  }
  return null;
}

export function findParent(
  root: Topic,
  targetId: string,
): { parent: Topic; index: number } | null {
  const children = getAttachedChildren(root);
  for (let i = 0; i < children.length; i += 1) {
    if (children[i].id === targetId) {
      return { parent: root, index: i };
    }
    const found = findParent(children[i], targetId);
    if (found) return found;
  }
  return null;
}

function mapTree(root: Topic, mapper: (topic: Topic) => Topic): Topic {
  const mapped = mapper(root);
  const children = mapped.children?.attached;
  if (!children || children.length === 0) {
    return mapped;
  }
  let changed = false;
  const nextChildren = children.map((child) => {
    const next = mapTree(child, mapper);
    if (next !== child) changed = true;
    return next;
  });
  if (!changed) return mapped;
  return {
    ...mapped,
    children: {
      ...mapped.children,
      attached: nextChildren,
    },
  };
}

export function updateTopicTitle(root: Topic, id: string, title: string): Topic {
  return mapTree(root, (topic) =>
    topic.id === id ? { ...topic, title } : topic,
  );
}

export function updateTopicMeta(
  root: Topic,
  id: string,
  patch: Partial<
    Pick<
      Topic,
      | 'notes'
      | 'labels'
      | 'href'
      | 'embedUrl'
      | 'todo'
      | 'zoneTitle'
      | 'callout'
      | 'comment'
      | 'task'
      | 'attachment'
      | 'marker'
      | 'sticker'
      | 'illustration'
      | 'imageDataUrl'
      | 'youtubeVideoId'
      | 'equation'
      | 'style'
    >
  >,
): Topic {
  return mapTree(root, (topic) =>
    topic.id === id ? { ...topic, ...patch } : topic,
  );
}

export function toggleTopicTodo(root: Topic, id: string): Topic {
  return mapTree(root, (topic) => {
    if (topic.id !== id) return topic;
    const nextTodo =
      topic.todo === 'todo'
        ? 'done'
        : topic.todo === 'done'
          ? undefined
          : 'todo';
    return { ...topic, todo: nextTodo };
  });
}

export function toggleCollapse(root: Topic, id: string): Topic {
  return mapTree(root, (topic) => {
    if (topic.id !== id) return topic;
    if (getAttachedChildren(topic).length === 0) return topic;
    return { ...topic, collapsed: !topic.collapsed };
  });
}

export function addChildTopic(
  root: Topic,
  parentId: string,
  title = '分支主題',
): { root: Topic; newTopicId: string } {
  const newTopicId = createId();
  const newTopic: Topic = { id: newTopicId, title };

  const nextRoot = mapTree(root, (topic) => {
    if (topic.id !== parentId) return topic;
    const prevChildren = getAttachedChildren(topic);
    return {
      ...topic,
      collapsed: false,
      children: {
        ...topic.children,
        attached: [...prevChildren, newTopic],
      },
    };
  });

  return { root: nextRoot, newTopicId };
}

export function addSiblingTopic(
  root: Topic,
  targetId: string,
  title = '分支主題',
): { root: Topic; newTopicId: string } | null {
  if (root.id === targetId) {
    return null;
  }
  const parentInfo = findParent(root, targetId);
  if (!parentInfo) return null;

  const newTopicId = createId();
  const newTopic: Topic = { id: newTopicId, title };
  const parentId = parentInfo.parent.id;
  const insertAt = parentInfo.index + 1;

  const nextRoot = mapTree(root, (topic) => {
    if (topic.id !== parentId) return topic;
    const prevChildren = getAttachedChildren(topic);
    const nextChildren = [
      ...prevChildren.slice(0, insertAt),
      newTopic,
      ...prevChildren.slice(insertAt),
    ];
    return {
      ...topic,
      children: {
        ...topic.children,
        attached: nextChildren,
      },
    };
  });

  return { root: nextRoot, newTopicId };
}

export function deleteTopic(
  root: Topic,
  targetId: string,
): { root: Topic; nextSelectedId: string } | null {
  if (root.id === targetId) {
    return null;
  }
  const parentInfo = findParent(root, targetId);
  if (!parentInfo) return null;

  const { parent, index } = parentInfo;
  const siblings = getAttachedChildren(parent);
  const nextSiblings = siblings.filter((child) => child.id !== targetId);

  let nextSelectedId = parent.id;
  if (nextSiblings.length > 0) {
    const fallbackIndex = Math.min(index, nextSiblings.length - 1);
    nextSelectedId = nextSiblings[fallbackIndex].id;
  }

  const nextRoot = mapTree(root, (topic) => {
    if (topic.id !== parent.id) return topic;
    return {
      ...topic,
      children: {
        ...topic.children,
        attached: nextSiblings,
      },
    };
  });

  return { root: nextRoot, nextSelectedId };
}

function isDescendant(ancestor: Topic, targetId: string): boolean {
  for (const child of getAttachedChildren(ancestor)) {
    if (child.id === targetId || isDescendant(child, targetId)) {
      return true;
    }
  }
  return false;
}

function collectDescendantIds(topic: Topic, out: Set<string>): void {
  for (const child of getAttachedChildren(topic)) {
    out.add(child.id);
    collectDescendantIds(child, out);
  }
}

/**
 * Moves one or more topics (along with their subtrees) under `targetParentId`.
 * Guards against moving root, moving a topic into itself, moving into its own
 * descendant (cycle), and double-moving a child whose ancestor is also selected.
 */
export function moveTopicsToParent(
  root: Topic,
  sourceIds: string[],
  targetParentId: string,
): Topic {
  const targetParent = findTopic(root, targetParentId);
  if (!targetParent) return root;

  const uniqueSources = Array.from(new Set(sourceIds)).filter(
    (id) => id !== root.id && id !== targetParentId,
  );
  if (uniqueSources.length === 0) return root;

  // Exclude any source whose ancestor is also in the source list,
  // and exclude any source that is an ancestor of targetParentId (would create a cycle).
  const sourceSet = new Set(uniqueSources);
  const validMoveIds = new Set<string>();

  for (const id of uniqueSources) {
    const topic = findTopic(root, id);
    if (!topic) continue;
    if (isDescendant(topic, targetParentId)) continue;

    // Check if any other selected topic contains `id` as a descendant.
    let coveredBySelectedAncestor = false;
    for (const otherId of sourceSet) {
      if (otherId === id) continue;
      const otherTopic = findTopic(root, otherId);
      if (otherTopic && isDescendant(otherTopic, id)) {
        coveredBySelectedAncestor = true;
        break;
      }
    }
    if (!coveredBySelectedAncestor) {
      validMoveIds.add(id);
    }
  }

  if (validMoveIds.size === 0) return root;

  const extracted: Topic[] = [];

  function removeValidTopics(node: Topic): Topic {
    const children = node.children?.attached;
    if (!children || children.length === 0) return node;

    let changed = false;
    const kept: Topic[] = [];
    for (const child of children) {
      if (validMoveIds.has(child.id)) {
        extracted.push(child);
        changed = true;
      } else {
        const nextChild = removeValidTopics(child);
        if (nextChild !== child) changed = true;
        kept.push(nextChild);
      }
    }

    if (!changed) return node;
    return {
      ...node,
      children: {
        ...node.children,
        attached: kept,
      },
    };
  }

  const prunedRoot = removeValidTopics(root);
  if (extracted.length === 0) return root;

  return mapTree(prunedRoot, (topic) => {
    if (topic.id !== targetParentId) return topic;
    return {
      ...topic,
      collapsed: false,
      children: {
        ...topic.children,
        attached: [...getAttachedChildren(topic), ...extracted],
      },
    };
  });
}

export function getInvalidDropTargetIds(
  root: Topic,
  draggingIds: string[],
): Set<string> {
  const invalid = new Set<string>(draggingIds);
  for (const id of draggingIds) {
    const topic = findTopic(root, id);
    if (topic) {
      collectDescendantIds(topic, invalid);
    }
  }
  return invalid;
}

export function cloneTopicWithNewIds(topic: Topic, isRoot = false): Topic {
  const children = topic.children?.attached?.map((c) =>
    cloneTopicWithNewIds(c, false),
  );
  return {
    ...topic,
    id: isRoot ? 'root' : createId(),
    ...(children ? { children: { attached: children } } : {}),
  };
}

export function pasteTopicAsChild(
  root: Topic,
  parentId: string,
  clipboardTopic: Topic,
): { root: Topic; newTopicId: string } {
  const cloned = cloneTopicWithNewIds(clipboardTopic, false);
  const nextRoot = mapTree(root, (topic) => {
    if (topic.id !== parentId) return topic;
    return {
      ...topic,
      collapsed: false,
      children: {
        ...topic.children,
        attached: [...getAttachedChildren(topic), cloned],
      },
    };
  });
  return { root: nextRoot, newTopicId: cloned.id };
}

export function duplicateTopic(
  root: Topic,
  targetId: string,
): { root: Topic; newTopicId: string } | null {
  if (targetId === root.id) return null;
  const parentInfo = findParent(root, targetId);
  const target = findTopic(root, targetId);
  if (!parentInfo || !target) return null;

  const cloned = cloneTopicWithNewIds(target, false);
  const insertAt = parentInfo.index + 1;
  const nextRoot = mapTree(root, (topic) => {
    if (topic.id !== parentInfo.parent.id) return topic;
    const prev = getAttachedChildren(topic);
    return {
      ...topic,
      children: {
        ...topic.children,
        attached: [...prev.slice(0, insertAt), cloned, ...prev.slice(insertAt)],
      },
    };
  });
  return { root: nextRoot, newTopicId: cloned.id };
}

/**
 * Deletes only the target node and promotes its attached children up to its parent.
 */
export function deleteSingleTopic(
  root: Topic,
  targetId: string,
): { root: Topic; nextSelectedId: string } | null {
  if (targetId === root.id) return null;
  const parentInfo = findParent(root, targetId);
  const target = findTopic(root, targetId);
  if (!parentInfo || !target) return null;

  const promoted = getAttachedChildren(target);
  const siblings = getAttachedChildren(parentInfo.parent);
  const nextSiblings = [
    ...siblings.slice(0, parentInfo.index),
    ...promoted,
    ...siblings.slice(parentInfo.index + 1),
  ];

  const nextSelectedId =
    promoted[0]?.id ??
    nextSiblings[Math.min(parentInfo.index, Math.max(0, nextSiblings.length - 1))]?.id ??
    parentInfo.parent.id;

  const nextRoot = mapTree(root, (topic) => {
    if (topic.id !== parentInfo.parent.id) return topic;
    return {
      ...topic,
      children: {
        ...topic.children,
        attached: nextSiblings,
      },
    };
  });

  return { root: nextRoot, nextSelectedId };
}

export function unfoldAllSubBranches(root: Topic, targetId: string): Topic {
  const expandSubtree = (t: Topic): Topic => {
    const children = t.children?.attached?.map(expandSubtree);
    return {
      ...t,
      collapsed: false,
      ...(children ? { children: { ...t.children, attached: children } } : {}),
    };
  };
  return mapTree(root, (t) => (t.id === targetId ? expandSubtree(t) : t));
}

export function extractBranchAsSheet(topic: Topic): Sheet {
  const rootTopic = cloneTopicWithNewIds(topic, true);
  rootTopic.structureClass = topic.structureClass ?? 'map';
  return {
    id: createId(),
    class: 'sheet',
    title: rootTopic.title,
    rootTopic,
  };
}
