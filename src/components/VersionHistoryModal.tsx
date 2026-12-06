import React, { useState } from 'react';
import type { MapVersionSnapshot } from '../core/workspaceStore';

interface VersionHistoryModalProps {
  open: boolean;
  mapTitle: string;
  versions: MapVersionSnapshot[];
  onClose: () => void;
  onSaveVersion: (label: string) => void;
  onRestoreVersion: (versionId: string) => void;
  onDeleteVersion: (versionId: string) => void;
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({
  open,
  mapTitle,
  versions,
  onClose,
  onSaveVersion,
  onRestoreVersion,
  onDeleteVersion,
}) => {
  const [label, setLabel] = useState('');

  if (!open) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveVersion(label.trim());
    setLabel('');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card version-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h2>版本紀錄 · {mapTitle}</h2>
            <p className="modal-subtitle">
              儲存心智圖快照，隨時還原至先前版本（還原前會自動備份當前狀態）。
            </p>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <form className="version-save-form" onSubmit={handleSave}>
          <input
            type="text"
            className="version-label-input"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="輸入版本備註（可留空，例如：初稿完成）"
          />
          <button type="submit" className="dash-btn primary">
            💾 儲存目前版本
          </button>
        </form>

        <div className="version-list">
          {versions.length === 0 ? (
            <div className="version-empty">
              尚未儲存任何版本快照。點擊上方「儲存目前版本」即可建立第一筆紀錄。
            </div>
          ) : (
            versions.map((v, idx) => (
              <div key={v.id} className="version-item">
                <div className="version-item-meta">
                  <div className="version-item-title">
                    <span className="version-tag">
                      {idx === 0 ? '最新快照' : `快照 #${versions.length - idx}`}
                    </span>
                    <strong>{v.label}</strong>
                  </div>
                  <div className="version-item-time">
                    {new Date(v.createdAt).toLocaleString('zh-TW', {
                      hour12: false,
                    })}{' '}
                    · {v.sheets.length} 個工作表
                  </div>
                </div>
                <div className="version-item-actions">
                  <button
                    type="button"
                    className="dash-btn"
                    onClick={() => onRestoreVersion(v.id)}
                  >
                    ↩ 還原
                  </button>
                  <button
                    type="button"
                    className="dash-btn danger"
                    title="刪除此版本"
                    onClick={() => onDeleteVersion(v.id)}
                  >
                    🗑
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
