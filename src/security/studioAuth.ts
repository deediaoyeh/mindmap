/**
 * studioAuth.ts — MindMap Pro 線上版與工作區雙重驗證安全核心模組
 *
 * 改編自「建立個人品牌網站 (Deediao Personal Brand Studio)」安全規範：
 * 1. 第一因素：WebCrypto PBKDF2-HMAC-SHA256 (600,000 次迭代 + 32-byte 隨機鹽值，常數時間比對)
 * 2. 第二因素 (2FA)：標準 RFC 6238 TOTP (HMAC-SHA1, 6 位數, 30 秒週期, 容許 ±1 時窗誤差) 或單次緊急恢復碼 (SHA-256 雜湊)
 * 3. 雲端雙重驗證中樞連通：直接支援個人品牌網站 Google Workspace 雲端中樞驗證（零明文金鑰落地公開倉庫）
 * 4. 離線金庫與離線 QR Code：內建 GF(256) Reed-Solomon 離線 QR Code SVG 產生器與本機金庫模式，密鑰絕不外傳第三方
 * 5. 暴力破解與連線防禦：10 分鐘內連續 5 次失敗鎖定 15 分鐘、憑證 2 小時效期、閒置 2 小時自動鎖定、獨立 CSRF Token 與安全稽核日誌
 */

export const PBKDF2_ITERATIONS = 600_000;
export const SESSION_MAX_LIFETIME_SEC = 2 * 3600; // 2 小時強制重新驗證（與個人品牌雲端工作台一致）
export const SESSION_IDLE_TIMEOUT_SEC = 2 * 3600; // 閒置 2 小時自動鎖定
export const MAX_FAILED_ATTEMPTS = 5; // 10 分鐘內最多 5 次失敗
export const FAILURE_WINDOW_MS = 10 * 60 * 1000;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 鎖定 15 分鐘

export const DEFAULT_BRAND_CLOUD_HUB_URL =
  'https://script.google.com/macros/s/AKfycbwqcOL2pWm9SN0eZB3w8hmg4tKJq929q-6cH4TcwhRppWOWREZYyXmex1FpaZFdiwWS/exec';

const SESSION_STORAGE_KEY = '__mindmap_studio_session_v1';
const LOCKOUT_STORAGE_KEY = '__mindmap_studio_lockout_v1';
const LOCAL_VAULT_STORAGE_KEY = '__mindmap_studio_local_vault_v1';
const SECURITY_PREFS_KEY = '__mindmap_studio_sec_prefs_v1';
const AUDIT_LOG_KEY = '__mindmap_studio_audit_v1';

export type AuthProviderMode = 'cloud-hub' | 'local-vault';

export interface StudioSession {
  token: string;
  csrfToken: string;
  provider: AuthProviderMode;
  createdAtMs: number;
  expiresAtMs: number;
  lastSeenMs: number;
}

export interface LocalVaultData {
  version: 1;
  createdAt: string;
  iterations: number;
  saltHex: string;
  passwordHashHex: string;
  totpSecret: string;
  recoveryCodeHashes: string[];
}

export interface SecurityPrefs {
  cloudHubUrl: string;
  preferredMode: AuthProviderMode;
  requireAuthOnLocal: boolean;
}

export interface AuditEntry {
  timestamp: string;
  event: string;
  detail: string;
}

interface LockoutState {
  failures: number[];
  lockUntilMs: number;
}

