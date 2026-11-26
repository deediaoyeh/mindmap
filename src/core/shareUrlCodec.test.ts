import { describe, expect, it } from 'vitest';
import {
  buildShareUrl,
  decodeSharedPackage,
  encodeSharedPackage,
} from './shareUrlCodec';
import { createInitialSheet } from './topicTree';

describe('shareUrlCodec', () => {
  it('encodes and decodes sheets with download/edit/password settings', async () => {
    const sheet = createInitialSheet();
    const token = await encodeSharedPackage({
      v: 1,
      title: sheet.title,
      settings: {
        allowEdit: false,
        allowDownload: true,
        password: '1234',
      },
      sheets: [sheet],
    });

    const decoded = await decodeSharedPackage(token);
    expect(decoded).not.toBeNull();
    expect(decoded?.title).toBe(sheet.title);
    expect(decoded?.settings.allowEdit).toBe(false);
    expect(decoded?.settings.allowDownload).toBe(true);
    expect(decoded?.settings.password).toBe('1234');
    expect(decoded?.sheets[0].rootTopic.title).toBe(sheet.rootTopic.title);

    const fullUrl = await buildShareUrl('https://mindmap.example.com/', {
      v: 1,
      title: sheet.title,
      settings: { allowEdit: false, allowDownload: false },
      sheets: [sheet],
    });
    const hashPart = fullUrl.split('#')[1];
    const fromHash = await decodeSharedPackage(hashPart);
    expect(fromHash?.settings.allowDownload).toBe(false);
  });
});
