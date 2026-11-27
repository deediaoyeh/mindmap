import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildShareUrl,
  buildShareUrlSync,
  PUBLIC_ONLINE_SHARE_BASE,
  resolveShareBaseUrl,
  type SharedPackage,
} from '../core/shareUrlCodec';
import { getAttachedChildren } from '../core/topicTree';
import type { Sheet, Topic, TopicTask } from '../core/types';

/* 1. Share & Export Modal */
interface ShareModalProps {
  open: boolean;
  sheetTitle: string;
  sheets: Sheet[];
  onClose: () => void;
  onExportXMind: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportMarkdown: () => void;
  onExportNotebookLM: () => void;
  onPrintPdf: () => void;
  onOpenCloudAI: () => void;
  onCopyMarkdownOutline: () => Promise<void>;
  onPreviewSharedUrl: (url: string) => void;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  open,
  sheetTitle,
  sheets,
  onClose,
  onExportXMind,
  onExportPng,
  onExportSvg,
  onExportMarkdown,
  onExportNotebookLM,
  onPrintPdf,
  onOpenCloudAI,
  onCopyMarkdownOutline,
  onPreviewSharedUrl,
}) => {
  const [tab, setTab] = useState<'publish' | 'export'>('publish');
  const [allowEdit, setAllowEdit] = useState(false);
  const [allowDownload, setAllowDownload] = useState(true);
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [compressedShareUrl, setCompressedShareUrl] = useState<string | null>(
    null,
  );
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const shareInputRef = useRef<HTMLInputElement | null>(null);

  const sharePkg = useMemo<SharedPackage>(
    () => ({
      v: 1,
      title: sheetTitle,
      settings: {
        allowEdit,
        allowDownload,
        ...(usePassword && password.trim()
          ? { password: password.trim() }
          : {}),
      },
      sheets,
    }),
    [sheetTitle, allowEdit, allowDownload, usePassword, password, sheets],
  );

  // Zero-latency synchronous fallback URL computed directly during render so input is NEVER blank!
  const immediateShareUrl = useMemo(() => {
    if (!open) return '';
    try {
      const base =
        typeof window !== 'undefined'
          ? resolveShareBaseUrl(window.location)
          : resolveShareBaseUrl();
      return buildShareUrlSync(base, sharePkg);
    } catch {
      return PUBLIC_ONLINE_SHARE_BASE;
    }
  }, [open, sharePkg]);

  useEffect(() => {
    setCompressedShareUrl(null);
    if (!open) return;
    let cancelled = false;
    const base =
      typeof window !== 'undefined'
        ? resolveShareBaseUrl(window.location)
        : resolveShareBaseUrl();

    // Upgrade asynchronously to deflate-compressed token when smaller.
    void buildShareUrl(base, sharePkg)
      .then((compressedUrl) => {
        if (!cancelled && compressedUrl) {
          setCompressedShareUrl(compressedUrl);
        }
      })
      .catch(() => {
        // Keep immediateShareUrl on any compression error
      });

    return () => {
      cancelled = true;
    };
  }, [open, sharePkg]);

  const shareUrl = compressedShareUrl || immediateShareUrl;

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card share-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="shortcut-modal-title">Share — {sheetTitle}</div>
          <button type="button" className="toolbar-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="share-tabs-bar">
          <button
            type="button"
            className={`share-tab ${tab === 'publish' ? 'active' : ''}`}
            onClick={() => setTab('publish')}
          >
            Publish（分享網址與權限）
          </button>
          <button
            type="button"
            className={`share-tab ${tab === 'export' ? 'active' : ''}`}
            onClick={() => setTab('export')}
          >
            Export（匯出檔案）
          </button>
        </div>

        <div className="modal-body">
          {tab === 'export' ? (
            <div className="export-grid">
              <button
                type="button"
                className="export-card"
                onClick={() => {
                  onExportXMind();
                  onClose();
                }}
              >
                <span className="export-icon">🟧</span>
                <span>XMind (.xmind)</span>
              </button>
              <button
                type="button"
                className="export-card"
                onClick={() => {
                  onExportPng();
                  onClose();
                }}
              >
                <span className="export-icon">🖼</span>
                <span>PNG 圖片</span>
              </button>
              <button
                type="button"
                className="export-card"
                onClick={() => {
                  onExportSvg();
                  onClose();
                }}
              >
                <span className="export-icon">📐</span>
                <span>SVG 向量圖</span>
              </button>
              <button
                type="button"
                className="export-card"
                onClick={() => {
                  onClose();
                  onPrintPdf();
                }}
              >
                <span className="export-icon">📄</span>
                <span>PDF / Print</span>
              </button>
              <button
                type="button"
                className="export-card"
                onClick={() => {
                  onExportMarkdown();
                  onClose();
                }}
              >
                <span className="export-icon">📝</span>
                <span>Markdown (.md)</span>
              </button>
              <button
                type="button"
                className="export-card"
                onClick={() => {
                  onExportNotebookLM();
                  onClose();
                }}
              >
                <span className="export-icon">📓</span>
                <span>NotebookLM (.md)</span>
              </button>
            </div>
          ) : (
            <div className="modal-section">
              <label className="field-label">
                分享連結（已自動編碼，任何人開啟網址皆免登入直接依權限觀看）
                <input
                  ref={shareInputRef}
                  readOnly
                  className="field-input"
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                />
              </label>

              <div className="share-perm-list">
                <label className="share-perm-row">
                  <span>Allow Download（允許觀看者下載 .xmind / PNG）</span>
                  <input
                    type="checkbox"
                    checked={allowDownload}
                    onChange={(e) => setAllowDownload(e.target.checked)}
                  />
                </label>

                <label className="share-perm-row">
                  <span>Allow Editing / Duplicate（允許另存副本編輯）</span>
                  <input
                    type="checkbox"
                    checked={allowEdit}
                    onChange={(e) => setAllowEdit(e.target.checked)}
                  />
                </label>

                <label className="share-perm-row">
                  <span>Password（密碼保護）</span>
                  <input
                    type="checkbox"
                    checked={usePassword}
                    onChange={(e) => setUsePassword(e.target.checked)}
                  />
                </label>

                {usePassword && (
                  <input
                    type="text"
                    className="field-input"
                    placeholder="輸入觀看密碼..."
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                )}
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="toolbar-btn primary"
                  disabled={!shareUrl}
                  onClick={async () => {
                    if (!shareUrl) return;
                    let copied = false;
                    if (navigator.clipboard?.writeText) {
                      try {
                        await navigator.clipboard.writeText(shareUrl);
                        copied = true;
                      } catch {
                        copied = false;
                      }
                    }
                    if (!copied && shareInputRef.current) {
                      shareInputRef.current.focus();
                      shareInputRef.current.select();
                      document.execCommand('copy');
                    }
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2000);
                  }}
                >
                  {copiedLink ? '✓ 已複製分享網址' : '🔗 Copy Link（複製分享網址）'}
                </button>
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={() => {
                    onClose();
                    onPreviewSharedUrl(shareUrl);
                  }}
                >
                  👁 預覽觀看者畫面
                </button>
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={async () => {
                    await onCopyMarkdownOutline();
                    setCopiedMd(true);
                    setTimeout(() => setCopiedMd(false), 2000);
                  }}
                >
                  {copiedMd ? '✓ 已複製大綱' : '複製大綱文字'}
                </button>
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={() => {
                    onClose();
                    onOpenCloudAI();
                  }}
                >
                  ☁️ Google Drive / Gemini
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* 2. Gantt / Task Bottom Drawer */
interface GanttDrawerProps {
  open: boolean;
  rootTopic: Topic;
  onClose: () => void;
  onSelectTopic: (id: string) => void;
  onUpdateTask: (id: string, task: TopicTask) => void;
}

function collectTasks(topic: Topic, out: Topic[] = []): Topic[] {
  if (topic.task || topic.todo) {
    out.push(topic);
  }
  for (const c of getAttachedChildren(topic)) {
    collectTasks(c, out);
  }
  return out;
}

export const GanttDrawer: React.FC<GanttDrawerProps> = ({
  open,
  rootTopic,
  onClose,
  onSelectTopic,
  onUpdateTask,
}) => {
  const tasks = useMemo(() => collectTasks(rootTopic), [rootTopic]);
  if (!open) return null;

  return (
    <div className="gantt-drawer" onClick={(e) => e.stopPropagation()}>
      <div className="gantt-header">
        <span className="gantt-title">Gantt Chart / 任務進度總覽</span>
        <button type="button" className="toolbar-btn" onClick={onClose}>
          關閉 ✕
        </button>
      </div>
      <div className="gantt-body">
        {tasks.length === 0 ? (
          <div className="gantt-empty">
            目前沒有設定任務（Task 或 To-Do）的節點。請選取節點後從「＋ ▾ → Task / To-Do」新增！
          </div>
        ) : (
          <table className="gantt-table">
            <thead>
              <tr>
                <th>Task Name</th>
                <th>Priority</th>
                <th>Progress</th>
                <th>Timeline Bar</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map((t) => {
                const progress =
                  t.task?.progress ?? (t.todo === 'done' ? 100 : 0);
                const priority = t.task?.priority ?? 'P2';
                return (
                  <tr key={t.id} onClick={() => onSelectTopic(t.id)}>
                    <td className="gantt-name">{t.title}</td>
                    <td>
                      <select
                        value={priority}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateTask(t.id, {
                            priority: e.target.value as 'P1' | 'P2' | 'P3',
                            progress,
                          })
                        }
                      >
                        <option value="P1">P1</option>
                        <option value="P2">P2</option>
                        <option value="P3">P3</option>
                      </select>
                    </td>
                    <td>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={10}
                        value={progress}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onUpdateTask(t.id, {
                            priority,
                            progress: Number(e.target.value),
                          })
                        }
                      />{' '}
                      {progress}%
                    </td>
                    <td>
                      <div className="gantt-bar-track">
                        <div
                          className="gantt-bar-fill"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

/* 3. Pitch Mode Presentation Overlay */
interface PitchOverlayProps {
  open: boolean;
  rootTopic: Topic;
  onClose: () => void;
}

function flattenSlides(topic: Topic, out: Topic[] = []): Topic[] {
  out.push(topic);
  for (const c of getAttachedChildren(topic)) {
    if (getAttachedChildren(c).length > 0 || topic.id === 'root') {
      flattenSlides(c, out);
    }
  }
  return out;
}

export const PitchOverlay: React.FC<PitchOverlayProps> = ({
  open,
  rootTopic,
  onClose,
}) => {
  const slides = useMemo(() => flattenSlides(rootTopic), [rootTopic]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (!open) return;
    setIdx(0);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ') {
        setIdx((i) => Math.min(slides.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        setIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, slides.length, onClose]);

  if (!open) return null;
  const current = slides[Math.min(idx, slides.length - 1)] ?? rootTopic;
  const bullets = getAttachedChildren(current);

  return (
    <div className="pitch-overlay">
      <div className="pitch-topbar">
        <span>
          Pitch Mode ({idx + 1} / {slides.length})
        </span>
        <button type="button" className="dash-btn" onClick={onClose}>
          退出簡報 (Esc)
        </button>
      </div>

      <div className="pitch-slide">
        <h1>{current.title}</h1>
        {bullets.length > 0 && (
          <ul className="pitch-bullets">
            {bullets.map((b) => (
              <li key={b.id}>{b.title}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="pitch-controls">
        <button
          type="button"
          className="dash-btn"
          disabled={idx === 0}
          onClick={() => setIdx((i) => Math.max(0, i - 1))}
        >
          ← 上一頁
        </button>
        <button
          type="button"
          className="dash-btn primary"
          disabled={idx >= slides.length - 1}
          onClick={() => setIdx((i) => Math.min(slides.length - 1, i + 1))}
        >
          下一頁 →
        </button>
      </div>
    </div>
  );
};
