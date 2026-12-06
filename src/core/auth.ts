export const DEFAULT_GOOGLE_CLIENT_ID =
  '698887704970-b729g85hp93etn1vdd3mcknefs4l4gt7.apps.googleusercontent.com';

export const ALLOWED_EMAIL_SHA256 =
  '5dc1dc34a7562fd7703c9db4a9080d06f49c4ced24e6e26c23be7a19fd645072';

const TOKEN_KEY = 'mindmap_google_access_token';
const EXPIRY_KEY = 'mindmap_google_token_expiry';
const USER_KEY = 'mindmap_google_user';
const CLIENT_ID_KEY = 'mindmap_google_client_id';

const SECURITY_CONFIG_KEY = 'mindmap_security_config_v1';
const SECURITY_SESSION_KEY = 'mindmap_security_session_v1';
const SECURITY_LOCKOUT_KEY = 'mindmap_security_lockout_v1';

export const PBKDF2_ITERATIONS = 600_000;
export const SECURITY_SESSION_TTL_MS = 2 * 60 * 60 * 1000;
export const MAX_AUTH_FAILURES = 5;
export const AUTH_LOCKOUT_MS = 15 * 60 * 1000;

export interface AuthenticatedUser {
  email: string;
  name: string;
  picture?: string;
}

export interface SecurityConfig {
  version: 1;
  saltB64: string;
  passwordHashB64: string;
  iterations: number;
  ivB64: string;
  encryptedTotpB64: string;
  recoveryCodeHashes: string[];
  createdAt: string;
}

export interface LockoutState {
  failures: number;
  lockedUntil: number;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (resp: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }
}

export function isLocalHost(hostname?: string): boolean {
  const host =
    hostname ??
    (typeof window !== 'undefined' ? window.location.hostname : '');
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]'
  );
}

export function getSavedAuthClientId(): string {
  if (typeof localStorage === 'undefined') return DEFAULT_GOOGLE_CLIENT_ID;
  const saved = localStorage.getItem(CLIENT_ID_KEY);
  return saved && saved.trim() ? saved.trim() : DEFAULT_GOOGLE_CLIENT_ID;
}

export function saveAuthClientId(clientId: string): void {
  if (typeof localStorage === 'undefined') return;
  const trimmed = clientId.trim();
  if (trimmed) {
    localStorage.setItem(CLIENT_ID_KEY, trimmed);
  }
}

export function getStoredAuthToken(): string | null {
  if (typeof sessionStorage === 'undefined') return null;
  const token = sessionStorage.getItem(TOKEN_KEY);
  const expiry = Number(sessionStorage.getItem(EXPIRY_KEY) || '0');
  if (!token || !expiry || Date.now() >= expiry) {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRY_KEY);
    sessionStorage.removeItem(USER_KEY);
    return null;
  }
  return token;
}

export function storeAuthToken(
  accessToken: string,
  expiresInSeconds = 3600,
): void {
  if (typeof sessionStorage === 'undefined') return;
  const safeExpiry = Date.now() + Math.max(60, expiresInSeconds - 60) * 1000;
  sessionStorage.setItem(TOKEN_KEY, accessToken);
  sessionStorage.setItem(EXPIRY_KEY, String(safeExpiry));
}

export function getStoredAuthUser(): AuthenticatedUser | null {
  if (typeof sessionStorage === 'undefined') return null;
  const raw = sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthenticatedUser;
    if (parsed && typeof parsed.email === 'string') return parsed;
  } catch {
    return null;
  }
  return null;
}

