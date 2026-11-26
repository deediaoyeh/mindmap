import { describe, expect, it } from 'vitest';
import {
  exportSheetToMarkdown,
  importMarkdownToSheet,
} from './markdownCodec';
import { createInitialSheet } from './topicTree';
import {
  exportSheetToXMindBlob,
  exportSheetsToXMindBlob,
  importXMindFromBuffer,
  importXMindSheetsFromBuffer,
  parseLegacyContentXml,
} from './xmindCodec';
import { extractYouTubeVideoId } from './youtube';

describe('xmindCodec', () => {
  it('round-trips a Sheet through .xmind ZIP archive', async () => {
    const sheet = createInitialSheet();
    const blob = await exportSheetToXMindBlob(sheet, 'v2026.11.26-1943');
    const buffer = await blob.arrayBuffer();
    const imported = await importXMindFromBuffer(buffer);

    expect(imported.title).toBe(sheet.title);
    expect(imported.rootTopic.title).toBe(sheet.rootTopic.title);
    expect(imported.rootTopic.children?.attached?.length).toBe(
      sheet.rootTopic.children?.attached?.length,
    );
  });

  it('parses legacy XMind 8 content.xml', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <xmap-content>
        <sheet id="s1">
          <title>Legacy Sheet</title>
          <topic id="r1">
            <title>Root &amp; Center</title>
            <children>
              <topics type="attached">
                <topic id="c1"><title>Branch A</title></topic>
                <topic id="c2"><title>Branch B</title></topic>
              </topics>
            </children>
          </topic>
        </sheet>
      </xmap-content>`;
    const sheet = parseLegacyContentXml(xml);
    expect(sheet.rootTopic.title).toBe('Root & Center');
    expect(sheet.rootTopic.children?.attached?.map((t) => t.title)).toEqual([
      'Branch A',
      'Branch B',
    ]);
  });
});

describe('markdownCodec', () => {
  it('imports headings and nested bullets into a Sheet', () => {
    const md = `# 產品規劃
## 核心功能
- 心智圖畫布
  - SVG 渲染
  - 快捷鍵
## 整合
- Google Drive
- NotebookLM`;

    const sheet = importMarkdownToSheet(md);
    expect(sheet.rootTopic.title).toBe('產品規劃');
    const top = sheet.rootTopic.children?.attached ?? [];
    expect(top.map((t) => t.title)).toEqual(['核心功能', '整合']);
    expect(top[0].children?.attached?.[0].children?.attached?.map((t) => t.title)).toEqual([
      'SVG 渲染',
      '快捷鍵',
    ]);
  });

  it('exports Sheet to NotebookLM-friendly Markdown', () => {
    const sheet = createInitialSheet();
    const md = exportSheetToMarkdown(sheet, { forNotebookLM: true });
    expect(md).toContain('NotebookLM');
    expect(md).toContain('# 我的心智圖');
    expect(md).toContain('## 資料模型 (Sheet / Topic)');
  });
});

describe('multi-sheet xmind & youtube helpers', () => {
  it('round-trips multiple sheets in a single .xmind archive', async () => {
    const s1 = createInitialSheet();
    const s2 = { ...createInitialSheet(), id: 'sheet-2', title: 'Map 2' };
    const blob = await exportSheetsToXMindBlob([s1, s2], 'v2026.11.26-2119');
    const sheets = await importXMindSheetsFromBuffer(await blob.arrayBuffer());
    expect(sheets).toHaveLength(2);
    expect(sheets[1].title).toBe('Map 2');
  });

  it('extracts YouTube video IDs from watch, short, shorts, and embed URLs', () => {
    expect(
      extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    ).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12')).toBe(
      'dQw4w9WgXcQ',
    );
    expect(
      extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ'),
    ).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://example.com/foo')).toBeNull();
  });
});
