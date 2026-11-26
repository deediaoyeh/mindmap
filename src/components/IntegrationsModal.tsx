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
import {
  expandTopicWithGemini,
  getSavedGeminiApiKey,
  saveGeminiApiKey,
} from '../integrations/geminiNotebook';

interface IntegrationsModalProps {
  open: boolean;
  onClose: () => void;
  sheetTitle: string;
  selectedTopicTitle: string;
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
  onExportNotebookLMMarkdown: () => void;
  onCopyNotebookLMMarkdown: () => Promise<void>;
  onImportMarkdownText: (md: string) => void;
  onAddGeminiSubtopics: (titles: string[]) => void;
}

export const IntegrationsModal: React.FC<IntegrationsModalProps> = ({
  open,
  onClose,
  sheetTitle,
  selectedTopicTitle,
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
  onExportNotebookLMMarkdown,
  onCopyNotebookLMMarkdown,
  onImportMarkdownText,
  onAddGeminiSubtopics,
}) => {
  const [tab, setTab] = useState<'drive' | 'gemini'>('drive');
  const [clientId, setClientId] = useState(getSavedGoogleClientId);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [geminiKey, setGeminiKey] = useState(getSavedGeminiApiKey);
  const [mdPaste, setMdPaste] = useState('');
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

  const handleGeminiExpand = async () => {
    setBusy(true);
    saveGeminiApiKey(geminiKey);
    setStatus(`Gemini 正在為「${selectedTopicTitle}」發想子主題...`);
    try {
      const suggestions = await expandTopicWithGemini(
        geminiKey,
        selectedTopicTitle,
        [],
      );
      if (suggestions.length === 0) {
        setStatus('Gemini 沒有回傳子主題');
      } else {
        onAddGeminiSubtopics(suggestions);
        setStatus(`已新增 ${suggestions.length} 個 AI 子主題！`);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Gemini 呼叫失敗');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-tabs">
            <button
              type="button"
              className={`modal-tab ${tab === 'drive' ? 'active' : ''}`}
              onClick={() => setTab('drive')}
            >
              Google Drive 雲端同步
            </button>
            <button
              type="button"
              className={`modal-tab ${tab === 'gemini' ? 'active' : ''}`}
              onClick={() => setTab('gemini')}
            >
              Gemini / NotebookLM
            </button>
          </div>
          <button type="button" className="toolbar-btn" onClick={onClose}>
            關閉
          </button>
        </div>

        <div className="modal-body">
          {tab === 'drive' ? (
            <div className="modal-section">
              <label className="field-label">
                Google OAuth Client ID（用於瀏覽器端授權存取 Drive）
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
                <code>http://localhost:5173</code> 與線上版{' '}
                <code>https://deediaoyeh.github.io</code> 加入已授權的 JavaScript 來源，即可跨本機與網頁版雙向同步整個工作區！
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
                      setStatus('✓ 已將完整工作區（所有資料夾與心智圖）同步至 Google Drive！');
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
                        setStatus('✓ 已從 Google Drive 同步更新本機工作區！');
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
          ) : (
            <div className="modal-section">
              <div className="subsection">
                <h4>Google NotebookLM 雙向銜接</h4>
                <p className="field-hint">
                  將心智圖匯出為結構化 Markdown 作為 NotebookLM 資料來源，或直接貼上 NotebookLM / Gemini 產生的大綱轉成心智圖。
                </p>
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
                    onClick={onExportNotebookLMMarkdown}
                  >
                    下載 NotebookLM 來源 (.md)
                  </button>
                  <button
                    type="button"
                    className="toolbar-btn"
                    onClick={async () => {
                      await onCopyNotebookLMMarkdown();
                      setStatus('已複製 NotebookLM 格式 Markdown 到剪貼簿！');
                    }}
                  >
                    複製大綱到剪貼簿
                  </button>
                  <a
                    className="toolbar-btn link-btn"
                    href="https://notebooklm.google.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    開啟 NotebookLM ↗
                  </a>
                </div>

                <textarea
                  className="field-textarea"
                  rows={5}
                  placeholder="貼上 Gemini 或 NotebookLM 產生的 Markdown 大綱（支援 # 標題與 - 清單）..."
                  value={mdPaste}
                  onChange={(e) => setMdPaste(e.target.value)}
                />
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
                    className="toolbar-btn"
                    disabled={!mdPaste.trim()}
                    onClick={() => {
                      onImportMarkdownText(mdPaste);
                      setMdPaste('');
                      onClose();
                    }}
                  >
                    從貼上的 Markdown 建立心智圖
                  </button>
                </div>
              </div>

              <hr className="divider" />

              <div className="subsection">
                <h4>Gemini AI 自動延伸節點</h4>
                <label className="field-label">
                  Gemini API Key（僅儲存於本機瀏覽器）
                  <input
                    className="field-input"
                    type="password"
                    placeholder="AIza..."
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                  />
                </label>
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
                    onClick={handleGeminiExpand}
                  >
                    AI 延伸「{selectedTopicTitle}」子主題
                  </button>
                </div>
              </div>
            </div>
          )}

          {status && <div className="modal-status">{status}</div>}
        </div>
      </div>
    </div>
  );
};
