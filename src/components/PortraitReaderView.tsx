import React, { useMemo, useState } from 'react';
import { isImageAssetValue } from '../core/assetCatalog';
import { sanitizeNoteHtml } from '../core/noteSanitizer';
import { getAttachedChildren } from '../core/topicTree';
import type { Topic, TopicAttachment } from '../core/types';

const BRANCH_PALETTE = [
  '#2563eb',
  '#e11d48',
  '#d97706',
  '#059669',
  '#7c3aed',
  '#0891b2',
];

interface PortraitReaderViewProps {
  rootTopic: Topic;
  readOnly?: boolean;
  onToggleCollapse: (id: string) => void;
  onToggleTodo?: (id: string) => void;
  onAddChild?: (parentId: string) => void;
  onOpenImagePreview?: (title: string, dataUrl: string) => void;
  onOpenAttachmentPreview?: (attachment: TopicAttachment) => void;
  onOpenNoteEditor?: (topicId: string) => void;
  onSwitchToCanvas?: () => void;
}

function topicMatchesQuery(topic: Topic, q: string): boolean {
  if (topic.title.toLowerCase().includes(q)) return true;
  if (topic.notes?.plain?.content?.toLowerCase().includes(q)) return true;
  if (topic.comment?.toLowerCase().includes(q)) return true;
  if (topic.callout?.toLowerCase().includes(q)) return true;
  if (topic.labels?.some((l) => l.toLowerCase().includes(q))) return true;
  return getAttachedChildren(topic).some((c) => topicMatchesQuery(c, q));
}

interface ReaderTopicBlockProps {
  topic: Topic;
  depth: number;
  accentColor: string;
  query: string;
  localCollapsed: Record<string, boolean>;
  onToggleLocalCollapse: (id: string, defaultCollapsed: boolean) => void;
  playingYtId: string | null;
  setPlayingYtId: (id: string | null) => void;
  readOnly: boolean;
  onToggleTodo?: (id: string) => void;
  onAddChild?: (parentId: string) => void;
  onOpenImagePreview?: (title: string, dataUrl: string) => void;
  onOpenAttachmentPreview?: (attachment: TopicAttachment) => void;
  onOpenNoteEditor?: (topicId: string) => void;
}

