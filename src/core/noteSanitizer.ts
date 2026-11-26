/**
 * Strict whitelist HTML sanitizer & plain-text converter for Topic Rich HTML Notes.
 * Blocks XSS vectors (<script>, <iframe>, on* handlers, javascript: URLs)
 * while preserving rich typography, lists, tables, links, and pasted images.
 */

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'div',
  'span',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'strike',
  'mark',
  'code',
  'pre',
  'blockquote',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'hr',
  'a',
  'img',
  'sub',
  'sup',
]);

const DROP_CONTENT_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'applet',
  'meta',
  'link',
  'form',
  'svg',
  'math',
]);

const ALLOWED_STYLE_PROPS = new Set([
  'color',
  'background-color',
  'background',
  'font-weight',
  'font-style',
  'text-decoration',
  'text-align',
]);

function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return true;
  return /^(https?:|mailto:|tel:)/i.test(trimmed);
}

function isSafeImageSrc(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=\s]+$/i.test(
    trimmed,
  );
}

function sanitizeInlineStyle(rawStyle: string): string {
  const safeParts: string[] = [];
  for (const decl of rawStyle.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!ALLOWED_STYLE_PROPS.has(prop)) continue;
    if (/url\s*\(|expression\s*\(|javascript:|import/i.test(val)) continue;
    if (val.length > 0 && val.length <= 64) {
      safeParts.push(`${prop}: ${val}`);
    }
  }
  return safeParts.join('; ');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeNoteHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) return '';

  // Browser DOMParser path (accurate structural sanitization)
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawHtml, 'text/html');

    const serializeClean = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return escapeHtml(node.textContent ?? '');
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        return '';
      }
      const el = node as Element;
      const tag = el.tagName.toLowerCase();
      if (DROP_CONTENT_TAGS.has(tag)) {
        return '';
      }

      const inner = Array.from(el.childNodes).map(serializeClean).join('');
      if (!ALLOWED_TAGS.has(tag)) {
        return inner;
      }

      const attrs: string[] = [];
      const styleAttr = el.getAttribute('style');
      if (styleAttr) {
        const cleanStyle = sanitizeInlineStyle(styleAttr);
        if (cleanStyle) {
          attrs.push(`style="${escapeHtml(cleanStyle)}"`);
        }
      }

      if (tag === 'a') {
        const href = el.getAttribute('href') ?? '';
        if (isSafeHref(href)) {
          attrs.push(`href="${escapeHtml(href.trim())}"`);
          attrs.push('target="_blank"');
          attrs.push('rel="noopener noreferrer"');
        }
      } else if (tag === 'img') {
        const src = el.getAttribute('src') ?? '';
        if (!isSafeImageSrc(src)) {
          return '';
        }
        attrs.push(`src="${escapeHtml(src.trim())}"`);
        const alt = el.getAttribute('alt');
        if (alt) attrs.push(`alt="${escapeHtml(alt.slice(0, 120))}"`);
      } else if (tag === 'td' || tag === 'th') {
        const colspan = Number(el.getAttribute('colspan') ?? '0');
        const rowspan = Number(el.getAttribute('rowspan') ?? '0');
        if (colspan > 1 && colspan <= 12) attrs.push(`colspan="${colspan}"`);
        if (rowspan > 1 && rowspan <= 20) attrs.push(`rowspan="${rowspan}"`);
      }

      const attrStr = attrs.length > 0 ? ` ${attrs.join(' ')}` : '';
      if (tag === 'br' || tag === 'hr' || tag === 'img') {
        return `<${tag}${attrStr} />`;
      }
      return `<${tag}${attrStr}>${inner}</${tag}>`;
    };

    return Array.from(doc.body.childNodes).map(serializeClean).join('').trim();
  }

  // Fallback non-DOM environment (e.g. Node unit tests)
  return rawHtml
    .replace(
      /<(script|style|iframe|object|embed|form|svg|math)[^>]*>[\s\S]*?<\/\1>/gi,
      '',
    )
    .replace(/<(script|style|iframe|object|embed|meta|link)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript:|vbscript:|data:text\/html)[^"']*\2/gi, '')
    .trim();
}

export function htmlToPlainText(html: string): string {
  if (!html || !html.trim()) return '';
  const withBreaks = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote|pre)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ');

  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(withBreaks, 'text/html');
    return (doc.body.textContent ?? '')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return withBreaks
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function plainTextToHtml(plain: string): string {
  if (!plain || !plain.trim()) return '';
  return plain
    .split(/\r?\n\r?\n/)
    .map(
      (para) =>
        `<p>${escapeHtml(para).replace(/\r?\n/g, '<br />')}</p>`,
    )
    .join('');
}