export function storeAuthUser(user: AuthenticatedUser): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearStoredAuth(): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(EXPIRY_KEY);
  sessionStorage.removeItem(USER_KEY);
  clearSecuritySession();
}

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyGoogleAccessToken(
  accessToken: string,
  expectedClientId: string = DEFAULT_GOOGLE_CLIENT_ID,
): Promise<AuthenticatedUser> {
  if (!accessToken.trim()) {
    throw new Error('缺少 Google 存取權杖');
  }

  const tokenInfoRes = await fetch(
    `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
  );
  if (!tokenInfoRes.ok) {
    throw new Error('Google 權杖驗證失敗');
  }
  const tokenInfo = (await tokenInfoRes.json()) as {
    aud?: string;
    azp?: string;
  };
  const audience = tokenInfo.aud || tokenInfo.azp || '';
  if (audience !== expectedClientId) {
    throw new Error('Google OAuth Client ID 不符');
  }

  const userInfoRes = await fetch(
    'https://www.googleapis.com/oauth2/v3/userinfo',
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );
  if (!userInfoRes.ok) {
    throw new Error('無法取得 Google 使用者資料');
  }
  const userInfo = (await userInfoRes.json()) as {
    email?: string;
    email_verified?: boolean | string;
    name?: string;
    picture?: string;
  };
  const email = (userInfo.email ?? '').trim().toLowerCase();
  const verified =
    userInfo.email_verified === true || userInfo.email_verified === 'true';
  if (!email || !verified) {
    throw new Error('Google 帳號信箱尚未驗證');
  }

  const emailHash = await sha256Hex(email);
  if (emailHash !== ALLOWED_EMAIL_SHA256) {
    throw new Error(`未授權的 Google 帳號 (${email})`);
  }

  return {
    email,
    name: userInfo.name || email.split('@')[0],
    picture: userInfo.picture,
  };
}

export async function requestGoogleLoginToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = 'select_account',
): Promise<{ accessToken: string; expiresIn: number }> {
  const waitStart = Date.now();
  while (!window.google?.accounts?.oauth2 && Date.now() - waitStart < 3000) {
    await new Promise((r) => setTimeout(r, 150));
  }

  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(
        new Error('Google 登入腳本尚未載入完成，請檢查網路或重新整理頁面'),
      );
      return;
    }

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile https://www.googleapis.com/auth/drive.file',
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description || resp.error || 'Google 登入已取消或失敗',
            ),
          );
          return;
        }
        resolve({
          accessToken: resp.access_token,
          expiresIn: resp.expires_in ?? 3600,
        });
      },
    });
    client.requestAccessToken({ prompt });
  });
}

// ---------------------------------------------------------------------------
// 2FA Security Layer (PBKDF2-SHA256 600k + AES-GCM + RFC 6238 TOTP)
// ---------------------------------------------------------------------------

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function decodeBase32(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export function generateBase32Secret(lengthBytes = 20): string {
  const bytes = new Uint8Array(lengthBytes);
  crypto.getRandomValues(bytes);
  let out = '';
  let bits = 0;
  let value = 0;
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function generateRecoveryCodes(count = 6): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const rand = new Uint8Array(12);
    crypto.getRandomValues(rand);
    let raw = '';
    for (let j = 0; j < 12; j++) {
      raw += chars[rand[j] % chars.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`);
  }
  return codes;
}

