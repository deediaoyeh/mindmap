import { describe, expect, it } from 'vitest';
import {
  addFolder,
  createInitialWorkspace,
  createMapItemFromSheet,
  createTemplateSheet,
  deleteFolder,
  getFolderBreadcrumbs,
  mergeWorkspaces,
  moveFolder,
  moveMapToFolder,
  permanentlyDeleteMap,
  setMapTrashed,
  toggleMapStar,
  updateMapSheet,
} from './workspaceStore';

describe('workspaceStore', () => {
  it('creates and deletes folders without losing maps', () => {
    const ws = createInitialWorkspace();
    const { data: withFolder, folderId } = addFolder(ws, 'AI 應用');
    expect(withFolder.folders.some((f) => f.name === 'AI 應用')).toBe(true);

    const mapId = withFolder.maps[0].id;
    const moved = moveMapToFolder(withFolder, mapId, folderId);
    expect(moved.maps[0].folderId).toBe(folderId);

    const afterDelete = deleteFolder(moved, folderId);
    expect(afterDelete.folders.some((f) => f.id === folderId)).toBe(false);
    expect(afterDelete.maps[0].folderId).toBeNull();
  });

  it('stars, trashes, restores, updates, and permanently deletes maps', () => {
    const ws = createInitialWorkspace();
    const extra = createMapItemFromSheet(
      createTemplateSheet('logic-right', '邏輯圖測試'),
    );
    const withTwo = { ...ws, maps: [...ws.maps, extra] };

    const starred = toggleMapStar(withTwo, extra.id);
    expect(starred.maps.find((m) => m.id === extra.id)?.starred).toBe(true);

    const trashed = setMapTrashed(starred, extra.id, true);
    expect(trashed.maps.find((m) => m.id === extra.id)?.trashed).toBe(true);

    const restored = setMapTrashed(trashed, extra.id, false);
    expect(restored.maps.find((m) => m.id === extra.id)?.trashed).toBe(false);

    const updated = updateMapSheet(restored, extra.id, {
      ...extra.sheet,
      rootTopic: { ...extra.sheet.rootTopic, title: '新標題' },
    });
    expect(updated.maps.find((m) => m.id === extra.id)?.title).toBe('新標題');

    const deleted = permanentlyDeleteMap(updated, extra.id);
    expect(deleted.maps.some((m) => m.id === extra.id)).toBe(false);
  });

  it('supports nested subfolders, breadcrumbs, and cycle-safe moveFolder', () => {
    const ws = createInitialWorkspace();
    const { data: d1, folderId: parentId } = addFolder(ws, '研究', null);
    const { data: d2, folderId: childId } = addFolder(d1, '論文', parentId);
    const { data: d3, folderId: otherId } = addFolder(d2, '專案', null);

    expect(
      getFolderBreadcrumbs(d3.folders, childId).map((f) => f.name),
    ).toEqual(['研究', '論文']);

    // Prevent moving parent into its own child subfolder
    const cycleAttempt = moveFolder(d3, parentId, childId);
    expect(cycleAttempt).toBe(d3);

    // Move '專案' into '論文'
    const moved = moveFolder(d3, otherId, childId);
    expect(
      getFolderBreadcrumbs(moved.folders, otherId).map((f) => f.name),
    ).toEqual(['研究', '論文', '專案']);

    // Deleting '論文' promotes '專案' up to '研究'
    const afterDelete = deleteFolder(moved, childId);
    expect(
      afterDelete.folders.find((f) => f.id === otherId)?.parentId,
    ).toBe(parentId);
  });

  it('restores remote folders and maps over untouched default workspace and merges edits', () => {
    const freshLocal = createInitialWorkspace();
    const remoteBase = createInitialWorkspace();
    const { data: withFolder, folderId } = addFolder(remoteBase, '工作區', null);
    const customMap = createMapItemFromSheet(
      createTemplateSheet('map', '雲端心智圖'),
      folderId,
    );
    const remote = { ...withFolder, maps: [customMap] };

    const restored = mergeWorkspaces(freshLocal, remote);
    expect(restored.folders.some((f) => f.name === '工作區')).toBe(true);
    expect(restored.maps.some((m) => m.title === '雲端心智圖')).toBe(true);
  });
});
