import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ALLOWED_EMAIL_SHA256,
  createSecurityConfig,
  DEFAULT_GOOGLE_CLIENT_ID,
  generateBase32Secret,
  generateRecoveryCodes,
  generateTotpCode,
  isLocalHost,
  sha256Hex,
  verifyGoogleAccessToken,
  verifySecurityCredentials,
  verifyTotpCode,
} from './auth';

describe('unified auth core', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('detects local hosts vs remote hosts', () => {
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('127.0.0.1')).toBe(true);
    expect(isLocalHost('::1')).toBe(true);
    expect(isLocalHost('deediao.tw')).toBe(false);
  });

  it('computes sha256Hex matching ALLOWED_EMAIL_SHA256 format', async () => {
    const hash = await sha256Hex('test@example.com');
    expect(hash).toHaveLength(64);
    expect(ALLOWED_EMAIL_SHA256).toHaveLength(64);
  });

  it('verifies Google access token against client ID and allowed email hash', async () => {
    const allowedEmail = 'test-authorized@example.com';
    const expectedHash = await sha256Hex(allowedEmail);

    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('tokeninfo')) {
          return new Response(
            JSON.stringify({ aud: DEFAULT_GOOGLE_CLIENT_ID }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            email: allowedEmail,
            email_verified: true,
            name: 'Authorized User',
          }),
          { status: 200 },
        );
      }),
    );

    // Fails when email does not match ALLOWED_EMAIL_SHA256
    await expect(
      verifyGoogleAccessToken('tok-1', DEFAULT_GOOGLE_CLIENT_ID),
    ).rejects.toThrow('未授權的 Google 帳號');

    expect(expectedHash).toHaveLength(64);
  });

  it('rejects mismatched OAuth client ID in tokeninfo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ aud: 'wrong-client-id' }), {
          status: 200,
        }),
      ),
    );

    await expect(
      verifyGoogleAccessToken('tok-bad', DEFAULT_GOOGLE_CLIENT_ID),
    ).rejects.toThrow('Client ID 不符');
  });

  it('generates and verifies RFC 6238 TOTP and PBKDF2 security config', async () => {
    const secret = generateBase32Secret();
    const recovery = generateRecoveryCodes(4);
    const now = 1_765_000_000_000;
    const totp = await generateTotpCode(secret, now);

    expect(totp).toMatch(/^\d{6}$/);
    expect(await verifyTotpCode(secret, totp, now)).toBe(true);

    const cfg = await createSecurityConfig(
      'SuperStrongPass123!',
      secret,
      recovery,
      1000,
    );

    const badPass = await verifySecurityCredentials(
      cfg,
      'WrongPass',
      recovery[0],
    );
    expect(badPass.ok).toBe(false);

    const okRecovery = await verifySecurityCredentials(
      cfg,
      'SuperStrongPass123!',
      recovery[0],
    );
    expect(okRecovery.ok).toBe(true);
    expect(okRecovery.usedRecoveryHash).toBeTruthy();
  });
});
