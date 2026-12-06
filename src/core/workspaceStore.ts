import { createId, createInitialSheet } from './topicTree';
import type { LayoutDirection, Sheet } from './types';

export interface WorkspaceFolder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
  driveFolderId?: string;
}

export interface WorkspaceMapItem {
  id: string;
  title: string;
  folderId: string | null;
  starred: boolean;
  trashed: boolean;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt: number;
  driveFileId?: string;
  sheet: Sheet;
  sheets?: Sheet[];
}

export function getMapSheets(item: WorkspaceMapItem): Sheet[] {
  if (item.sheets && item.sheets.length > 0) {
    return item.sheets;
  }
  return [item.sheet];
}

export interface WorkspaceData {
  folders: WorkspaceFolder[];
  maps: WorkspaceMapItem[];
}

const WORKSPACE_STORAGE_KEY = 'mindmap.workspace.v2';
const LEGACY_STORAGE_KEY = 'mindmap.autosave.v1';

export function createMapItemFromSheet(
  sheet: Sheet,
  folderId: string | null = null,
  extraSheets?: Sheet[],
): WorkspaceMapItem {
  const now = Date.now();
  const sheets = extraSheets && extraSheets.length > 0 ? extraSheets : [sheet];
  return {
    id: sheet.id || createId(),
    title: sheet.title || sheet.rootTopic.title || '未命名心智圖',
    folderId,
    starred: false,
    trashed: false,
    createdAt: now,
    updatedAt: now,
    lastOpenedAt: now,
    sheet: sheets[0],
    sheets,
  };
}

export function createTemplateSheet(
  direction: LayoutDirection,
  title = '未命名心智圖',
): Sheet {
  const labelMap: Record<LayoutDirection, string> = {
    map: '中心主題',
    'logic-right': '邏輯圖中心主題',
    'org-chart': '組織架構核心',
    'tree-chart': '樹狀分類主題',
    timeline: '專案時間軸',
    'brace-map': '整體結構主題',
  };
  const branchLabels =
    direction === 'timeline'
      ? ['階段一：規劃', '階段二：開發', '階段三：上線']
      : ['主要分支 1', '主要分支 2', '主要分支 3'];

  return {
    id: createId(),
    class: 'sheet',
    title,
    rootTopic: {
      id: 'root',
      title: labelMap[direction],
      structureClass: direction,
      children: {
        attached: branchLabels.map((b) => ({ id: createId(), title: b })),
      },
    },
  };
}

export function createInitialWorkspace(): WorkspaceData {
  const defaultFolder: WorkspaceFolder = {
    id: createId(),
    name: '常用',
    parentId: null,
    createdAt: Date.now(),
  };

  let firstSheet: Sheet | null = null;
  if (typeof window !== 'undefined') {
    try {
      const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw) as Sheet;
        if (parsed && parsed.class === 'sheet' && parsed.rootTopic) {
          firstSheet = parsed;
        }
      }
    } catch {
      // Ignore malformed legacy storage.
    }
  }

  const initialMap = createMapItemFromSheet(
    firstSheet ?? createInitialSheet(),
    defaultFolder.id,
  );

  return {
    folders: [defaultFolder],
    maps: [initialMap],
  };
}

export function loadWorkspace(): WorkspaceData {
  if (typeof window === 'undefined') {
    return createInitialWorkspace();
  }
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) {
      return createInitialWorkspace();
    }
    const parsed = JSON.parse(raw) as WorkspaceData;
    if (
      parsed &&
      Array.isArray(parsed.folders) &&
      Array.isArray(parsed.maps)
    ) {
      return {
        folders: parsed.folders.map((f) => ({
          ...f,
          parentId: f.parentId ?? null,
        })),
        maps: parsed.maps,
      };
    }
  } catch {
    // Fallback to fresh workspace.
  }
  return createInitialWorkspace();
}

export function saveWorkspace(data: WorkspaceData): number {
  const now = Date.now();
  if (typeof window === 'undefined') return now;
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors.
  }
  return now;
}

export function isDescendantFolder(
  folders: WorkspaceFolder[],
  ancestorId: string,
  candidateId: string,
): boolean {
  let current = folders.find((f) => f.id === candidateId);
  const visited = new Set<string>();
  while (current && current.parentId) {
    if (current.parentId === ancestorId) return true;
    if (visited.has(current.id)) break;
    visited.add(current.id);
    current = folders.find((f) => f.id === current!.parentId);
  }
  return false;
}

export function getFolderBreadcrumbs(
  folders: WorkspaceFolder[],
  folderId: string | null,
): WorkspaceFolder[] {
  const chain: WorkspaceFolder[] = [];
  let currentId = folderId;
  const visited = new Set<string>();
  while (currentId) {
    if (visited.has(currentId)) break;
    visited.add(currentId);
    const folder = folders.find((f) => f.id === currentId);
    if (!folder) break;
    chain.unshift(folder);
    currentId = folder.parentId ?? null;
  }
  return chain;
}

export function addFolder(
  data: WorkspaceData,
  name: string,
  parentId: string | null = null,
): { data: WorkspaceData; folderId: string } {
  const trimmed = name.trim() || '新資料夾';
  const folder: WorkspaceFolder = {
    id: createId(),
    name: trimmed,
    parentId,
    createdAt: Date.now(),
  };
  return {
    folderId: folder.id,
    data: {
      ...data,
      folders: [...data.folders, folder],
    },
  };
}

