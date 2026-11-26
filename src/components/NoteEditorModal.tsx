import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  htmlToPlainText,
  plainTextToHtml,
  sanitizeNoteHtml,
} from '../core/noteSanitizer';
import type { TopicNotes } from '../core/types';

interface NoteEditorModalProps {
  open: boolean;
  topicTitle: string;
  notes?: TopicNotes;
  readOnly?: boolean;
  onClose: () => void;
  onSave: (notes: TopicNotes | undefined) => void;
}

async function copyRichHtmlAndText(html: string, plain: string): Promise<void> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plain], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return;
    } catch {
      // Fallback below
    }
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(plain);
      return;
    } catch {
      // Fallback below
    }
  }
  const ta = document.createElement('textarea');
  ta.value = plain;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
}

export const NoteEditorModal: React.FC<NoteEditorModalProps> = ({
  open,
  topicTitle,
  notes,
  readOnly = false,
  onClose,
  onSave,
}) => {
  const [mode, setMode] = useState<'wysiwyg' | 'html'>('wysiwyg');
  const [htmlDraft, setHtmlDraft] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const editorRef = useRef<HTMLDivElement | null>(null);
  const imageFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const initialHtml = notes?.realHTML?.content
      ? sanitizeNoteHtml(notes.realHTML.content)
      : notes?.plain?.content
        ? plainTextToHtml(notes.plain.content)
        : '';
    setHtmlDraft(initialHtml);
    setMode('wysiwyg');
    setStatusMsg('');
    requestAnimationFrame(() => {
      if (editorRef.current) {
        editorRef.current.innerHTML = initialHtml;
        if (!readOnly) editorRef.current.focus();
      }
    });
  }, [open, notes, readOnly]);

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((prev) => (prev === msg ? '' : prev));
    }, 2200);
  }, []);

  const syncFromDom = useCallback((): string => {
    if (mode === 'wysiwyg' && editorRef.current) {
      const current = editorRef.current.innerHTML;
      setHtmlDraft(current);
      return current;
    }
    return htmlDraft;
  }, [mode, htmlDraft]);

  const switchMode = (nextMode: 'wysiwyg' | 'html') => {
    if (nextMode === mode) return;
    if (mode === 'wysiwyg' && editorRef.current) {
      const clean = sanitizeNoteHtml(editorRef.current.innerHTML);
      setHtmlDraft(clean);
      setMode('html');
    } else {
      const clean = sanitizeNoteHtml(htmlDraft);
      setHtmlDraft(clean);
      setMode('wysiwyg');
      requestAnimationFrame(() => {
        if (editorRef.current) {
          editorRef.current.innerHTML = clean;
          if (!readOnly) editorRef.current.focus();
        }
      });
    }
  };

  const execCmd = (command: string, value?: string) => {
    if (readOnly) return;
    if (mode !== 'wysiwyg') switchMode('wysiwyg');
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    syncFromDom();
  };

  const insertHtmlSnippet = (snippet: string) => {
    if (readOnly) return;
    const clean = sanitizeNoteHtml(snippet);
    if (mode === 'wysiwyg' && editorRef.current) {
      editorRef.current.focus();
      document.execCommand('insertHTML', false, clean);
      syncFromDom();
    } else {
      setHtmlDraft((prev) => `${prev}\n${clean}`);
    }
  };

  const handlePasteEvent = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (readOnly) return;
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((it) => it.type.startsWith('image/'));
    if (imageItem) {
      e.preventDefault();
      const file = imageItem.getAsFile();
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          insertHtmlSnippet(
            `<p><img src="${reader.result}" alt="貼上圖片" /></p>`,
          );
          flashStatus('✓ 已貼上剪貼簿圖片');
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    const pastedHtml = e.clipboardData?.getData('text/html') ?? '';
    const pastedText = e.clipboardData?.getData('text/plain') ?? '';
    if (pastedHtml.trim()) {
      e.preventDefault();
      const clean = sanitizeNoteHtml(pastedHtml);
      document.execCommand('insertHTML', false, clean);
      syncFromDom();
      flashStatus('✓ 已貼上保留排版的 HTML 內容');
      return;
    }
    if (pastedText) {
      e.preventDefault();
      const clean = plainTextToHtml(pastedText);
      document.execCommand('insertHTML', false, clean);
      syncFromDom();
    }
  };

  const handlePasteFromClipboardBtn = async () => {
    if (readOnly) return;
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                insertHtmlSnippet(`<p><img src="${reader.result}" alt="貼上圖片" /></p>`);
                flashStatus('✓ 已從剪貼簿貼上圖片');
              }
            };
            reader.readAsDataURL(blob);
            return;
          }
          if (item.types.includes('text/html')) {
            const blob = await item.getType('text/html');
            const rawHtml = await blob.text();
            insertHtmlSnippet(rawHtml);
            flashStatus('✓ 已從剪貼簿貼上 HTML 內容');
            return;
          }
        }
      }
      if (navigator.clipboard?.readText) {
        const txt = await navigator.clipboard.readText();
        if (txt) {
          insertHtmlSnippet(plainTextToHtml(txt));
          flashStatus('✓ 已從剪貼簿貼上文字');
          return;
        }
      }
      flashStatus('請直接在編輯區按 ⌘V / Ctrl+V 貼上');
    } catch {
      flashStatus('瀏覽器權限限制，請直接點選編輯區按 ⌘V / Ctrl+V 貼上');
    }
  };

  const handleSaveNote = useCallback(() => {
    if (readOnly) {
      onClose();
      return;
    }
    const currentHtml =
      mode === 'wysiwyg' && editorRef.current
        ? editorRef.current.innerHTML
        : htmlDraft;
    const cleanHtml = sanitizeNoteHtml(currentHtml);
    const plain = htmlToPlainText(cleanHtml);
    const hasImage = /<img\b/i.test(cleanHtml);

    if (!plain && !hasImage) {
      onSave(undefined);
    } else {
      onSave({
        plain: { content: plain || '[圖片筆記]' },
        realHTML: { content: cleanHtml },
      });
    }
    onClose();
  }, [readOnly, mode, htmlDraft, onSave, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') onClose();
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          handleSaveNote();
        }
      }}
    >
      <div
        className="modal-card note-editor-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <div className="shortcut-modal-title">
              📝 節點 HTML 筆記 — {topicTitle}
            </div>
            <div className="field-hint">
              支援視覺化排版、HTML 原始碼編輯，可直接複製外部網頁 / Word / Google Docs 圖文貼上（⌘V / Ctrl+V）
            </div>
          </div>
          <button type="button" className="toolbar-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Mode Switch & Copy/Paste Quick Actions */}
        <div className="note-editor-modebar">
          <div className="note-mode-tabs">
            <button
              type="button"
              className={`note-mode-btn ${mode === 'wysiwyg' ? 'active' : ''}`}
              onClick={() => switchMode('wysiwyg')}
            >
              視覺化編輯 (所見即所得)
            </button>
            {!readOnly && (
              <button
                type="button"
                className={`note-mode-btn ${mode === 'html' ? 'active' : ''}`}
                onClick={() => switchMode('html')}
              >
                HTML 原始碼
              </button>
            )}
          </div>

          <div className="note-clipboard-actions">
            {!readOnly && (
              <button
                type="button"
                className="toolbar-btn"
                onClick={handlePasteFromClipboardBtn}
                title="從剪貼簿貼上內容（亦支援直接按 ⌘V / Ctrl+V）"
              >
                📋 貼上內容
              </button>
            )}
            <button
              type="button"
              className="toolbar-btn"
              onClick={async () => {
                const cur = sanitizeNoteHtml(syncFromDom());
                const plain = htmlToPlainText(cur);
                await copyRichHtmlAndText(cur, plain);
                flashStatus('✓ 已複製富文本內容（可直接貼至 Word / Docs / 其他節點）');
              }}
            >
              📄 複製內容
            </button>
            <button
              type="button"
              className="toolbar-btn"
              onClick={async () => {
                const cur = sanitizeNoteHtml(syncFromDom());
                await copyRichHtmlAndText(cur, cur);
                flashStatus('✓ 已複製 HTML 原始碼');
              }}
            >
              ⌨️ 複製 HTML
            </button>
          </div>
        </div>

        {/* Formatting Toolbar */}
        {!readOnly && mode === 'wysiwyg' && (
          <div className="note-format-toolbar">
            <input
              ref={imageFileRef}
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    insertHtmlSnippet(
                      `<p><img src="${reader.result}" alt="${file.name}" /></p>`,
                    );
                  }
                };
                reader.readAsDataURL(file);
              }}
            />
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('formatBlock', 'P')}
            >
              P 段落
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('formatBlock', 'H2')}
            >
              H2 標題
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('formatBlock', 'H3')}
            >
              H3 子標
            </button>
            <span className="note-tool-sep" />
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('bold')}
              title="粗體"
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('italic')}
              title="斜體"
            >
              <em>I</em>
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('underline')}
              title="底線"
            >
              <u>U</u>
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('strikeThrough')}
              title="刪除線"
            >
              <s>S</s>
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('hiliteColor', '#fef08a')}
              title="螢光筆標記"
            >
              🖍 高亮
            </button>
            <span className="note-tool-sep" />
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('insertUnorderedList')}
            >
              • 清單
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('insertOrderedList')}
            >
              1. 編號
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('formatBlock', 'BLOCKQUOTE')}
            >
              ❝ 引言
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() =>
                insertHtmlSnippet(
                  '<table><thead><tr><th>欄位 1</th><th>欄位 2</th></tr></thead><tbody><tr><td>內容 A</td><td>內容 B</td></tr></tbody></table><p></p>',
                )
              }
            >
              ⊞ 表格
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => {
                const url = window.prompt('輸入超連結網址：', 'https://');
                if (url && url.trim() && url.trim() !== 'https://') {
                  execCmd('createLink', url.trim());
                }
              }}
            >
              🔗 連結
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => imageFileRef.current?.click()}
            >
              🖼 圖片
            </button>
            <button
              type="button"
              className="note-tool-btn"
              onClick={() => execCmd('removeFormat')}
            >
              清除格式
            </button>
          </div>
        )}

        {/* Editor Canvas */}
        <div className="note-editor-stage">
          {mode === 'wysiwyg' ? (
            <div
              ref={editorRef}
              className="note-wysiwyg-surface"
              contentEditable={!readOnly}
              suppressContentEditableWarning
              data-placeholder="在此輸入或貼上筆記內容（支援 HTML 富文本、清單、表格、超連結與圖片）..."
              onInput={syncFromDom}
              onPaste={handlePasteEvent}
            />
          ) : (
            <textarea
              className="note-html-source-textarea"
              value={htmlDraft}
              spellCheck={false}
              placeholder="<p>在此直接編寫或貼上 HTML 原始碼...</p>"
              onChange={(e) => setHtmlDraft(e.target.value)}
            />
          )}
        </div>

        <div className="note-editor-footer">
          <div className="note-status-text">
            {statusMsg || (readOnly ? '唯讀檢視模式（可選取或點擊上方複製內容）' : '快捷鍵：⌘S / Ctrl+S 儲存筆記')}
          </div>
          <div className="modal-actions">
            {!readOnly && (
              <button
                type="button"
                className="toolbar-btn danger"
                onClick={() => {
                  onSave(undefined);
                  onClose();
                }}
              >
                清除筆記
              </button>
            )}
            <button type="button" className="toolbar-btn" onClick={onClose}>
              {readOnly ? '關閉' : '取消'}
            </button>
            {!readOnly && (
              <button
                type="button"
                className="toolbar-btn primary"
                onClick={handleSaveNote}
              >
                💾 儲存筆記
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
