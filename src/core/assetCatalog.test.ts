import { describe, expect, it } from 'vitest';
import {
  getIllustrationCatalog,
  getMarkerCatalog,
  getStickerCatalog,
} from './assetCatalog';

describe('CC0 assetCatalog', () => {
  it('provides 200-300 categorized CC0 SVG items in each of Marker, Sticker, and Illustration tabs', () => {
    const markers = getMarkerCatalog();
    const stickers = getStickerCatalog();
    const illustrations = getIllustrationCatalog();

    const countItems = (cats: typeof markers) =>
      cats.reduce((sum, c) => sum + c.items.length, 0);

    const markerCount = countItems(markers);
    const stickerCount = countItems(stickers);
    const illustrationCount = countItems(illustrations);

    expect(markerCount).toBeGreaterThanOrEqual(200);
    expect(markerCount).toBeLessThanOrEqual(300);

    expect(stickerCount).toBeGreaterThanOrEqual(200);
    expect(stickerCount).toBeLessThanOrEqual(300);

    expect(illustrationCount).toBeGreaterThanOrEqual(200);
    expect(illustrationCount).toBeLessThanOrEqual(300);

    expect(markers[0].items[0].dataUrl.startsWith('data:image/svg+xml')).toBe(
      true,
    );
  });
});