const ReaderTopicBlock: React.FC<ReaderTopicBlockProps> = ({
  topic,
  depth,
  accentColor,
  query,
  localCollapsed,
  onToggleLocalCollapse,
  playingYtId,
  setPlayingYtId,
  readOnly,
  onToggleTodo,
  onAddChild,
  onOpenImagePreview,
  onOpenAttachmentPreview,
  onOpenNoteEditor,
}) => {
  const children = useMemo(() => {
    const raw = getAttachedChildren(topic);
    if (!query) return raw;
    return raw.filter((c) => topicMatchesQuery(c, query));
  }, [topic, query]);

  const hasChildren = children.length > 0;
  const isCollapsed = query
    ? false
    : (localCollapsed[topic.id] ?? Boolean(topic.collapsed));
  const badges = [topic.marker, topic.sticker, topic.illustration].filter(
    (b): b is string => Boolean(b),
  );
  const cleanHtmlNote = useMemo(
    () =>
      topic.notes?.realHTML?.content
        ? sanitizeNoteHtml(topic.notes.realHTML.content)
        : '',
    [topic.notes?.realHTML?.content],
  );

  return (
    <div
      className={`reader-node depth-${Math.min(depth, 4)}`}
      style={
        depth === 1
          ? ({ '--branch-accent': accentColor } as React.CSSProperties)
          : undefined
      }
    >
      <div className="reader-node-header">
        {hasChildren ? (
          <button
            type="button"
            className="reader-fold-btn"
            aria-label={isCollapsed ? '展開子分支' : '收合子分支'}
            onClick={() =>
              onToggleLocalCollapse(topic.id, Boolean(topic.collapsed))
            }
          >
            {isCollapsed ? `▸ ${children.length}` : '▾'}
          </button>
        ) : (
          <span
            className="reader-dot"
            style={{ backgroundColor: accentColor }}
          />
        )}

        {topic.todo && (
          <input
            type="checkbox"
            className="reader-todo-check"
            checked={topic.todo === 'done'}
            disabled={readOnly || !onToggleTodo}
            onChange={() => onToggleTodo?.(topic.id)}
          />
        )}

        {badges.map((b, idx) =>
          isImageAssetValue(b) ? (
            <img
              key={idx}
              src={b}
              alt=""
              width={20}
              height={20}
              className="reader-badge-img"
            />
          ) : (
            <span key={idx} className="reader-badge-emoji">
              {b}
            </span>
          ),
        )}

        <div
          className={`reader-node-title ${topic.todo === 'done' ? 'is-done' : ''}`}
        >
          {topic.title}
        </div>

        {!readOnly && onAddChild && (
          <button
            type="button"
            className="reader-quick-add"
            title="新增子主題"
            onClick={() => onAddChild(topic.id)}
          >
            ＋
          </button>
        )}
      </div>

      {/* Rich inline metadata & media optimized for portrait phone reading */}
      {(topic.callout ||
        topic.task ||
        (topic.labels && topic.labels.length > 0) ||
        topic.href ||
        topic.embedUrl ||
        topic.equation ||
        topic.comment ||
        topic.imageDataUrl ||
        topic.youtubeVideoId ||
        topic.attachment ||
        topic.notes?.plain?.content ||
        cleanHtmlNote) && (
        <div className="reader-node-body">
          <div className="reader-pills-row">
            {topic.callout && (
              <span className="reader-pill callout">💬 {topic.callout}</span>
            )}
            {topic.task && (
              <span className="reader-pill task">
                📋 {topic.task.priority ?? 'P2'} · {topic.task.progress ?? 0}%
              </span>
            )}
            {topic.equation && (
              <span className="reader-pill equation">√x {topic.equation}</span>
            )}
            {topic.labels?.map((lbl) => (
              <span key={lbl} className="reader-pill label">
                🏷 {lbl}
              </span>
            ))}
            {topic.href && (
              <a
                className="reader-pill link"
                href={topic.href}
                target="_blank"
                rel="noreferrer"
              >
                🔗 開啟連結 ↗
              </a>
            )}
            {topic.embedUrl && (
              <a
                className="reader-pill link"
                href={topic.embedUrl}
                target="_blank"
                rel="noreferrer"
              >
                🌐 外部網頁 ↗
              </a>
            )}
            {topic.attachment && (
              <button
                type="button"
                className="reader-pill attachment"
                onClick={() => onOpenAttachmentPreview?.(topic.attachment!)}
              >
                📎 {topic.attachment.name}
              </button>
            )}
          </div>

          {topic.imageDataUrl && (
            <div className="reader-media-card">
              <img
                src={topic.imageDataUrl}
                alt={topic.title}
                className="reader-inline-img"
                onClick={() =>
                  onOpenImagePreview?.(topic.title, topic.imageDataUrl!)
                }
              />
              <div className="reader-media-caption">
                點擊圖片可放大檢視原圖、複製或下載
              </div>
            </div>
          )}

          {topic.youtubeVideoId && (
            <div className="reader-youtube-wrap">
              {playingYtId === topic.id ? (
                <iframe
                  className="reader-youtube-iframe"
                  src={`https://www.youtube-nocookie.com/embed/${topic.youtubeVideoId}?autoplay=1`}
                  title={topic.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <button
                  type="button"
                  className="reader-youtube-poster"
                  onClick={() => setPlayingYtId(topic.id)}
                >
                  <img
                    src={`https://i.ytimg.com/vi/${topic.youtubeVideoId}/hqdefault.jpg`}
                    alt={topic.title}
                  />
                  <span className="reader-yt-play">▶ 點擊播放影片</span>
                </button>
              )}
            </div>
          )}

          {(cleanHtmlNote || topic.notes?.plain?.content) && (
            <div className="reader-note-box">
              <div className="reader-note-head">
                <span>📝 筆記內容</span>
                {onOpenNoteEditor && (
                  <button
                    type="button"
                    className="reader-note-open-btn"
                    onClick={() => onOpenNoteEditor(topic.id)}
                  >
                    {readOnly ? '全螢幕閱讀 / 複製' : '編輯 HTML 筆記'}
                  </button>
                )}
              </div>
              {cleanHtmlNote ? (
                <div
                  className="reader-note-html"
                  dangerouslySetInnerHTML={{ __html: cleanHtmlNote }}
                />
              ) : (
                <div className="reader-note-plain">
                  {topic.notes?.plain?.content}
                </div>
              )}
            </div>
          )}

          {topic.comment && (
            <div className="reader-comment-line">💭 {topic.comment}</div>
          )}
        </div>
      )}

      {hasChildren && !isCollapsed && (
        <div className="reader-children">
          {children.map((child) => (
            <ReaderTopicBlock
              key={child.id}
              topic={child}
              depth={depth + 1}
              accentColor={accentColor}
              query={query}
              localCollapsed={localCollapsed}
              onToggleLocalCollapse={onToggleLocalCollapse}
              playingYtId={playingYtId}
              setPlayingYtId={setPlayingYtId}
              readOnly={readOnly}
              onToggleTodo={onToggleTodo}
              onAddChild={onAddChild}
              onOpenImagePreview={onOpenImagePreview}
              onOpenAttachmentPreview={onOpenAttachmentPreview}
              onOpenNoteEditor={onOpenNoteEditor}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const PortraitReaderView: React.FC<PortraitReaderViewProps> = ({
  rootTopic,
  readOnly = false,
  onToggleTodo,
  onAddChild,
  onOpenImagePreview,
  onOpenAttachmentPreview,
  onOpenNoteEditor,
  onSwitchToCanvas,
}) => {
  const [search, setSearch] = useState('');
  const [localCollapsed, setLocalCollapsed] = useState<Record<string, boolean>>(
    {},
  );
  const [playingYtId, setPlayingYtId] = useState<string | null>(null);

  const query = search.trim().toLowerCase();

  const visibleBranches = useMemo(() => {
    const raw = getAttachedChildren(rootTopic);
    if (!query) return raw;
    return raw.filter((b) => topicMatchesQuery(b, query));
  }, [rootTopic, query]);

  const setAllSubCollapsed = (collapsed: boolean) => {
    const next: Record<string, boolean> = {};
    const walk = (t: Topic, d: number) => {
      if (d >= 1 && getAttachedChildren(t).length > 0) {
        next[t.id] = collapsed;
      }
      for (const c of getAttachedChildren(t)) {
        walk(c, d + 1);
      }
    };
    walk(rootTopic, 0);
    setLocalCollapsed(next);
  };

  const rootCleanHtml = useMemo(
    () =>
      rootTopic.notes?.realHTML?.content
        ? sanitizeNoteHtml(rootTopic.notes.realHTML.content)
        : '',
    [rootTopic.notes?.realHTML?.content],
  );

  return (
    <div className="portrait-reader-scroll">
      <div className="portrait-reader-container">
        {/* Sticky Mobile Reading Controls */}
        <div className="portrait-reader-Controls">
          <input
            type="search"
            className="portrait-reader-search"
            placeholder="🔍 搜尋主題、標籤或筆記內容..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="portrait-reader-btns">
            <button
              type="button"
              className="reader-ctrl-btn"
              onClick={() => setAllSubCollapsed(false)}
            >
              全部展開
            </button>
            <button
              type="button"
              className="reader-ctrl-btn"
              onClick={() => setAllSubCollapsed(true)}
            >
              收合次層
            </button>
            {onSwitchToCanvas && (
              <button
                type="button"
                className="reader-ctrl-btn primary"
                onClick={onSwitchToCanvas}
              >
                🗺 切換畫布
              </button>
            )}
          </div>
        </div>

        {/* Central Topic Hero Card */}
        <section className="portrait-root-hero">
          <div className="portrait-root-kicker">中心主題 · 直式閱讀模式</div>
          <h1 className="portrait-root-title">{rootTopic.title}</h1>
          {(rootCleanHtml || rootTopic.notes?.plain?.content) && (
            <div className="reader-note-box" style={{ marginTop: 12 }}>
              {rootCleanHtml ? (
                <div
                  className="reader-note-html"
                  dangerouslySetInnerHTML={{ __html: rootCleanHtml }}
                />
              ) : (
                <div className="reader-note-plain">
                  {rootTopic.notes?.plain?.content}
                </div>
              )}
            </div>
          )}
          {!readOnly && onAddChild && (
            <button
              type="button"
              className="toolbar-btn"
              style={{ marginTop: 10 }}
              onClick={() => onAddChild(rootTopic.id)}
            >
              ＋ 新增主分支
            </button>
          )}
        </section>

        {/* Vertical Branch Cards */}
        <div className="portrait-branches-stack">
          {visibleBranches.length === 0 ? (
            <div className="empty-state" style={{ background: '#ffffff' }}>
              {query ? '找不到符合關鍵字的節點。' : '目前尚無分支主題。'}
            </div>
          ) : (
            visibleBranches.map((branch, idx) => (
              <ReaderTopicBlock
                key={branch.id}
                topic={branch}
                depth={1}
                accentColor={BRANCH_PALETTE[idx % BRANCH_PALETTE.length]}
                query={query}
                localCollapsed={localCollapsed}
                onToggleLocalCollapse={(id, def) =>
                  setLocalCollapsed((prev) => ({
                    ...prev,
                    [id]: !(prev[id] ?? def),
                  }))
                }
                playingYtId={playingYtId}
                setPlayingYtId={setPlayingYtId}
                readOnly={readOnly}
                onToggleTodo={onToggleTodo}
                onAddChild={onAddChild}
                onOpenImagePreview={onOpenImagePreview}
                onOpenAttachmentPreview={onOpenAttachmentPreview}
                onOpenNoteEditor={onOpenNoteEditor}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
};