export function buildOtpAuthUri(
  secretBase32: string,
  account = 'deediao',
  issuer = 'XMind Studio',
): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(secretBase32)}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export async function generateTotpCode(
  secretBase32: string,
  timeMs = Date.now(),
  stepOffset = 0,
): Promise<string> {
  const keyBytes = decodeBase32(secretBase32);
  const counter = Math.floor(timeMs / 1000 / 30) + stepOffset;
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, counterBuf),
  );
  const offset = sig[sig.length - 1] & 0x0f;
  const binary =
    ((sig[offset] & 0x7f) << 24) |
    ((sig[offset + 1] & 0xff) << 16) |
    ((sig[offset + 2] & 0xff) << 8) |
    (sig[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export async function verifyTotpCode(
  secretBase32: string,
  code: string,
  timeMs = Date.now(),
): Promise<boolean> {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  for (const offset of [-1, 0, 1]) {
    const candidate = await generateTotpCode(secretBase32, timeMs, offset);
    if (candidate === normalized) return true;
  }
  return false;
}

async function deriveAesKey(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function hashPasswordPBKDF2(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<string> {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256,
  );
  return toBase64(new Uint8Array(bits));
}

export async function createSecurityConfig(
  masterPassword: string,
  totpSecretBase32: string,
  recoveryCodes: string[],
  iterations = PBKDF2_ITERATIONS,
): Promise<SecurityConfig> {
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const passwordHashB64 = await hashPasswordPBKDF2(
    masterPassword,
    salt,
    iterations,
  );
  const aesKey = await deriveAesKey(masterPassword, salt, iterations);
  const encryptedBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    aesKey,
    new TextEncoder().encode(totpSecretBase32),
  );
  const recoveryCodeHashes = await Promise.all(
    recoveryCodes.map((c) => sha256Hex(c.trim().toUpperCase())),
  );

  return {
    version: 1,
    saltB64: toBase64(salt),
    passwordHashB64,
    iterations,
    ivB64: toBase64(iv),
    encryptedTotpB64: toBase64(new Uint8Array(encryptedBuf)),
    recoveryCodeHashes,
    createdAt: new Date().toISOString(),
  };
}

export async function verifySecurityCredentials(
  config: SecurityConfig,
  masterPassword: string,
  secondFactorInput: string,
): Promise<{
  ok: boolean;
  usedRecoveryHash?: string;
  reason?: string;
}> {
  const salt = fromBase64(config.saltB64);
  const expectedHash = await hashPasswordPBKDF2(
    masterPassword,
    salt,
    config.iterations,
  );
  if (expectedHash !== config.passwordHashB64) {
    return { ok: false, reason: '主密碼錯誤' };
  }

  let totpSecret = '';
  try {
    const aesKey = await deriveAesKey(
      masterPassword,
      salt,
      config.iterations,
    );
    const iv = fromBase64(config.ivB64);
    const cipher = fromBase64(config.encryptedTotpB64);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
      aesKey,
      cipher.buffer as ArrayBuffer,
    );
    totpSecret = new TextDecoder().decode(plainBuf);
  } catch {
    return { ok: false, reason: '金鑰解密失敗' };
  }

  const trimmed = secondFactorInput.trim().toUpperCase();
  if (/^\d{6}$/.test(trimmed)) {
    const validTotp = await verifyTotpCode(totpSecret, trimmed);
    if (validTotp) return { ok: true };
    return { ok: false, reason: '6 位數驗證碼錯誤或已過期' };
  }

  const candidateHash = await sha256Hex(trimmed);
  if (config.recoveryCodeHashes.includes(candidateHash)) {
    return { ok: true, usedRecoveryHash: candidateHash };
  }
  return { ok: false, reason: '驗證碼或緊急恢復碼無效' };
}

export function loadSecurityConfig(): SecurityConfig | null {
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(SECURITY_CONFIG_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SecurityConfig;
    if (parsed && parsed.version === 1 && parsed.passwordHashB64) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function saveSecurityConfig(config: SecurityConfig): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(SECURITY_CONFIG_KEY, JSON.stringify(config));
}

export function isSecuritySessionValid(): boolean {
  if (typeof sessionStorage === 'undefined') return false;
  const raw = sessionStorage.getItem(SECURITY_SESSION_KEY);
  if (!raw) return false;
  const expiry = Number(raw);
  if (!Number.isFinite(expiry) || Date.now() >= expiry) {
    sessionStorage.removeItem(SECURITY_SESSION_KEY);
    return false;
  }
  return true;
}

export function grantSecuritySession(): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(
    SECURITY_SESSION_KEY,
    String(Date.now() + SECURITY_SESSION_TTL_MS),
  );
}

export function clearSecuritySession(): void {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.removeItem(SECURITY_SESSION_KEY);
}

export function readLockoutState(): LockoutState {
  if (typeof localStorage === 'undefined') {
    return { failures: 0, lockedUntil: 0 };
  }
  try {
    const raw = localStorage.getItem(SECURITY_LOCKOUT_KEY);
    if (!raw) return { failures: 0, lockedUntil: 0 };
    const parsed = JSON.parse(raw) as LockoutState;
    if (parsed.lockedUntil && Date.now() >= parsed.lockedUntil) {
      localStorage.removeItem(SECURITY_LOCKOUT_KEY);
      return { failures: 0, lockedUntil: 0 };
    }
    return {
      failures: Number(parsed.failures || 0),
      lockedUntil: Number(parsed.lockedUntil || 0),
    };
  } catch {
    return { failures: 0, lockedUntil: 0 };
  }
}

export function recordAuthFailure(): LockoutState {
  const current = readLockoutState();
  const failures = current.failures + 1;
  const lockedUntil =
    failures >= MAX_AUTH_FAILURES ? Date.now() + AUTH_LOCKOUT_MS : 0;
  const next = { failures, lockedUntil };
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SECURITY_LOCKOUT_KEY, JSON.stringify(next));
  }
  return next;
}

export function resetAuthFailures(): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.removeItem(SECURITY_LOCKOUT_KEY);
}