export function isCloudEnvironment(loc?: {
  protocol?: string;
  hostname?: string;
}): boolean {
  const target =
    loc ?? (typeof window !== 'undefined' ? window.location : undefined);
  if (!target) return false;
  if (target.protocol === 'file:') return false;
  const host = (target.hostname ?? '').toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.local')
  ) {
    return false;
  }
  return true;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length === 0 || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < out.length; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomHex(byteLength: number): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function bytesToBase32(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += alphabet[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32ToBytes(b32: string): Uint8Array {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = b32.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    value = (value << 5) | alphabet.indexOf(clean[i]);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function derivePbkdf2Hex(
  password: string,
  saltHex: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<string> {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: Number(iterations) || PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    baseKey,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

export function validatePasswordStrength(pw: string): void {
  if (!pw || pw.length < 10) {
    throw new Error('主管理密碼長度至少需 10 個字元。');
  }
  const hasLetter = /[A-Za-z]/.test(pw);
  const hasDigitOrSym = /[^A-Za-z]/.test(pw);
  if (!hasLetter || !hasDigitOrSym) {
    throw new Error('主管理密碼需同時包含英文字母與數字（或符號）以確保強度。');
  }
}

export async function computeTotpAt(
  secretB32: string,
  counter: number,
): Promise<string> {
  const keyBytes = base32ToBytes(secretB32);
  const msg = new Uint8Array(8);
  const hi = Math.floor(counter / 0x100000000);
  const lo = counter >>> 0;
  msg[0] = (hi >>> 24) & 0xff;
  msg[1] = (hi >>> 16) & 0xff;
  msg[2] = (hi >>> 8) & 0xff;
  msg[3] = hi & 0xff;
  msg[4] = (lo >>> 24) & 0xff;
  msg[5] = (lo >>> 16) & 0xff;
  msg[6] = (lo >>> 8) & 0xff;
  msg[7] = lo & 0xff;

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, msg));
  const offset = sig[sig.length - 1] & 0x0f;
  const code =
    (((sig[offset] & 0x7f) << 24) |
      ((sig[offset + 1] & 0xff) << 16) |
      ((sig[offset + 2] & 0xff) << 8) |
      (sig[offset + 3] & 0xff)) %
    1_000_000;
  return String(code).padStart(6, '0');
}

export async function verifyTotpCode(
  secretB32: string,
  userCode: string,
  nowMs = Date.now(),
): Promise<boolean> {
  const clean = (userCode || '').replace(/\D/g, '');
  if (clean.length !== 6) return false;
  const step = Math.floor(nowMs / 1000 / 30);
  for (const delta of [-1, 0, 1]) {
    const expected = await computeTotpAt(secretB32, step + delta);
    if (constantTimeEqual(expected, clean)) {
      return true;
    }
  }
  return false;
}

// =========================================================================
// 安全稽核日誌、偏好設定、暴力破解鎖定與連線憑證管理
// =========================================================================
export function recordSecurityAudit(event: string, detail = ''): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const prev = getSecurityAuditLog();
    const entry: AuditEntry = {
      timestamp: new Date().toISOString(),
      event,
      detail,
    };
    const next = [entry, ...prev].slice(0, 40);
    localStorage.setItem(AUDIT_LOG_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function getSecurityAuditLog(): AuditEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(AUDIT_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getSecurityPrefs(): SecurityPrefs {
  const defaults: SecurityPrefs = {
    cloudHubUrl: DEFAULT_BRAND_CLOUD_HUB_URL,
    preferredMode: 'cloud-hub',
    requireAuthOnLocal: false,
  };
  if (typeof localStorage === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem(SECURITY_PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SecurityPrefs>;
    return {
      cloudHubUrl: (parsed.cloudHubUrl || DEFAULT_BRAND_CLOUD_HUB_URL).trim(),
      preferredMode:
        parsed.preferredMode === 'local-vault' ? 'local-vault' : 'cloud-hub',
      requireAuthOnLocal: Boolean(parsed.requireAuthOnLocal),
    };
  } catch {
    return defaults;
  }
}

export function saveSecurityPrefs(next: Partial<SecurityPrefs>): SecurityPrefs {
  const merged = { ...getSecurityPrefs(), ...next };
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(SECURITY_PREFS_KEY, JSON.stringify(merged));
  }
  return merged;
}

function readLockoutState(): LockoutState {
  if (typeof localStorage === 'undefined') {
    return { failures: [], lockUntilMs: 0 };
  }
  try {
    const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return { failures: [], lockUntilMs: 0 };
    const parsed = JSON.parse(raw) as Partial<LockoutState>;
    return {
      failures: Array.isArray(parsed.failures) ? parsed.failures : [],
      lockUntilMs: Number(parsed.lockUntilMs) || 0,
    };
  } catch {
    return { failures: [], lockUntilMs: 0 };
  }
}

function writeLockoutState(state: LockoutState): void {
  if (typeof localStorage === 'undefined') return;
  localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(state));
}

export function getRemainingLockoutSeconds(nowMs = Date.now()): number {
  const st = readLockoutState();
  if (st.lockUntilMs > nowMs) {
    return Math.ceil((st.lockUntilMs - nowMs) / 1000);
  }
  return 0;
}

export function recordAuthFailure(reason: string, nowMs = Date.now()): number {
  const st = readLockoutState();
  const recent = st.failures.filter((t) => nowMs - t < FAILURE_WINDOW_MS);
  recent.push(nowMs);
  recordSecurityAudit('AUTH_FAIL', `${reason} (count=${recent.length})`);

  if (recent.length >= MAX_FAILED_ATTEMPTS) {
    const lockUntilMs = nowMs + LOCKOUT_DURATION_MS;
    writeLockoutState({ failures: [], lockUntilMs });
    recordSecurityAudit('ACCOUNT_LOCKOUT', '鎖定 15 分鐘');
    return Math.ceil(LOCKOUT_DURATION_MS / 1000);
  }
  writeLockoutState({ failures: recent, lockUntilMs: 0 });
  return 0;
}

export function clearAuthFailures(): void {
  writeLockoutState({ failures: [], lockUntilMs: 0 });
}

export function readValidSession(nowMs = Date.now()): StudioSession | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const sess = JSON.parse(raw) as StudioSession;
    if (!sess.token || !sess.expiresAtMs || sess.expiresAtMs <= nowMs) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      recordSecurityAudit('SESSION_EXPIRED', '超過 2 小時最長效期');
      return null;
    }
    if (nowMs - (sess.lastSeenMs || sess.createdAtMs) > SESSION_IDLE_TIMEOUT_SEC * 1000) {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
      recordSecurityAudit('SESSION_EXPIRED', '閒置超過 2 小時自動鎖定');
      return null;
    }
    return sess;
  } catch {
    return null;
  }
}

export function touchSessionActivity(nowMs = Date.now()): StudioSession | null {
  const sess = readValidSession(nowMs);
  if (!sess) return null;
  const updated: StudioSession = { ...sess, lastSeenMs: nowMs };
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updated));
  }
  return updated;
}

