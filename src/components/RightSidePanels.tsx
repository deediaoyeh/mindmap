import React, { useMemo, useState } from 'react';
import {
  getIllustrationCatalog,
  getMarkerCatalog,
  getStickerCatalog,
  type AssetCategory,
} from '../core/assetCatalog';
import { getAttachedChildren } from '../core/topicTree';
import type { LayoutDirection, Topic, TopicStyle } from '../core/types';

export type RightPanelMode = 'marker' | 'format' | 'comments' | null;

interface RightSidePanelsProps {
  mode: RightPanelMode;
  rootTopic: Topic;
  selectedTopic: Topic;
  currentDirection: LayoutDirection;
  onClose: () => void;
  onSelectTopic: (id: string) => void;
  onUpdateStyle: (style: TopicStyle | undefined) => void;
  onSetMarker: (marker: string | undefined) => void;
  onSetSticker: (sticker: string | undefined) => void;
  onSetIllustration: (illustration: string | undefined) => void;
  onSetComment: (id: string, comment: string | undefined) => void;
  onChangeDirection: (dir: LayoutDirection) => void;
  onOpenNoteEditor?: (id: string) => void;
}

const COLOR_SWATCHES = [
  '#ffffff',
  '#fee2e2',
  '#ffedd5',
  '#fef9c3',
  '#dcfce7',
  '#dbeafe',
  '#ede9fe',
  '#0f172a',
  '#ef4444',
  '#f97316',
  '#10b981',
  '#2563eb',
  '#7c3aed',
];

function collectCommentedTopics(topic: Topic, out: Topic[] = []): Topic[] {
  if (
    topic.comment ||
    topic.notes?.plain?.content ||
    topic.notes?.realHTML?.content
  ) {
    out.push(topic);
  }
  for (const c of getAttachedChildren(topic)) {
    collectCommentedTopics(c, out);
  }
  return out;
}