export function deleteFolder(
  data: WorkspaceData,
  folderId: string,
): WorkspaceData {
  const target = data.folders.find((f) => f.id === folderId);
  const fallbackParentId = target?.parentId ?? null;
  return {
    folders: data.folders
      .filter((f) => f.id !== folderId)
      .map((f) =>
        f.parentId === folderId ? { ...f, parentId: fallbackParentId } : f,
      ),
    maps: data.maps.map((m) =>
      m.folderId === folderId ? { ...m, folderId: fallbackParentId } : m,
    ),
  };
}

export function moveFolder(
  data: WorkspaceData,
  folderId: string,
  targetParentId: string | null,
): WorkspaceData {
  if (folderId === targetParentId) return data;
  if (
    targetParentId &&
    isDescendantFolder(data.folders, folderId, targetParentId)
  ) {
    return data;
  }
  return {
    ...data,
    folders: data.folders.map((f) =>
      f.id === folderId ? { ...f, parentId: targetParentId } : f,
    ),
  };
}

export function updateMapSheet(
  data: WorkspaceData,
  mapId: string,
  sheet: Sheet,
  sheetIndex = 0,
): WorkspaceData {
  const now = Date.now();
  return {
    ...data,
    maps: data.maps.map((m) => {
      if (m.id !== mapId) return m;
      const prevSheets = getMapSheets(m);
      const idx = Math.min(Math.max(0, sheetIndex), prevSheets.length - 1);
      const updatedSheet: Sheet = {
        ...sheet,
        title: sheet.title || sheet.rootTopic.title,
      };
      const nextSheets = prevSheets.map((s, i) =>
        i === idx ? updatedSheet : s,
      );
      return {
        ...m,
        title:
          idx === 0
            ? updatedSheet.rootTopic.title || updatedSheet.title || m.title
            : m.title,
        updatedAt: now,
        sheet: nextSheets[0],
        sheets: nextSheets,
      };
    }),
  };
}

export function setMapSheets(
  data: WorkspaceData,
  mapId: string,
  sheets: Sheet[],
): WorkspaceData {
  if (sheets.length === 0) return data;
  const now = Date.now();
  return {
    ...data,
    maps: data.maps.map((m) =>
      m.id === mapId
        ? {
            ...m,
            title: sheets[0].title || sheets[0].rootTopic.title || m.title,
            updatedAt: now,
            sheet: sheets[0],
            sheets,
          }
        : m,
    ),
  };
}

export function toggleMapStar(
  data: WorkspaceData,
  mapId: string,
): WorkspaceData {
  return {
    ...data,
    maps: data.maps.map((m) =>
      m.id === mapId ? { ...m, starred: !m.starred } : m,
    ),
  };
}

export function setMapTrashed(
  data: WorkspaceData,
  mapId: string,
  trashed: boolean,
): WorkspaceData {
  return {
    ...data,
    maps: data.maps.map((m) =>
      m.id === mapId ? { ...m, trashed, updatedAt: Date.now() } : m,
    ),
  };
}

export function permanentlyDeleteMap(
  data: WorkspaceData,
  mapId: string,
): WorkspaceData {
  return {
    ...data,
    maps: data.maps.filter((m) => m.id !== mapId),
  };
}

export function moveMapToFolder(
  data: WorkspaceData,
  mapId: string,
  folderId: string | null,
): WorkspaceData {
  return {
    ...data,
    maps: data.maps.map((m) =>
      m.id === mapId ? { ...m, folderId, updatedAt: Date.now() } : m,
    ),
  };
}

export function toXMindFileName(title: string): string {
  const clean = (title || 'mindmap').trim().replace(/[\\/:*?"<>|]+/g, '_');
  return clean.toLowerCase().endsWith('.xmind') ? clean : `${clean}.xmind`;
}

export function isUntouchedDefaultWorkspace(data: WorkspaceData): boolean {
  if (data.folders.length !== 1 || data.maps.length !== 1) return false;
  const folder = data.folders[0];
  const map = data.maps[0];
  return (
    folder.name === '常用' &&
    !folder.parentId &&
    !map.driveFileId &&
    !map.starred &&
    !map.trashed &&
    (map.title === '中心主題' || map.title === '未命名心智圖') &&
    Math.abs(map.updatedAt - map.createdAt) < 2000
  );
}

export function mergeWorkspaces(
  local: WorkspaceData,
  remote: WorkspaceData,
): WorkspaceData {
  if (isUntouchedDefaultWorkspace(local)) {
    return remote;
  }
  if (isUntouchedDefaultWorkspace(remote)) {
    return local;
  }

  const folderById = new Map<string, WorkspaceFolder>();
  for (const f of remote.folders) {
    folderById.set(f.id, { ...f, parentId: f.parentId ?? null });
  }
  for (const f of local.folders) {
    const existing = folderById.get(f.id);
    if (!existing) {
      folderById.set(f.id, { ...f, parentId: f.parentId ?? null });
    } else if (!existing.driveFolderId && f.driveFolderId) {
      folderById.set(f.id, { ...existing, driveFolderId: f.driveFolderId });
    }
  }

  const mapById = new Map<string, WorkspaceMapItem>();
  for (const m of remote.maps) {
    mapById.set(m.id, m);
  }
  for (const m of local.maps) {
    const existing = mapById.get(m.id);
    if (!existing || m.updatedAt > existing.updatedAt) {
      mapById.set(m.id, {
        ...m,
        driveFileId: m.driveFileId ?? existing?.driveFileId,
      });
    }
  }

  return {
    folders: Array.from(folderById.values()),
    maps: Array.from(mapById.values()),
  };
}
