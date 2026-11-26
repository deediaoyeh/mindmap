import { describe, expect, it } from 'vitest';
import {
  computeTotpAt,
  constantTimeEqual,
  derivePbkdf2Hex,
  generateQrSvg,
  isCloudEnvironment,
  prepareTotpEnrollment,
  validatePasswordStrength,
  verifyTotpCode,
} from './studioAuth';

describe('studioAuth security rules (adapted from 個人品牌網站)', () => {
  it('distinguishes local vs public cloud environments accurately', () => {
    expect(isCloudEnvironment({ protocol: 'http:', hostname: 'localhost' })).toBe(
      false,
    );
    expect(isCloudEnvironment({ protocol: 'http:', hostname: '127.0.0.1' })).toBe(
      false,
    );
    expect(isCloudEnvironment({ protocol: 'file:', hostname: '' })).toBe(false);
    expect(
      isCloudEnvironment({
        protocol: 'https:',
        hostname: 'deediaoyeh.github.io',
      }),
    ).toBe(true);
  });

  it('enforces master passphrase strength rules (>=10 chars, alpha + digit/symbol)', () => {
    expect(() => validatePasswordStrength('short1!')).toThrow();
    expect(() => validatePasswordStrength('onlylettersab')).toThrow();
    expect(() => validatePasswordStrength('123456789012')).toThrow();
    expect(() => validatePasswordStrength('Deediao2026!')).not.toThrow();
  });

  it('computes deterministic PBKDF2-HMAC-SHA256 and constant-time equality', async () => {
    const salt =
      '64021c648cce47867e81e27ed2882a1d1e647f0cfa469b70e252d0575c4c5256';
    const dk1 = await derivePbkdf2Hex('TestPass2026!', salt, 10_000);
    const dk2 = await derivePbkdf2Hex('TestPass2026!', salt, 10_000);
    const dkWrong = await derivePbkdf2Hex('WrongPass2026!', salt, 10_000);
    expect(dk1).toHaveLength(64);
    expect(constantTimeEqual(dk1, dk2)).toBe(true);
    expect(constantTimeEqual(dk1, dkWrong)).toBe(false);
  });

  it('verifies RFC 6238 6-digit TOTP codes within ±1 time window and generates offline QR SVG', async () => {
    const enrolled = prepareTotpEnrollment('Deediao');
    expect(enrolled.secret.length).toBeGreaterThanOrEqual(16);
    expect(enrolled.qrSvg).toContain('<svg');
    const qr = generateQrSvg(enrolled.otpauthUri);
    expect(qr).toContain('viewBox=');

    const fixedNow = 1_795_733_000_000;
    const step = Math.floor(fixedNow / 1000 / 30);
    const validCode = await computeTotpAt(enrolled.secret, step);
    const prevWindowCode = await computeTotpAt(enrolled.secret, step - 1);
    expect(await verifyTotpCode(enrolled.secret, validCode, fixedNow)).toBe(true);
    expect(await verifyTotpCode(enrolled.secret, prevWindowCode, fixedNow)).toBe(
      true,
    );
    expect(await verifyTotpCode(enrolled.secret, '000000', fixedNow)).toBe(
      validCode === '000000' || prevWindowCode === '000000',
    );
  });
});