const CategorizedAssetGrid: React.FC<{
  categories: AssetCategory[];
  selectedValue?: string;
  clearLabel: string;
  searchPlaceholder: string;
  itemSize: number;
  onSelect: (dataUrl: string | undefined) => void;
}> = ({
  categories,
  selectedValue,
  clearLabel,
  searchPlaceholder,
  itemSize,
  onSelect,
}) => {
  const [query, setQuery] = useState('');
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>(
    {},
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories
      .map((cat) => ({
        ...cat,
        items: cat.name.toLowerCase().includes(q)
          ? cat.items
          : cat.items.filter((it) => it.label.toLowerCase().includes(q)),
      }))
      .filter((cat) => cat.items.length > 0);
  }, [categories, query]);

  const totalCount = useMemo(
    () => categories.reduce((sum, c) => sum + c.items.length, 0),
    [categories],
  );

  return (
    <>
      <div className="cc0-catalog-meta">
        <span>CC0 1.0 無著作權爭議圖庫</span>
        <span>共 {totalCount} 款</span>
      </div>

      <input
        type="search"
        className="field-input"
        placeholder={searchPlaceholder}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <button
        type="button"
        className="side-full-btn"
        onClick={() => onSelect(undefined)}
      >
        {clearLabel}
      </button>

      {filtered.map((cat) => {
        const isCollapsed = Boolean(collapsedCats[cat.id]) && !query.trim();
        return (
          <div key={cat.id} className="side-group">
            <button
              type="button"
              className="cat-collapse-header"
              onClick={() =>
                setCollapsedCats((prev) => ({
                  ...prev,
                  [cat.id]: !prev[cat.id],
                }))
              }
            >
              <span>
                {isCollapsed ? '▸' : '▾'} {cat.name}
              </span>
              <span className="cat-count">{cat.items.length}</span>
            </button>

            {!isCollapsed && (
              <div className="marker-grid">
                {cat.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`asset-thumb-btn ${selectedValue === item.dataUrl ? 'selected' : ''}`}
                    style={{ width: itemSize + 10, height: itemSize + 10 }}
                    title={item.label}
                    onClick={() => onSelect(item.dataUrl)}
                  >
                    <img
                      src={item.dataUrl}
                      alt={item.label}
                      width={itemSize}
                      height={itemSize}
                      loading="lazy"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};

export const RightSidePanels: React.FC<RightSidePanelsProps> = ({
  mode,
  rootTopic,
  selectedTopic,
  currentDirection,
  onClose,
  onSelectTopic,
  onUpdateStyle,
  onSetMarker,
  onSetSticker,
  onSetIllustration,
  onSetComment,
  onChangeDirection,
  onOpenNoteEditor,
}) => {
  const [markerTab, setMarkerTab] = useState<
    'marker' | 'sticker' | 'illustration'
  >('marker');
  const [formatTab, setFormatTab] = useState<'style' | 'map'>('style');
  const [commentDraft, setCommentDraft] = useState('');

  const markerCats = useMemo(() => getMarkerCatalog(), []);
  const stickerCats = useMemo(() => getStickerCatalog(), []);
  const illustrationCats = useMemo(() => getIllustrationCatalog(), []);

  const commentedList = useMemo(
    () => collectCommentedTopics(rootTopic),
    [rootTopic],
  );

  if (!mode) return null;

  const curStyle = selectedTopic.style ?? {};

  return (
    <aside className="right-side-panel" onClick={(e) => e.stopPropagation()}>
      {mode === 'marker' && (
        <>
          <div className="side-panel-tabs">
            <button
              type="button"
              className={`side-tab ${markerTab === 'marker' ? 'active' : ''}`}
              onClick={() => setMarkerTab('marker')}
            >
              Marker
            </button>
            <button
              type="button"
              className={`side-tab ${markerTab === 'sticker' ? 'active' : ''}`}
              onClick={() => setMarkerTab('sticker')}
            >
              Sticker
            </button>
            <button
              type="button"
              className={`side-tab ${markerTab === 'illustration' ? 'active' : ''}`}
              onClick={() => setMarkerTab('illustration')}
            >
              Illustration
            </button>
            <button type="button" className="side-close" onClick={onClose}>
              ✕
            </button>
          </div>

          <div className="side-panel-body">
            {markerTab === 'marker' && (
              <CategorizedAssetGrid
                categories={markerCats}
                selectedValue={selectedTopic.marker}
                clearLabel="清除節點標記"
                searchPlaceholder="搜尋 246 款標記..."
                itemSize={24}
                onSelect={onSetMarker}
              />
            )}

            {markerTab === 'sticker' && (
              <CategorizedAssetGrid
                categories={stickerCats}
                selectedValue={selectedTopic.sticker}
                clearLabel="清除貼紙"
                searchPlaceholder="搜尋 254 款貼紙..."
                itemSize={30}
                onSelect={onSetSticker}
              />
            )}

            {markerTab === 'illustration' && (
              <CategorizedAssetGrid
                categories={illustrationCats}
                selectedValue={selectedTopic.illustration}
                clearLabel="清除插圖"
                searchPlaceholder="搜尋 240 款向量插圖..."
                itemSize={36}
                onSelect={onSetIllustration}
              />
            )}
          </div>
        </>
      )}

      {mode === 'format' && (
        <>
          <div className="side-panel-tabs">
            <button
              type="button"
              className={`side-tab ${formatTab === 'style' ? 'active' : ''}`}
              onClick={() => setFormatTab('style')}
            >
              Style
            </button>
            <button
              type="button"
              className={`side-tab ${formatTab === 'map' ? 'active' : ''}`}
              onClick={() => setFormatTab('map')}
            >
              Map
            </button>
            <button type="button" className="side-close" onClick={onClose}>
              ✕
            </button>
          </div>

          <div className="side-panel-body">
            {formatTab === 'style' ? (
              <>
                <div className="side-selected-card">{selectedTopic.title}</div>

                <div className="side-group">
                  <div className="side-group-label">▾ Fill（填滿顏色）</div>
                  <div className="swatch-row">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className="color-swatch"
                        style={{ background: c }}
                        onClick={() => onUpdateStyle({ ...curStyle, fill: c })}
                      />
                    ))}
                  </div>
                </div>

                <div className="side-group">
                  <div className="side-group-label">▾ Border（邊框顏色）</div>
                  <div className="swatch-row">
                    {COLOR_SWATCHES.map((c) => (
                      <button
                        key={c}
                        type="button"
                        className="color-swatch"
                        style={{ background: c }}
                        onClick={() => onUpdateStyle({ ...curStyle, border: c })}
                      />
                    ))}
                  </div>
                </div>

                <div className="side-group">
                  <div className="side-group-label">▾ Text（文字樣式與顏色）</div>
                  <div className="text-style-btns">
                    <button
                      type="button"
                      className={`toolbar-btn ${curStyle.bold ? 'primary' : ''}`}
                      onClick={() =>
                        onUpdateStyle({ ...curStyle, bold: !curStyle.bold })
                      }
                    >
                      <strong>B</strong> 粗體
                    </button>
                    <button
                      type="button"
                      className={`toolbar-btn ${curStyle.italic ? 'primary' : ''}`}
                      onClick={() =>
                        onUpdateStyle({ ...curStyle, italic: !curStyle.italic })
                      }
                    >
                      <em>I</em> 斜體
                    </button>
                  </div>
                  <div className="swatch-row">
                    {[
                      '#0f172a',
                      '#ffffff',
                      '#dc2626',
                      '#d97706',
                      '#059669',
                      '#2563eb',
                      '#7c3aed',
                    ].map((c) => (
                      <button
                        key={c}
                        type="button"
                        className="color-swatch"
                        style={{ background: c }}
                        onClick={() =>
                          onUpdateStyle({ ...curStyle, textColor: c })
                        }
                      />
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  className="side-full-btn"
                  onClick={() => onUpdateStyle(undefined)}
                >
                  Reset Style（重設為預設樣式）
                </button>
              </>
            ) : (
              <div className="side-group">
                <div className="side-group-label">▾ Structure（圖表結構）</div>
                <div className="structure-list">
                  {(
                    [
                      ['map', 'Mind Map（平衡心智圖）'],
                      ['logic-right', 'Logic Chart（向右邏輯圖）'],
                      ['brace-map', 'Brace Map（括號圖）'],
                      ['org-chart', 'Org Chart（組織圖）'],
                      ['tree-chart', 'Tree Chart（樹狀圖）'],
                      ['timeline', 'Timeline（時間軸）'],
                    ] as Array<[LayoutDirection, string]>
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      className={`structure-btn ${currentDirection === val ? 'active' : ''}`}
                      onClick={() => onChangeDirection(val)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {mode === 'comments' && (
        <>
          <div className="side-panel-tabs">
            <span className="side-tab active">Comments &amp; Notes</span>
            <button type="button" className="side-close" onClick={onClose}>
              ✕
            </button>
          </div>
          <div className="side-panel-body">
            <div className="side-group">
              <div className="side-group-label">
                新增評論至「{selectedTopic.title}」
              </div>
              <textarea
                className="field-textarea"
                rows={3}
                placeholder="輸入評論..."
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
              />
              <button
                type="button"
                className="toolbar-btn primary"
                onClick={() => {
                  onSetComment(
                    selectedTopic.id,
                    commentDraft.trim() || undefined,
                  );
                  setCommentDraft('');
                }}
              >
                儲存評論
              </button>
              {onOpenNoteEditor && (
                <button
                  type="button"
                  className="toolbar-btn"
                  onClick={() => onOpenNoteEditor(selectedTopic.id)}
                >
                  📝 開啟 HTML 筆記編輯器
                </button>
              )}
            </div>

            <div className="side-group">
              <div className="side-group-label">
                全部評論與筆記 ({commentedList.length})
              </div>
              {commentedList.length === 0 ? (
                <div className="field-hint">目前尚無評論或筆記。</div>
              ) : (
                <div className="comment-card-list">
                  {commentedList.map((t) => (
                    <div
                      key={t.id}
                      className="comment-card"
                      onClick={() => onSelectTopic(t.id)}
                    >
                      <div className="comment-card-title">{t.title}</div>
                      {t.comment && (
                        <div className="comment-card-text">💬 {t.comment}</div>
                      )}
                      {t.notes?.plain?.content && (
                        <div className="comment-card-text">
                          📝 {t.notes.plain.content}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </aside>
  );
};
