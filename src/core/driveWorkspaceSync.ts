import type { SecurityConfig } from './auth';
import {
  getMapSheets,
  toXMindFileName,
  type WorkspaceData,
  type WorkspaceFolder,
  type WorkspaceMapItem,
} from './workspaceStore';
import { exportSheetsToXMindBlob } from './xmindCodec';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const DRIVE_ROOT_FOLDER_NAME = 'XMind_Studio';
export const DRIVE_WORKSPACE_SYNC_FILE = 'mindmap-workspace-sync.json';
export const DRIVE_SECURITY_CONFIG_FILE = '.mindmap-security.json';

function escapeDriveQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function driveFetch(
  url: string,
  token: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...init, headers });
}

async function findDriveItem(
  token: string,
  name: string,
  parentId?: string,
  mimeType?: string,
): Promise<string | null> {
  const parts = [
    `name = '${escapeDriveQuery(name)}'`,
    'trashed = false',
    parentId ? `'${parentId}' in parents` : `'root' in parents`,
  ];
  if (mimeType) {
    parts.push(`mimeType = '${mimeType}'`);
  }
  const q = encodeURIComponent(parts.join(' and '));
  const res = await driveFetch(
    `${DRIVE_API}/files?q=${q}&pageSize=1&fields=files(id,name)&orderBy=modifiedTime desc`,
    token,
  );
  if (!res.ok) {
    throw new Error(`Google Drive 查詢失敗 (${res.status})`);
  }
  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id ?? null;
}

async function createDriveFolder(
  token: string,
  name: string,
  parentId?: string,
): Promise<string> {
  const body: Record<string, unknown> = {
    name,
    mimeType: FOLDER_MIME,
  };
  if (parentId) body.parents = [parentId];
  const res = await driveFetch(`${DRIVE_API}/files`, token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`建立 Google Drive 資料夾失敗 (${res.status})`);
  }
  const data = (await res.json()) as { id: string };
  return data.id;
}

export async function ensureStudioRootFolder(token: string): Promise<string> {
  const existing = await findDriveItem(
    token,
    DRIVE_ROOT_FOLDER_NAME,
    undefined,
    FOLDER_MIME,
  );
  if (existing) return existing;
  return createDriveFolder(token, DRIVE_ROOT_FOLDER_NAME);
}

async function uploadMultipartFile(
  token: string,
  name: string,
  mimeType: string,
  payload: Blob | string,
  parentId: string,
  existingId?: string | null,
): Promise<string> {
  const boundary = `xmind_${Date.now().toString(36)}`;
  const metadata = existingId
    ? { name }
    : { name, mimeType, parents: [parentId] };

  const body = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`,
      `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
      payload,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` },
  );

  const url = existingId
    ? `${DRIVE_UPLOAD_API}/files/${encodeURIComponent(existingId)}?uploadType=multipart&fields=id`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id`;

  const res = await driveFetch(url, token, {
    method: existingId ? 'PATCH' : 'POST',
    body,
  });
  if (!res.ok) {
    throw new Error(`上傳至 Google Drive 失敗 (${res.status})`);
  }
  const data = (await res.json()) as { id: string };
  return data.id;
}

