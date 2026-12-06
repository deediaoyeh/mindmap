import React, { useState } from 'react';
import {
  downloadDriveFileBuffer,
  getSavedGoogleClientId,
  listXMindFilesInDrive,
  pullWorkspaceFromGoogleDrive,
  pushWorkspaceToGoogleDrive,
  requestDriveAccessToken,
  saveGoogleClientId,
  saveXMindToGoogleDrive,
  type DriveFileItem,
} from '../integrations/googleDrive';

interface IntegrationsModalProps {
  open: boolean;
  onClose: () => void;
  sheetTitle: string;
  driveToken: string | null;
  onDriveTokenChange: (token: string | null) => void;
  autoSyncEnabled: boolean;
  onAutoSyncChange: (enabled: boolean) => void;
  activeDriveFileId?: string;
  onDriveFileLinked: (fileId: string) => void;
  workspaceJson: string;
  onRestoreWorkspaceJson: (jsonText: string) => void;
  onExportXMindBlob: () => Promise<Blob>;
  onImportXMindBuffer: (buffer: ArrayBuffer) => Promise<void>;
}

export const IntegrationsModal: React.FC<IntegrationsModalProps> = ({
  open,
  onClose,
  sheetTitle,
  driveToken,
  onDriveTokenChange,
  autoSyncEnabled,
  onAutoSyncChange,
  activeDriveFileId,
  onDriveFileLinked,
  workspaceJson,
  onRestoreWorkspaceJson,
  onExportXMindBlob,
  onImportXMindBuffer,
}) => {
  const [clientId, setClientId] = useState(getSavedGoogleClientId);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [status, setStatus] = useState<string>('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const ensureDriveToken = async (): Promise<string> => {
    saveGoogleClientId(clientId);
    if (driveToken) return driveToken;
    const token = await requestDriveAccessToken(clientId);
    onDriveTokenChange(token);
    return token;
  };

  const handleSaveToDrive = async () => {
    setBusy(true);
    setStatus('正在連線 Google Drive 並上傳 .xmind...');
    try {
      const token = await ensureDriveToken();
      const blob = await onExportXMindBlob();
      const saved = await saveXMindToGoogleDrive(
        token,
        sheetTitle,
        blob,
        activeDriveFileId,
      );
      onDriveFileLinked(saved.id);
      setStatus(`已儲存至 Google Drive：${saved.name}`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Google Drive 上傳失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleListDrive = async () => {
    setBusy(true);
    setStatus('正在讀取 Google Drive 中的 .xmind 檔案...');
    try {
      const token = await ensureDriveToken();
      const files = await listXMindFilesInDrive(token);
      setDriveFiles(files);
      setStatus(
        files.length > 0
          ? `找到 ${files.length} 個 .xmind 檔案`
          : '目前沒有找到 .xmind 檔案',
      );
    } catch (err) {
      setStatus(err instanceof Error ? err.message : '讀取列表失敗');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenDriveFile = async (file: DriveFileItem) => {
    setBusy(true);
    setStatus(`正在下載 ${file.name}...`);
    try {
      const token = await ensureDriveToken();
      const buf = await downloadDriveFileBuffer(token, file.id);
      await onImportXMindBuffer(buf);
      onDriveFileLinked(file.id);
      setStatus(`已開啟：${file.name}`);
      onClose();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : '開啟失敗');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="shortcut-modal-title">☁️ Google Drive 雲端硬碟同步</div>
          <button type="button" className="toolbar-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="modal-section">
            <label className="field-label">
              Google OAuth Client ID（用於儲存 .xmind 與拖曳附檔至雲端硬碟）
              <input
                className="field-input"
                type="text"
                placeholder="xxxx.apps.googleusercontent.com"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
              />
            </label>
            <p className="field-hint">
              於 Google Cloud Console 啟用 Google Drive API，並將本機{' '}
              <code>http://localhost:5188</code> 與遠端{' '}
              <code>https://deediao.tw</code> 加入已授權的 JavaScript 來源，即可雙向同步心智圖與附檔。
            </p>

            <div className="modal-actions">
              <button
                type="button"
                className="toolbar-btn primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setStatus('正在推送整個工作區至 Google Drive...');
                  try {
                    const token = await ensureDriveToken();
                    await pushWorkspaceToGoogleDrive(token, workspaceJson);
                    setStatus('✓ 已將完整工作區同步至 Google Drive！');
                  } catch (err) {
                    setStatus(
                      err instanceof Error ? err.message : '推送工作區失敗',
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                ☁️ 推送完整工作區到雲端
              </button>
              <button
                type="button"
                className="toolbar-btn"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setStatus('正在從 Google Drive 載入同步工作區...');
                  try {
                    const token = await ensureDriveToken();
                    const remoteJson = await pullWorkspaceFromGoogleDrive(token);
                    if (!remoteJson) {
                      setStatus('雲端尚無同步工作區紀錄');
                    } else {
                      onRestoreWorkspaceJson(remoteJson);
                      setStatus('✓ 已從 Google Drive 同步更新工作區！');
                    }
                  } catch (err) {
                    setStatus(
                      err instanceof Error ? err.message : '拉取工作區失敗',
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                📥 從雲端拉取同步工作區
              </button>
            </div>

            <label className="autosync-toggle">
              <input
                type="checkbox"
                checked={autoSyncEnabled}
                onChange={async (e) => {
                  const checked = e.target.checked;
                  onAutoSyncChange(checked);
                  if (checked && !driveToken && clientId.trim()) {
                    try {
                      await ensureDriveToken();
                      setStatus('已授權並啟用 Google Drive 自動同步！');
                    } catch (err) {
                      setStatus(
                        err instanceof Error ? err.message : '授權失敗',
                      );
                    }
                  }
                }}
              />
              <span>
                編輯時自動同步到 Google Drive（{driveToken ? '已連線' : '待登入授權'}）
              </span>
            </label>

            <div className="modal-actions">
              <button
                type="button"
                className="toolbar-btn primary"
                disabled={busy}
                onClick={handleSaveToDrive}
              >
                {activeDriveFileId
                  ? '更新雲端 .xmind 檔案'
                  : '儲存 .xmind 到 Google Drive'}
              </button>
              <button
                type="button"
                className="toolbar-btn"
                disabled={busy}
                onClick={handleListDrive}
              >
                瀏覽 Drive 中的 .xmind
              </button>
            </div>

            {driveFiles.length > 0 && (
              <ul className="drive-file-list">
                {driveFiles.map((f) => (
                  <li key={f.id} className="drive-file-item">
                    <span>{f.name}</span>
                    <button
                      type="button"
                      className="toolbar-btn"
                      disabled={busy}
                      onClick={() => handleOpenDriveFile(f)}
                    >
                      開啟
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {status && <div className="modal-status">{status}</div>}
        </div>
      </div>
    </div>
  );
};
