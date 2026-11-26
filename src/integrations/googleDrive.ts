const CLIENT_ID_KEY = 'mindmap.gdrive.clientId';
const AUTO_SYNC_KEY = 'mindmap.gdrive.autoSync';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export function getDriveAutoSyncEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(AUTO_SYNC_KEY) === 'true';
}

export function setDriveAutoSyncEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(AUTO_SYNC_KEY, enabled ? 'true' : 'false');
}

export interface DriveFileItem {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }
}

export function getSavedGoogleClientId(): string {
  if (typeof window === 'undefined') return '';
  return (
    window.localStorage.getItem(CLIENT_ID_KEY) ??
    (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ??
    ''
  );
}

export function saveGoogleClientId(clientId: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(CLIENT_ID_KEY, clientId.trim());
}

let gisLoadPromise: Promise<void> | null = null;

function ensureGisLoaded(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('無法載入 Google Identity Services (gsi/client)'));
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestDriveAccessToken(
  clientId: string,
): Promise<string> {
  if (!clientId.trim()) {
    throw new Error('請先設定 Google OAuth Client ID');
  }
  await ensureGisLoaded();

  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(new Error('Google OAuth2 模組尚未就緒'));
      return;
    }

    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error ?? 'Google 授權失敗'));
          return;
        }
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken();
  });
}

export async function saveXMindToGoogleDrive(
  accessToken: string,
  fileName: string,
  blob: Blob,
  existingFileId?: string,
): Promise<DriveFileItem> {
  const safeName = fileName.endsWith('.xmind') ? fileName : `${fileName}.xmind`;
  const metadata = existingFileId
    ? { name: safeName }
    : { name: safeName, mimeType: 'application/vnd.xmind.workbook' };

  const boundary = `mindmap_${Date.now().toString(36)}`;
  const metaPart = JSON.stringify(metadata);
  const fileBuffer = await blob.arrayBuffer();

  const body = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n`,
      `--${boundary}\r\nContent-Type: application/octet-stream\r\n\r\n`,
      fileBuffer,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` },
  );

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,name,modifiedTime,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,webViewLink';

  const res = await fetch(url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive 上傳失敗 (${res.status}): ${errText}`);
  }

  return (await res.json()) as DriveFileItem;
}

export async function listXMindFilesInDrive(
  accessToken: string,
): Promise<DriveFileItem[]> {
  const q = encodeURIComponent("name contains '.xmind' and trashed = false");
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=20&fields=files(id,name,modifiedTime,webViewLink)`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`讀取 Google Drive 檔案列表失敗 (${res.status})`);
  }
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return data.files ?? [];
}

export async function downloadDriveFileBuffer(
  accessToken: string,
  fileId: string,
): Promise<ArrayBuffer> {
  const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`下載 Google Drive 檔案失敗 (${res.status})`);
  }
  return res.arrayBuffer();
}

/**
 * Uploads an arbitrary attachment file to the user's Google Drive (`drive.file` scope)
 * and returns its Drive file metadata (`id`, `name`, `webViewLink`).
 */
export async function uploadAttachmentToGoogleDrive(
  accessToken: string,
  file: File,
): Promise<DriveFileItem> {
  const boundary = `mindmap_att_${Date.now().toString(36)}`;
  const metadata = JSON.stringify({
    name: file.name,
    mimeType: file.type || 'application/octet-stream',
  });
  const fileBuffer = await file.arrayBuffer();

  const body = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
      `--${boundary}\r\nContent-Type: ${file.type || 'application/octet-stream'}\r\n\r\n`,
      fileBuffer,
      `\r\n--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` },
  );

  const url =
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,webViewLink';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body,
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`上傳附檔至 Google Drive 失敗 (${res.status}): ${errText}`);
  }

  return (await res.json()) as DriveFileItem;
}

const WORKSPACE_SYNC_FILENAME = 'mindmap-workspace-sync.json';

export async function pushWorkspaceToGoogleDrive(
  accessToken: string,
  workspaceJson: string,
): Promise<string> {
  const q = encodeURIComponent(
    `name = '${WORKSPACE_SYNC_FILENAME}' and trashed = false`,
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  let existingId: string | undefined;
  if (searchRes.ok) {
    const found = (await searchRes.json()) as { files?: Array<{ id: string }> };
    existingId = found.files?.[0]?.id;
  }

  const boundary = `ws_sync_${Date.now().toString(36)}`;
  const metadata = JSON.stringify({
    name: WORKSPACE_SYNC_FILENAME,
    mimeType: 'application/json',
  });
  const body = new Blob(
    [
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${workspaceJson}\r\n`,
      `--${boundary}--`,
    ],
    { type: `multipart/related; boundary=${boundary}` },
  );

  const uploadUrl = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=multipart&fields=id`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';

  const res = await fetch(uploadUrl, {
    method: existingId ? 'PATCH' : 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
    body,
  });
  if (!res.ok) {
    throw new Error(`同步工作區至 Google Drive 失敗 (${res.status})`);
  }
  const saved = (await res.json()) as { id: string };
  return saved.id;
}

export async function pullWorkspaceFromGoogleDrive(
  accessToken: string,
): Promise<string | null> {
  const q = encodeURIComponent(
    `name = '${WORKSPACE_SYNC_FILENAME}' and trashed = false`,
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime desc&pageSize=1&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!searchRes.ok) {
    throw new Error(`查詢雲端工作區失敗 (${searchRes.status})`);
  }
  const found = (await searchRes.json()) as { files?: Array<{ id: string }> };
  const fileId = found.files?.[0]?.id;
  if (!fileId) return null;

  const dlRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } },
  );
  if (!dlRes.ok) {
    throw new Error(`下載雲端工作區失敗 (${dlRes.status})`);
  }
  return dlRes.text();
}
