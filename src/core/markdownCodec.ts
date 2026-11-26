import { createId } from './topicTree';
import type { Sheet, Topic } from './types';

interface StackItem {
  level: number;
  topic: Topic;
}

/**
 * Parses Markdown headings (`#`, `##`, ...) and nested bullet/numbered lists
 * (`-`, `*`, `+`, `1.`) into an XMind-compatible `Sheet`.
 * Works with standard `.md` files as well as Gemini / NotebookLM outlines.
 */
export function importMarkdownToSheet(
  markdown: string,
  fallbackTitle = 'Markdown 匯入',
): Sheet {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');

  const rootTopic: Topic = {
    id: 'root',
    title: fallbackTitle,
    structureClass: 'map',
    children: { attached: [] },
  };

  const stack: StackItem[] = [{ level: 0, topic: rootTopic }];
  let hasRootHeading = false;
  let lastHeadingLevel = 0;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // 1. Heading: # Title
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const title = headingMatch[2].trim();

      if (level === 1 && !hasRootHeading && (rootTopic.children?.attached?.length ?? 0) === 0) {
        rootTopic.title = title;
        hasRootHeading = true;
        lastHeadingLevel = 1;
        continue;
      }

      const effectiveLevel = hasRootHeading ? level - 1 : level;
      lastHeadingLevel = effectiveLevel;

      while (stack.length > 1 && stack[stack.length - 1].level >= effectiveLevel) {
        stack.pop();
      }

      const node: Topic = { id: createId(), title };
      const parent = stack[stack.length - 1].topic;
      parent.children = parent.children ?? {};
      parent.children.attached = parent.children.attached ?? [];
      parent.children.attached.push(node);

      stack.push({ level: effectiveLevel, topic: node });
      continue;
    }

    // 2. Bullet or numbered list item
    const listMatch = rawLine.match(/^(\s*)(?:[-*+]|\d+\.)\s+(.+)$/);
    if (listMatch) {
      const indent = listMatch[1].replace(/\t/g, '  ').length;
      const title = listMatch[2].trim();
      const bulletLevel = lastHeadingLevel + 1 + Math.floor(indent / 2);

      while (stack.length > 1 && stack[stack.length - 1].level >= bulletLevel) {
        stack.pop();
      }

      const node: Topic = { id: createId(), title };
      const parent = stack[stack.length - 1].topic;
      parent.children = parent.children ?? {};
      parent.children.attached = parent.children.attached ?? [];
      parent.children.attached.push(node);

      stack.push({ level: bulletLevel, topic: node });
    }
  }

  return {
    id: createId(),
    class: 'sheet',
    title: rootTopic.title,
    rootTopic,
  };
}

function renderTopicMarkdown(topic: Topic, depth: number, lines: string[]): void {
  if (depth === 0) {
    lines.push(`# ${topic.title}`, '');
  } else if (depth === 1) {
    lines.push(`## ${topic.title}`);
  } else {
    const indent = '  '.repeat(depth - 2);
    lines.push(`${indent}- ${topic.title}`);
  }

  if (topic.notes?.plain?.content) {
    const prefix = depth <= 1 ? '> ' : `${'  '.repeat(depth - 1)}> `;
    lines.push(`${prefix}${topic.notes.plain.content}`);
  }

  const children = topic.children?.attached ?? [];
  for (const child of children) {
    renderTopicMarkdown(child, depth + 1, lines);
  }

  if (depth === 1) {
    lines.push('');
  }
}

export function exportSheetToMarkdown(
  sheet: Sheet,
  options: { forNotebookLM?: boolean } = {},
): string {
  const lines: string[] = [];
  if (options.forNotebookLM) {
    lines.push(
      `<!-- NotebookLM Source: ${sheet.title} -->`,
      `> 本文件由 MindMap 匯出，適合作為 Google NotebookLM 資料來源或學習大綱。`,
      '',
    );
  }
  renderTopicMarkdown(sheet.rootTopic, 0, lines);
  return lines.join('\n').trimEnd() + '\n';
}
