import React, { useState } from 'react';
import type { Sheet } from '../core/types';

export type EditorDisplayMode = 'mindmap' | 'outliner';

const ZOOM_PRESETS = [20, 50, 80, 100, 120, 150, 200, 300, 400, 500];

interface BottomStatusBarProps {
  sheets: Sheet[];
  activeSheetIndex: number;
  scale: number;
  displayMode: EditorDisplayMode;
  onSelectSheet: (index: number) => void;
  onAddSheet: () => void;
  onRenameSheet: (index: number) => void;
  onDuplicateSheet: (index: number) => void;
  onDeleteSheet: (index: number) => void;
  onSaveSheetAsMap: (index: number) => void;
  onCopySheetLink: (index: number) => void;
  onSetZoomPercent: (percent: number) => void;
  onFitMap: () => void;
  onToggleDisplayMode: () => void;
}

export const BottomStatusBar: React.FC<BottomStatusBarProps> = ({
  sheets,
  activeSheetIndex,
  scale,
  displayMode,
  onSelectSheet,
  onAddSheet,
  onRenameSheet,
  onDuplicateSheet,
  onDeleteSheet,
  onSaveSheetAsMap,
  onCopySheetLink,
  onSetZoomPercent,
  onFitMap,
  onToggleDisplayMode,
}) => {
  const [sheetMenuIdx, setSheetMenuIdx] = useState<number | null>(null);
  const [zoomMenuOpen, setZoomMenuOpen] = useState(false);

  return (
    <footer
      className="bottom-status-bar"
      onClick={(e) => {
        e.stopPropagation();
        setSheetMenuIdx(null);
        setZoomMenuOpen(false);
      }}
    >
      {/* Bottom-Left: Multi-Sheet Tabs */}
      <div className="sheet-tabs-group">
        {sheets.map((s, idx) => {
          const isActive = idx === activeSheetIndex;
          return (
            <div key={s.id} className="sheet-tab-anchor">
              <div
                className={`sheet-tab ${isActive ? 'active' : ''}`}
                onClick={() => onSelectSheet(idx)}
                onDoubleClick={() => onRenameSheet(idx)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onSelectSheet(idx);
                  setZoomMenuOpen(false);
                  setSheetMenuIdx((cur) => (cur === idx ? null : idx));
                }}
              >
                <span className="sheet-tab-label">{s.title}</span>
                {isActive && (
                  <button
                    type="button"
                    className="sheet-tab-caret"
                    aria-label="分頁選單"
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomMenuOpen(false);
                      setSheetMenuIdx((cur) => (cur === idx ? null : idx));
                    }}
                  >
                    ⌄
                  </button>
                )}
              </div>

              {sheetMenuIdx === idx && (
                <div
                  className="upward-popover sheet-popover"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="context-item"
                    onClick={() => {
                      setSheetMenuIdx(null);
                      onCopySheetLink(idx);
                    }}
                  >
                    <span>Copy link</span>
                  </button>
                  <div className="context-divider" />
                  <button
                    type="button"
                    className="context-item"
                    onClick={() => {
                      setSheetMenuIdx(null);
                      onRenameSheet(idx);
                    }}
                  >
                    <span>Rename</span>
                  </button>
                  <button
                    type="button"
                    className="context-item"
                    onClick={() => {
                      setSheetMenuIdx(null);
                      onDuplicateSheet(idx);
                    }}
                  >
                    <span>Duplicate</span>
                  </button>
                  <div className="context-divider" />
                  <button
                    type="button"
                    className="context-item danger"
                    disabled={sheets.length <= 1}
                    onClick={() => {
                      setSheetMenuIdx(null);
                      onDeleteSheet(idx);
                    }}
                  >
                    <span>Delete</span>
                  </button>
                  <div className="context-divider" />
                  <button
                    type="button"
                    className="context-item"
                    disabled={sheets.length <= 1}
                    onClick={() => {
                      setSheetMenuIdx(null);
                      onSaveSheetAsMap(idx);
                    }}
                  >
                    <span>Save Sheet as a Map</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}

        <span className="status-sep" />
        <button
          type="button"
          className="sheet-add-btn"
          data-tooltip="新增分頁 (New Sheet)"
          onClick={onAddSheet}
        >
          ＋
        </button>
      </div>

      {/* Bottom-Right: Zoom Preset Menu + Outliner / Mindmap Mode Switch */}
      <div className="status-right-group">
        {displayMode === 'mindmap' && (
          <>
            <div className="sheet-tab-anchor">
              <button
                type="button"
                className={`zoom-preset-btn ${zoomMenuOpen ? 'active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSheetMenuIdx(null);
                  setZoomMenuOpen((v) => !v);
                }}
              >
                <span>{Math.round(scale * 100)}%</span>
                <span className="zoom-caret">⌄</span>
              </button>

              {zoomMenuOpen && (
                <div
                  className="upward-popover zoom-popover"
                  onClick={(e) => e.stopPropagation()}
                >
                  {ZOOM_PRESETS.map((pct) => (
                    <button
                      key={pct}
                      type="button"
                      className="context-item"
                      onClick={() => {
                        setZoomMenuOpen(false);
                        onSetZoomPercent(pct);
                      }}
                    >
                      <span>{pct}%</span>
                    </button>
                  ))}
                  <div className="context-divider" />
                  <button
                    type="button"
                    className="context-item"
                    onClick={() => {
                      setZoomMenuOpen(false);
                      onFitMap();
                    }}
                  >
                    <span>Fit Map</span>
                  </button>
                </div>
              )}
            </div>
            <span className="status-sep" />
          </>
        )}

        <button
          type="button"
          className="mode-switch-btn"
          onClick={onToggleDisplayMode}
          data-tooltip={
            displayMode === 'mindmap'
              ? '切換為大綱模式 (Outliner)'
              : '切換回心智圖模式 (Mindmap)'
          }
        >
          {displayMode === 'mindmap' ? 'Outliner' : 'Mindmap'}
        </button>
      </div>
    </footer>
  );
};
