import { describe, expect, it } from 'vitest';
import {
  addFolder,
  createInitialWorkspace,
  createMapItemFromSheet,
  createTemplateSheet,
  deleteFolder,
  deleteMapVersion,
  getFolderBreadcrumbs,
  mergeWorkspaces,
  moveFolder,
  moveMapToFolder,
  permanentlyDeleteMap,
  recordAutoVersionIfChanged,
  restoreMapVersion,
  saveMapVersion,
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

  it('picks the latest authoritative snapshot in mergeWorkspaces without resurrecting deleted items', () => {
    const freshLocal = createInitialWorkspace();
    const remoteBase = createInitialWorkspace();
    const { data: withFolder, folderId } = addFolder(remoteBase, '工作區', null);
    const customMap = createMapItemFromSheet(
      createTemplateSheet('map', '雲端心智圖'),
      folderId,
    );
    const remote = {
      ...withFolder,
      maps: [customMap],
      workspaceUpdatedAt: 1000,
    };

    const restored = mergeWorkspaces(freshLocal, remote);
    expect(restored.folders.some((f) => f.name === '工作區')).toBe(true);
    expect(restored.maps.some((m) => m.id === customMap.id)).toBe(true);

    // Local deletes the map later -> local wins as exact snapshot (no resurrection)
    const localAfterDelete = {
      ...permanentlyDeleteMap(remote, customMap.id),
      workspaceUpdatedAt: 2000,
    };
    const synced = mergeWorkspaces(localAfterDelete, remote);
    expect(synced.maps.some((m) => m.id === customMap.id)).toBe(false);
  });

  it('saves, restores (with auto-backup), and deletes mind map versions', () => {
    const ws = createInitialWorkspace();
    const mapId = ws.maps[0].id;
    const v1Ws = saveMapVersion(ws, mapId, '初稿 v1');
    const v1Id = v1Ws.maps[0].versions?.[0].id;
    expect(v1Id).toBeTruthy();

    const editedWs = updateMapSheet(v1Ws, mapId, {
      ...v1Ws.maps[0].sheet,
      rootTopic: { ...v1Ws.maps[0].sheet.rootTopic, title: '被誤改的標題' },
    });
    expect(editedWs.maps[0].title).toBe('被誤改的標題');

    const { data: restoredWs, restoredSheets } = restoreMapVersion(
      editedWs,
      mapId,
      v1Id!,
    );
    expect(restoredSheets).not.toBeNull();
    expect(restoredWs.maps[0].title).not.toBe('被誤改的標題');
    // Auto-backup before restore is added
    expect((restoredWs.maps[0].versions ?? []).length).toBe(2);

    const afterDel = deleteMapVersion(restoredWs, mapId, v1Id!);
    expect(afterDel.maps[0].versions?.some((v) => v.id === v1Id)).toBe(false);
  });

  it('uses central rootTopic title as filename and records auto-versions on change', () => {
    const ws = createInitialWorkspace();
    expect(ws.maps[0].title).toBe(ws.maps[0].sheet.rootTopic.title);

    const mapId = ws.maps[0].id;
    const withAuto = recordAutoVersionIfChanged(ws, mapId, 0);
    expect((withAuto.maps[0].versions ?? []).length).toBe(1);

    // Calling again without changes skips duplicate snapshot
    const noDup = recordAutoVersionIfChanged(withAuto, mapId, 0);
    expect((noDup.maps[0].versions ?? []).length).toBe(1);
  });
});