export function saveStudioSession(
  provider: AuthProviderMode,
  token?: string,
  csrfToken?: string,
  expiresAtSec?: number,
): StudioSession {
  const nowMs = Date.now();
  const expMs = expiresAtSec
    ? expiresAtSec * 1000
    : nowMs + SESSION_MAX_LIFETIME_SEC * 1000;
  const sess: StudioSession = {
    token: token || randomHex(32),
    csrfToken: csrfToken || randomHex(32),
    provider,
    createdAtMs: nowMs,
    expiresAtMs: expMs,
    lastSeenMs: nowMs,
  };
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sess));
  }
  return sess;
}

export function logoutStudioSession(): void {
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  }
  recordSecurityAudit('MANUAL_LOCK', '手動鎖定登出工作區');
}

export function shouldRequireWorkspaceAuth(): boolean {
  if (isCloudEnvironment()) return true;
  return getSecurityPrefs().requireAuthOnLocal;
}

// =========================================================================
// 雲端雙重驗證（連通「建立個人品牌網站」Google Workspace 安全中樞）
// =========================================================================
export async function verifyCloudHubLogin(
  password: string,
  secondFactor: string,
  hubUrl = getSecurityPrefs().cloudHubUrl,
): Promise<StudioSession> {
  const remLock = getRemainingLockoutSeconds();
  if (remLock > 0) {
    throw new Error(
      `驗證失敗次數過多，安全閘門已鎖定，請於 ${Math.ceil(remLock / 60)} 分鐘（${remLock} 秒）後再試。`,
    );
  }
  if (!hubUrl) {
    throw new Error('尚未設定 Google Workspace 雲端驗證中樞網址。');
  }

  const saltResp = await fetch(hubUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'studio_auth_salt' }),
  });
  if (!saltResp.ok) {
    throw new Error(`雲端安全中樞連線異常 (${saltResp.status})`);
  }
  const saltData = (await saltResp.json()) as {
    ok?: boolean;
    configured?: boolean;
    saltHex?: string;
    iterations?: number;
    message?: string;
  };
  if (!saltData.ok || !saltData.configured || !saltData.saltHex) {
    throw new Error(
      saltData.message ||
        '雲端雙重驗證金鑰尚未就緒，或可切換至「本機離線雙重驗證金庫」。',
    );
  }

  const dkHex = await derivePbkdf2Hex(
    password,
    saltData.saltHex,
    saltData.iterations || PBKDF2_ITERATIONS,
  );

  const loginResp = await fetch(hubUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'studio_auth_login',
      dkHex,
      secondFactor: secondFactor.trim().toUpperCase(),
    }),
  });
  if (!loginResp.ok) {
    throw new Error(`雲端驗證請求失敗 (${loginResp.status})`);
  }
  const loginData = (await loginResp.json()) as {
    ok?: boolean;
    token?: string;
    csrfToken?: string;
    expiresAt?: number;
    message?: string;
  };

  if (!loginData.ok || !loginData.token) {
    recordAuthFailure('cloud_hub_rejected');
    throw new Error(
      loginData.message || '主管理密碼或 6 位數動態驗證碼（恢復碼）不正確。',
    );
  }

  clearAuthFailures();
  recordSecurityAudit('LOGIN_SUCCESS', 'provider=cloud-hub (PBKDF2+TOTP)');
  return saveStudioSession(
    'cloud-hub',
    loginData.token,
    loginData.csrfToken,
    loginData.expiresAt,
  );
}

