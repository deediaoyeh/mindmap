import React, { useEffect, useMemo, useState } from 'react';
import type { TopicAttachment } from '../core/types';

export type ViewerTarget =
  | { kind: 'image'; title: string; dataUrl: string }
  | { kind: 'attachment'; attachment: TopicAttachment };

interface MediaViewerModalProps {
  target: ViewerTarget | null;
  onClose: () => void;
  onDownloadDriveFile?: (driveFileId: string) => Promise<ArrayBuffer>;
}

function inferMimeType(name: string, explicit?: string): string {
  if (explicit && explicit !== 'application/octet-stream') return explicit;
  const lower = name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.md') ||
    lower.endsWith('.markdown') ||
    lower.endsWith('.csv') ||
    lower.endsWith('.log')
  ) {
    return 'text/plain;charset=utf-8';
  }
  if (lower.endsWith('.json')) return 'application/json;charset=utf-8';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    return 'text/html;charset=utf-8';
  }
  return explicit || 'application/octet-stream';
}

function isBrowserViewableMime(mime: string): boolean {
  return (
    mime.startsWith('image/') ||
    mime.startsWith('video/') ||
    mime.startsWith('audio/') ||
    mime.startsWith('text/') ||
    mime.includes('pdf') ||
    mime.includes('json')
  );
}

async function dataUrlToBlob(
  dataUrl: string,
  overrideMime?: string,
): Promise<Blob> {
  const res = await fetch(dataUrl);
  const rawBlob = await res.blob();
  if (overrideMime && overrideMime !== rawBlob.type) {
    return new Blob([await rawBlob.arrayBuffer()], { type: overrideMime });
  }
  return rawBlob;
}

function triggerBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const MediaViewerModal: React.FC<MediaViewerModalProps> = ({
  target,
  onClose,
  onDownloadDriveFile,
}) => {
  const [fitWindow, setFitWindow] = useState(false); // Default false => Original 1:1 size!
  const [copyStatus, setCopyStatus] = useState('');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);
  const [resolvedBlob, setResolvedBlob] = useState<Blob | null>(null);

  const mimeType = useMemo(() => {
    if (!target) return '';
    if (target.kind === 'image') return 'image/png';
    return inferMimeType(target.attachment.name, target.attachment.mimeType);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    setFitWindow(false);
    setCopyStatus('');
    setTextContent(null);
    setResolvedBlob(null);

    let activeUrl: string | null = null;
    let cancelled = false;

    const prepare = async () => {
      try {
        if (target.kind === 'image') {
          const blob = await dataUrlToBlob(target.dataUrl);
          if (cancelled) return;
          setResolvedBlob(blob);
          activeUrl = URL.createObjectURL(blob);
          setBlobUrl(activeUrl);
          return;
        }

        const att = target.attachment;
        let blob: Blob | null = null;
        if (att.dataUrl) {
          blob = await dataUrlToBlob(att.dataUrl, mimeType);
        } else if (att.driveFileId && onDownloadDriveFile) {
          const buf = await onDownloadDriveFile(att.driveFileId);
          blob = new Blob([buf], { type: mimeType });
        }

        if (cancelled || !blob) return;
        setResolvedBlob(blob);
        activeUrl = URL.createObjectURL(blob);
        setBlobUrl(activeUrl);

        if (mimeType.startsWith('text/') || mimeType.includes('json')) {
          const txt = await blob.text();
          if (!cancelled) setTextContent(txt);
        }
      } catch {
        // Ignore preview decode errors
      }
    };

    void prepare();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
      setBlobUrl(null);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [target, mimeType, onClose, onDownloadDriveFile]);

  if (!target) return null;

  const handleCopyImage = async () => {
    if (target.kind !== 'image') return;
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('載入圖片失敗'));
        img.src = target.dataUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 初始化失敗');
      ctx.drawImage(img, 0, 0);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png'),
      );
      if (!pngBlob) throw new Error('PNG 轉換失敗');

      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': pngBlob }),
      ]);
      setCopyStatus('✓ 已複製圖片');
      setTimeout(() => setCopyStatus(''), 2000);
    } catch (err) {
      setCopyStatus(
        err instanceof Error ? `複製失敗：${err.message}` : '複製失敗',
      );
    }
  };

  const handleDownload = async () => {
    if (target.kind === 'image') {
      const blob = resolvedBlob ?? (await dataUrlToBlob(target.dataUrl));
      const safeName = target.title.endsWith('.png')
        ? target.title
        : `${target.title || 'image'}.png`;
      triggerBlobDownload(blob, safeName);
      return;
    }

    const att = target.attachment;
    if (resolvedBlob) {
      triggerBlobDownload(resolvedBlob, att.name);
      return;
    }
    if (att.dataUrl) {
      const blob = await dataUrlToBlob(att.dataUrl, mimeType);
      triggerBlobDownload(blob, att.name);
      return;
    }
    if (att.driveUrl) {
      window.open(att.driveUrl, '_blank', 'noreferrer');
    }
  };

  const handleOpenInBrowserTab = () => {
    if (blobUrl) {
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
    } else if (target.kind === 'attachment' && target.attachment.driveUrl) {
      window.open(target.attachment.driveUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const title =
    target.kind === 'image' ? target.title : target.attachment.name;
  const canPreviewAttachment =
    target.kind === 'attachment' && isBrowserViewableMime(mimeType);

  return (
    <div className="viewer-backdrop" onClick={onClose}>
      <div
        className="viewer-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="viewer-header">
          <span className="viewer-title">{title}</span>
          <div className="viewer-actions">
            {target.kind === 'image' && (
              <>
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={() => setFitWindow((v) => !v)}
                >
                  {fitWindow ? '🔍 放大至原始尺寸 (1:1)' : '📐 適應視窗大小'}
                </button>
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={handleCopyImage}
                >
                  {copyStatus || '📋 複製圖片'}
                </button>
              </>
            )}

            {(blobUrl ||
              (target.kind === 'attachment' && target.attachment.driveUrl)) && (
              <button
                type="button"
                className="toolbar-btn"
                onClick={handleOpenInBrowserTab}
              >
                ↗ 瀏覽器新分頁開啟
              </button>
            )}

            <button
              type="button"
              className="toolbar-btn primary"
              onClick={handleDownload}
            >
              ⬇ 下載
            </button>

            <button type="button" className="toolbar-btn" onClick={onClose}>
              關閉 ✕
            </button>
          </div>
        </header>

        <div className="viewer-stage">
          {target.kind === 'image' ? (
            <img
              src={target.dataUrl}
              alt={target.title}
              className={fitWindow ? 'viewer-img-fit' : 'viewer-img-natural'}
            />
          ) : canPreviewAttachment && blobUrl ? (
            mimeType.startsWith('image/') ? (
              <img
                src={blobUrl}
                alt={title}
                className="viewer-img-natural"
              />
            ) : mimeType.startsWith('video/') ? (
              <video src={blobUrl} controls autoPlay className="viewer-media" />
            ) : mimeType.startsWith('audio/') ? (
              <audio src={blobUrl} controls autoPlay />
            ) : textContent !== null ? (
              <pre className="viewer-text-pre">{textContent}</pre>
            ) : (
              <iframe
                src={blobUrl}
                title={title}
                className="viewer-iframe"
              />
            )
          ) : target.kind === 'attachment' &&
            target.attachment.driveFileId &&
            !blobUrl ? (
            <iframe
              src={`https://drive.google.com/file/d/${target.attachment.driveFileId}/preview`}
              title={title}
              className="viewer-iframe"
            />
          ) : (
            <div className="viewer-fallback">
              <p>此檔案格式（{mimeType}）無法直接內嵌預覽，可點擊上方「⬇ 下載」或「↗ 瀏覽器新分頁開啟」。</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