export async function pullSecurityConfigFromDrive(
  token: string,
): Promise<SecurityConfig | null> {
  const rootId = await ensureStudioRootFolder(token);
  const fileId = await findDriveItem(
    token,
    DRIVE_SECURITY_CONFIG_FILE,
    rootId,
  );
  if (!fileId) return null;

  const res = await driveFetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
    token,
  );
  if (!res.ok) return null;
  try {
    const parsed = (await res.json()) as SecurityConfig;
    return parsed && parsed.version === 1 && parsed.passwordHashB64
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export async function pushSecurityConfigToDrive(
  token: string,
  config: SecurityConfig,
): Promise<string> {
  const rootId = await ensureStudioRootFolder(token);
  const existingId = await findDriveItem(
    token,
    DRIVE_SECURITY_CONFIG_FILE,
    rootId,
  );
  return uploadMultipartFile(
    token,
    DRIVE_SECURITY_CONFIG_FILE,
    'application/json',
    JSON.stringify(config, null, 2),
    rootId,
    existingId,
  );
}

export async function pullWorkspaceFromDrive(
  token: string,
): Promise<WorkspaceData | null> {
  const rootId = await ensureStudioRootFolder(token);
  const fileId = await findDriveItem(
    token,
    DRIVE_WORKSPACE_SYNC_FILE,
    rootId,
  );
  if (!fileId) return null;

  const res = await driveFetch(
    `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`,
    token,
  );
  if (!res.ok) {
    throw new Error(`下載雲端工作區失敗 (${res.status})`);
  }
  const parsed = (await res.json()) as WorkspaceData;
  if (
    !parsed ||
    !Array.isArray(parsed.folders) ||
    !Array.isArray(parsed.maps)
  ) {
    return null;
  }
  return {
    folders: parsed.folders.map((f) => ({
      ...f,
      parentId: f.parentId ?? null,
    })),
    maps: parsed.maps,
  };
}

async function resolveDriveFolderTree(
  token: string,
  rootId: string,
  folders: WorkspaceFolder[],
): Promise<Map<string, string>> {
  const resolved = new Map<string, string>();
  const pending = [...folders];
  let guard = 0;

  while (pending.length > 0 && guard < folders.length + 2) {
    guard += 1;
    const nextPending: WorkspaceFolder[] = [];
    for (const folder of pending) {
      if (folder.driveFolderId) {
        resolved.set(folder.id, folder.driveFolderId);
        continue;
      }
      const parentDriveId = folder.parentId
        ? resolved.get(folder.parentId)
        : rootId;
      if (folder.parentId && !parentDriveId) {
        nextPending.push(folder);
        continue;
      }
      const targetParent = parentDriveId ?? rootId;
      const existing = await findDriveItem(
        token,
        folder.name,
        targetParent,
        FOLDER_MIME,
      );
      const id =
        existing ?? (await createDriveFolder(token, folder.name, targetParent));
      resolved.set(folder.id, id);
    }
    if (nextPending.length === pending.length) break;
    pending.splice(0, pending.length, ...nextPending);
  }
  return resolved;
}

export async function pushWorkspaceToDrive(
  token: string,
  workspace: WorkspaceData,
  appVersion: string,
  activeMapId?: string | null,
): Promise<WorkspaceData> {
  const rootId = await ensureStudioRootFolder(token);
  const folderDriveIds = await resolveDriveFolderTree(
    token,
    rootId,
    workspace.folders,
  );

  const updatedFolders = workspace.folders.map((f) => ({
    ...f,
    driveFolderId: folderDriveIds.get(f.id) ?? f.driveFolderId,
  }));

  const mapsToUpload = workspace.maps.filter(
    (m) =>
      !m.trashed &&
      (m.id === activeMapId ||
        !m.driveFileId ||
        !m.syncedUpdatedAt ||
        m.updatedAt > m.syncedUpdatedAt),
  );
  const uploadedIds = new Map<string, string>();
  const now = Date.now();

  for (const map of mapsToUpload) {
    const parentDriveId =
      (map.folderId ? folderDriveIds.get(map.folderId) : undefined) ?? rootId;
    const blob = await exportSheetsToXMindBlob(getMapSheets(map), appVersion);
    const fileName = toXMindFileName(map.title);
    const fileId = await uploadMultipartFile(
      token,
      fileName,
      'application/vnd.xmind.workbook',
      blob,
      parentDriveId,
      map.driveFileId,
    );
    uploadedIds.set(map.id, fileId);
  }

  const updatedMaps: WorkspaceMapItem[] = workspace.maps.map((m) =>
    uploadedIds.has(m.id)
      ? {
          ...m,
          driveFileId: uploadedIds.get(m.id),
          syncedUpdatedAt: Math.max(m.updatedAt, now),
        }
      : m,
  );

  const nextWorkspace: WorkspaceData = {
    folders: updatedFolders,
    maps: updatedMaps,
  };

  const syncFileId = await findDriveItem(
    token,
    DRIVE_WORKSPACE_SYNC_FILE,
    rootId,
  );
  await uploadMultipartFile(
    token,
    DRIVE_WORKSPACE_SYNC_FILE,
    'application/json',
    JSON.stringify(nextWorkspace),
    rootId,
    syncFileId,
  );

  return nextWorkspace;
}