// =========================================================================
// 本機 / 自訂雙重驗證金庫（移植自 security.py，含離線 QR Code SVG 與單次恢復碼）
// =========================================================================
export function hasLocalVault(): boolean {
  if (typeof localStorage === 'undefined') return false;
  return Boolean(localStorage.getItem(LOCAL_VAULT_STORAGE_KEY));
}

function loadLocalVault(): LocalVaultData | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_VAULT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as LocalVaultData) : null;
  } catch {
    return null;
  }
}

export function prepareTotpEnrollment(accountLabel = 'Deediao'): {
  secret: string;
  otpauthUri: string;
  qrSvg: string;
} {
  const raw = new Uint8Array(20);
  crypto.getRandomValues(raw);
  const secret = bytesToBase32(raw);
  const issuer = 'MindMapStudio';
  const otpauthUri =
    `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(accountLabel)}` +
    `?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  const qrSvg = generateQrSvg(otpauthUri);
  return { secret, otpauthUri, qrSvg };
}

export async function initializeLocalVault(
  password: string,
  totpSecret: string,
  totpCode: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<{ session: StudioSession; recoveryCodes: string[] }> {
  validatePasswordStrength(password);
  const validTotp = await verifyTotpCode(totpSecret, totpCode);
  if (!validTotp) {
    recordAuthFailure('setup_totp_mismatch');
    throw new Error(
      '6 位數動態驗證碼不正確，請用 Google Authenticator / 內建密碼 App 掃描上方 QR Code 後輸入顯示的 6 位數字。',
    );
  }

  const saltHex = randomHex(32);
  const passwordHashHex = await derivePbkdf2Hex(password, saltHex, iterations);

  const recoveryCodes: string[] = [];
  const recoveryCodeHashes: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    const p1 = randomHex(2).toUpperCase();
    const p2 = randomHex(2).toUpperCase();
    const p3 = randomHex(2).toUpperCase();
    const code = `${p1}-${p2}-${p3}`;
    recoveryCodes.push(code);
    recoveryCodeHashes.push(await sha256Hex(code));
  }

  const vault: LocalVaultData = {
    version: 1,
    createdAt: new Date().toISOString(),
    iterations,
    saltHex,
    passwordHashHex,
    totpSecret,
    recoveryCodeHashes,
  };
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(LOCAL_VAULT_STORAGE_KEY, JSON.stringify(vault));
  }
  clearAuthFailures();
  recordSecurityAudit('VAULT_INITIALIZED', '建立本機 PBKDF2 + TOTP 雙重驗證金庫');
  const session = saveStudioSession('local-vault');
  return { session, recoveryCodes };
}

export async function verifyLocalVaultLogin(
  password: string,
  secondFactor: string,
): Promise<StudioSession> {
  const remLock = getRemainingLockoutSeconds();
  if (remLock > 0) {
    throw new Error(
      `嘗試失敗次數過多，系統已暫時鎖定，請於 ${remLock} 秒後再試。`,
    );
  }

  const vault = loadLocalVault();
  if (!vault) {
    throw new Error('尚未建立本機雙重驗證金庫，請先切換至雲端中樞驗證或完成首次初始化。');
  }

  const actualHash = await derivePbkdf2Hex(
    password || '',
    vault.saltHex,
    vault.iterations || PBKDF2_ITERATIONS,
  );
  if (!constantTimeEqual(actualHash, vault.passwordHashHex)) {
    recordAuthFailure('bad_password');
    throw new Error('主管理密碼或 6 位數動態驗證碼不正確。');
  }

  const clean2fa = (secondFactor || '').trim().toUpperCase();
  const totpOk = await verifyTotpCode(vault.totpSecret, clean2fa);
  let usedRecovery = false;

  if (!totpOk) {
    const candidateHash = await sha256Hex(clean2fa);
    const idx = vault.recoveryCodeHashes.findIndex((h) =>
      constantTimeEqual(candidateHash, h),
    );
    if (idx >= 0) {
      vault.recoveryCodeHashes.splice(idx, 1);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LOCAL_VAULT_STORAGE_KEY, JSON.stringify(vault));
      }
      usedRecovery = true;
    } else {
      recordAuthFailure('bad_2fa');
      throw new Error('主管理密碼或 6 位數動態驗證碼不正確。');
    }
  }

  clearAuthFailures();
  recordSecurityAudit(
    'LOGIN_SUCCESS',
    usedRecovery ? 'provider=local-vault (recovery_code)' : 'provider=local-vault (totp)',
  );
  return saveStudioSession('local-vault');
}

// =========================================================================
// 離線 GF(256) Reed-Solomon QR Code SVG 產生器 (移植自個人品牌網站 security.py)
// =========================================================================
const QR_VERSIONS: Record<number, [number, number, number, number[]]> = {
  3: [70, 15, 1, [6, 22]],
  4: [100, 20, 1, [6, 26]],
  5: [134, 26, 1, [6, 30]],
  6: [172, 18, 2, [6, 34]],
  7: [196, 20, 2, [6, 22, 38]],
};

const GF_EXP = new Array<number>(512).fill(0);
const GF_LOG = new Array<number>(256).fill(0);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(nsym: number): number[] {
  let g = [1];
  for (let i = 0; i < nsym; i += 1) {
    const nxt = new Array<number>(g.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < g.length; j += 1) {
      nxt[j] ^= g[j];
      nxt[j + 1] ^= gfMul(g[j], factor);
    }
    g = nxt;
  }
  return g;
}

function rsEncode(dataBytes: number[], nsym: number): number[] {
  const gen = rsGeneratorPoly(nsym);
  const res = [...dataBytes, ...new Array<number>(nsym).fill(0)];
  for (let i = 0; i < dataBytes.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 1; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(dataBytes.length);
}

export function generateQrSvg(text: string): string {
  const payload = Array.from(new TextEncoder().encode(text));
  let ver: number | null = null;
  for (const v of [3, 4, 5, 6, 7]) {
    const [totalCw, ecCw, blocks] = QR_VERSIONS[v];
    if (payload.length + 3 <= totalCw - ecCw * blocks) {
      ver = v;
      break;
    }
  }
  if (ver === null) return '';

  const [totalCw, ecCw, blocks, align] = QR_VERSIONS[ver];
  const dataCap = totalCw - ecCw * blocks;

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let b = len - 1; b >= 0; b -= 1) {
      bits.push((val >> b) & 1);
    }
  };

  pushBits(0b0100, 4);
  pushBits(payload.length, 8);
  for (const byte of payload) pushBits(byte, 8);
  const term = Math.min(4, dataCap * 8 - bits.length);
  for (let i = 0; i < term; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) byte = (byte << 1) | bits[i + b];
    codewords.push(byte);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (codewords.length < dataCap) {
    codewords.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  const blockSize = Math.floor(dataCap / blocks);
  const remBlocks = dataCap % blocks;
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let pos = 0;
  for (let b = 0; b < blocks; b += 1) {
    const extra = remBlocks !== 0 && b >= blocks - remBlocks ? 1 : 0;
    const blk = codewords.slice(pos, pos + blockSize + extra);
    pos += blk.length;
    dataBlocks.push(blk);
    ecBlocks.push(rsEncode(blk, ecCw));
  }

  const finalCw: number[] = [];
  const maxDLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) finalCw.push(blk[i]);
    }
  }
  for (let i = 0; i < ecCw; i += 1) {
    for (const eb of ecBlocks) finalCw.push(eb[i]);
  }

  const size = 17 + 4 * ver;
  const grid: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false),
  );
  const reserved: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false),
  );

  const setMod = (r: number, c: number, val: boolean, res = true) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = val;
      if (res) reserved[r][c] = true;
    }
  };

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const inOuter =
          r >= 0 && r <= 6 && c >= 0 && c <= 6 && (r === 0 || r === 6 || c === 0 || c === 6);
        const inInner = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setMod(top + r, left + c, inOuter || inInner, true);
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    setMod(6, i, i % 2 === 0, true);
    setMod(i, 6, i % 2 === 0, true);
  }

  for (const r of align) {
    for (const c of align) {
      if (
        (r < 9 && c < 9) ||
        (r < 9 && c > size - 10) ||
        (r > size - 10 && c < 9)
      ) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setMod(r + dr, c + dc, dist === 0 || dist === 2, true);
        }
      }
    }
  }

  for (let i = 0; i < 9; i += 1) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }
  setMod(size - 8, 8, true, true);

  const stream: number[] = [];
  for (const cw of finalCw) {
    for (let b = 7; b >= 0; b -= 1) stream.push((cw >> b) & 1);
  }
  while (stream.length < size * size) stream.push(0);

  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (!reserved[r][c]) {
          let bit = stream[bitIdx];
          bitIdx += 1;
          if ((r + c) % 2 === 0) bit ^= 1;
          grid[r][c] = Boolean(bit);
        }
      }
    }
    upward = !upward;
  }

  const fmtBits = Array.from({ length: 15 }, (_, idx) => (0x77c4 >> (14 - idx)) & 1);
  const fmtCoords1: Array<[number, number]> = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  fmtCoords1.forEach(([r, c], idx) => {
    grid[r][c] = Boolean(fmtBits[idx]);
  });
  for (let i = 0; i < 7; i += 1) grid[size - 1 - i][8] = Boolean(fmtBits[i]);
  for (let i = 7; i < 15; i += 1) grid[8][size - 15 + i] = Boolean(fmtBits[i]);

  const margin = 3;
  const total = size + margin * 2;
  const rects: string[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (grid[r][c]) {
        rects.push(`<rect x="${c + margin}" y="${r + margin}" width="1" height="1"/>`);
      }
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" ` +
    `width="180" height="180" shape-rendering="crispEdges">` +
    `<rect width="${total}" height="${total}" fill="#faf8f4"/>` +
    `<g fill="#1d1c19">${rects.join('')}</g></svg>`
  );
}
