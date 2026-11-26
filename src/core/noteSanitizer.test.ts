import { describe, expect, it } from 'vitest';
import {
  htmlToPlainText,
  plainTextToHtml,
  sanitizeNoteHtml,
} from './noteSanitizer';

describe('noteSanitizer', () => {
  it('preserves rich formatting while stripping XSS scripts and inline handlers', () => {
    const dirty =
      '<h2>研究摘要</h2><p onclick="alert(1)">重點 <strong>粗體</strong> 與 <a href="javascript:alert(2)">惡意連結</a> 及 <a href="https://example.com">安全連結</a></p><script>alert(3)</script><iframe src="https://evil.com"></iframe>';
    const clean = sanitizeNoteHtml(dirty);
    expect(clean).toContain('<h2>研究摘要</h2>');
    expect(clean).toContain('<strong>粗體</strong>');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<iframe');
    expect(clean).toContain('https://example.com');
  });

  it('converts between plain text and HTML cleanly', () => {
    const html = plainTextToHtml('第一段<測試>\n第二行\n\n第二段');
    expect(html).toContain('&lt;測試&gt;');
    const plain = htmlToPlainText(html);
    expect(plain).toContain('第一段<測試>');
    expect(plain).toContain('第二段');
  });
});
