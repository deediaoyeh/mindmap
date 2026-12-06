import QRCode from 'qrcode';
import React, { useEffect, useState } from 'react';
import {
  buildOtpAuthUri,
  createSecurityConfig,
  DEFAULT_GOOGLE_CLIENT_ID,
  generateBase32Secret,
  generateRecoveryCodes,
  getSavedAuthClientId,
  grantSecuritySession,
  isLocalHost,
  loadSecurityConfig,
  MAX_AUTH_FAILURES,
  readLockoutState,
  recordAuthFailure,
  requestGoogleLoginToken,
  resetAuthFailures,
  saveAuthClientId,
  saveSecurityConfig,
  storeAuthToken,
  storeAuthUser,
  verifyGoogleAccessToken,
  verifySecurityCredentials,
  verifyTotpCode,
  type AuthenticatedUser,
  type SecurityConfig,
} from '../core/auth';
import {
  pullSecurityConfigFromDrive,
  pushSecurityConfigToDrive,
} from '../core/driveWorkspaceSync';
import { APP_VERSION } from '../version';

interface AuthGateProps {
  hasToken: boolean;
  authToken?: string | null;
  isUnlocked: boolean;
  onAuthenticated: (token: string, user: AuthenticatedUser) => void;
  onUnlocked: () => void;
  onLogout: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  hasToken,
  authToken,
  isUnlocked,
  onAuthenticated,
  onUnlocked,
  onLogout,
}) => {
  const [customClientId, setCustomClientId] = useState(() => {
    const saved = getSavedAuthClientId();
    return saved === DEFAULT_GOOGLE_CLIENT_ID ? '' : saved;
  });
  const [showClientConfig, setShowClientConfig] = useState(false);
  const [showClientIdText, setShowClientIdText] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 2FA Security Gate states (enforced on BOTH localhost and online)
  const [secConfig, setSecConfig] = useState<SecurityConfig | null>(() =>
    loadSecurityConfig(),
  );
  const [masterPassword, setMasterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [secondFactor, setSecondFactor] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [lockout, setLockout] = useState(readLockoutState);

  useEffect(() => {
    if (!hasToken || isUnlocked || secConfig || !authToken) return;
    let cancelled = false;
    pullSecurityConfigFromDrive(authToken)
      .then((remoteCfg) => {
        if (cancelled || !remoteCfg) return;
        saveSecurityConfig(remoteCfg);
        setSecConfig(remoteCfg);
      })
      .catch(() => {
        // Ignore if Drive security config does not exist yet.
      });
    return () => {
      cancelled = true;
    };
  }, [hasToken, isUnlocked, secConfig, authToken]);

  useEffect(() => {
    if (hasToken && !isUnlocked && !secConfig && !totpSecret) {
      setTotpSecret(generateBase32Secret());
      setRecoveryCodes(generateRecoveryCodes(6));
    }
  }, [hasToken, isUnlocked, secConfig, totpSecret]);

  useEffect(() => {
    if (!totpSecret || secConfig) return;
    const uri = buildOtpAuthUri(totpSecret);
    QRCode.toDataURL(uri, { width: 196, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [totpSecret, secConfig]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const activeClientId =
        customClientId.trim() || getSavedAuthClientId() || DEFAULT_GOOGLE_CLIENT_ID;
      if (customClientId.trim()) {
        saveAuthClientId(customClientId.trim());
      }
      const { accessToken, expiresIn } = await requestGoogleLoginToken(
        activeClientId,
        'select_account',
      );
      const user = await verifyGoogleAccessToken(accessToken, activeClientId);
      storeAuthToken(accessToken, expiresIn);
      storeAuthUser(user);
      onAuthenticated(accessToken, user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google 登入失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleCopySecret = async () => {
    if (!totpSecret) return;
    await navigator.clipboard.writeText(totpSecret);
    setCopiedSecret(true);
    window.setTimeout(() => setCopiedSecret(false), 2000);
  };

  const handleCopyRecovery = async () => {
    if (recoveryCodes.length === 0) return;
    await navigator.clipboard.writeText(recoveryCodes.join('\n'));
    setCopiedRecovery(true);
    window.setTimeout(() => setCopiedRecovery(false), 2000);
  };

  const handleSetupSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (masterPassword.length < 8) {
      setError('主管理密碼長度至少需 8 個字元');
      return;
    }
    if (masterPassword !== confirmPassword) {
      setError('兩次輸入的主管理密碼不一致');
      return;
    }

    setLoading(true);
    try {
      const validTotp = await verifyTotpCode(totpSecret, secondFactor);
      if (!validTotp) {
        setError(
          '6 位數動態驗證碼不正確，請確認手機 Google Authenticator 已掃描 QR Code 並輸入最新動態碼',
        );
        return;
      }

      const cfg = await createSecurityConfig(
        masterPassword,
        totpSecret,
        recoveryCodes,
      );
      saveSecurityConfig(cfg);
      if (authToken) {
        await pushSecurityConfigToDrive(authToken, cfg).catch(() => {});
      }
      setSecConfig(cfg);
      grantSecuritySession();
      resetAuthFailures();
      onUnlocked();
    } catch (err) {
      setError(err instanceof Error ? err.message : '建立安全鎖失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleUnlockSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secConfig) return;
    setError(null);
    const currentLockout = readLockoutState();
    setLockout(currentLockout);
    if (currentLockout.lockedUntil > Date.now()) {
      const mins = Math.ceil(
        (currentLockout.lockedUntil - Date.now()) / 60000,
      );
      setError(`嘗試次數過多，請於 ${mins} 分鐘後再試`);
      return;
    }

    setLoading(true);
    try {
      const res = await verifySecurityCredentials(
        secConfig,
        masterPassword,
        secondFactor,
      );
      if (!res.ok) {
        const nextLockout = recordAuthFailure();
        setLockout(nextLockout);
        const remaining = Math.max(0, MAX_AUTH_FAILURES - nextLockout.failures);
        setError(`${res.reason ?? '驗證失敗'}（剩餘 ${remaining} 次機會）`);
        return;
      }

      if (res.usedRecoveryHash) {
        const updated: SecurityConfig = {
          ...secConfig,
          recoveryCodeHashes: secConfig.recoveryCodeHashes.filter(
            (h) => h !== res.usedRecoveryHash,
          ),
        };
        saveSecurityConfig(updated);
        setSecConfig(updated);
      }

      resetAuthFailures();
      grantSecuritySession();
      onUnlocked();
    } finally {
      setLoading(false);
    }
  };

  const localEnv = isLocalHost();

  return (
    <div className="auth-gate-backdrop">
      <div className={`auth-gate-card ${hasToken && !secConfig ? 'is-wide' : ''}`}>
        <div className="auth-gate-header">
          <div className="auth-gate-logo">XMind Studio</div>
          <span className="version-badge">{APP_VERSION}</span>
        </div>

        {!hasToken ? (
          <>
            <h1 className="auth-gate-title">個人專屬心智圖工作台</h1>
            <p className="auth-gate-desc">
              {localEnv
                ? '本地端與遠端統一認證：請先通過 Google 帳號白名單登入，再進行 Google Authenticator 動態密碼驗證。'
                : '網路端安全認證：請先通過 Google 帳號白名單登入，再進行 Google Authenticator 動態密碼驗證。'}
            </p>

            {error && <div className="auth-gate-error">{error}</div>}

            <button
              type="button"
              className="auth-google-btn"
              onClick={handleGoogleSignIn}
              disabled={loading}
            >
              <span className="auth-google-mark">G</span>
              <span>{loading ? '驗證中...' : '使用 Google 帳號登入'}</span>
            </button>

            <div className="auth-gate-footer">
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => setShowClientConfig((v) => !v)}
              >
                {showClientConfig
                  ? '收合 OAuth Client ID 設定'
                  : '進階：自訂 OAuth Client ID'}
              </button>
              {showClientConfig && (
                <div className="auth-client-box">
                  <label htmlFor="mindmap-oauth-client-id">
                    Google OAuth 2.0 Client ID（預設已遮蔽保護）
                  </label>
                  <div className="auth-input-row">
                    <input
                      id="mindmap-oauth-client-id"
                      type={showClientIdText ? 'text' : 'password'}
                      value={customClientId}
                      onChange={(e) => setCustomClientId(e.target.value)}
                      placeholder="已套用預設受保護 Client ID（如需覆寫請輸入）"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      className="auth-toggle-btn"
                      onClick={() => setShowClientIdText((v) => !v)}
                    >
                      {showClientIdText ? '隱藏' : '顯示'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        ) : !secConfig ? (
          <form onSubmit={handleSetupSecurity} className="auth-2fa-form">
            <h1 className="auth-gate-title">
              設定 Google Authenticator 雙重驗證 (2FA)
            </h1>
            <p className="auth-gate-desc">
              {localEnv
                ? '本地端安全模式：採用 PBKDF2-SHA256 六十萬次雜湊 ＋ RFC 6238 手機 6 位數動態驗證碼保護本機工作區。'
                : '採用 PBKDF2-SHA256 六十萬次雜湊 ＋ RFC 6238 手機 6 位數動態驗證碼，遠端連線須完成雙重驗證設定。'}
            </p>

            {error && <div className="auth-gate-error">{error}</div>}

            <div className="auth-step-box">
              <div className="auth-step-title">
                步驟 1：設定主管理密碼（至少 8 個字元）
              </div>
              <label className="auth-field">
                <span>主管理密碼</span>
                <div className="auth-input-row">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={masterPassword}
                    onChange={(e) => setMasterPassword(e.target.value)}
                    placeholder="輸入主管理密碼..."
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    className="auth-toggle-btn"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? '隱藏密碼' : '顯示密碼'}
                  </button>
                </div>
              </label>

              <label className="auth-field">
                <span>確認主管理密碼</span>
                <div className="auth-input-row">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="再次輸入主管理密碼..."
                    minLength={8}
                    required
                  />
                  <button
                    type="button"
                    className="auth-toggle-btn"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? '隱藏密碼' : '顯示密碼'}
                  </button>
                </div>
              </label>
            </div>

            <div className="auth-step-box">
              <div className="auth-step-title">
                步驟 2：使用 Google Authenticator 掃描 QR Code
              </div>
              <div className="auth-qr-row">
                {qrDataUrl && (
                  <div className="auth-qr-wrap">
                    <img
                      src={qrDataUrl}
                      alt="Google Authenticator QR Code"
                      width={168}
                      height={168}
                    />
                  </div>
                )}
                <div className="auth-secret-col">
                  <div className="auth-secret-label">
                    手動輸入密鑰 (Base32)：
                  </div>
                  <code className="auth-secret-code">{totpSecret}</code>
                  <button
                    type="button"
                    className="auth-toggle-btn"
                    onClick={handleCopySecret}
                  >
                    {copiedSecret ? '✓ 已複製密鑰' : '複製密鑰'}
                  </button>
                </div>
              </div>
            </div>

            <div className="auth-step-box">
              <div className="auth-step-header">
                <span className="auth-step-title">
                  步驟 3：備份緊急恢復碼（各限用一次）
                </span>
                <button
                  type="button"
                  className="auth-toggle-btn"
                  onClick={handleCopyRecovery}
                >
                  {copiedRecovery ? '✓ 已複製' : '全部複製'}
                </button>
              </div>
              <div className="auth-recovery-grid">
                {recoveryCodes.map((code) => (
                  <code key={code}>{code}</code>
                ))}
              </div>
            </div>

            <div className="auth-step-box">
              <div className="auth-step-title">
                步驟 4：輸入 Google Authenticator 顯示的 6 位數動態驗證碼
              </div>
              <label className="auth-field">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={secondFactor}
                  onChange={(e) => setSecondFactor(e.target.value)}
                  placeholder="輸入 6 位數動態碼 (例如 123456)"
                  required
                />
              </label>
            </div>

            <div className="auth-actions">
              <button
                type="submit"
                className="auth-google-btn"
                disabled={loading}
              >
                {loading ? '驗證並加密中...' : '確認啟用 2FA 並進入工作區'}
              </button>
              {!localEnv && (
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={onLogout}
                >
                  登出 Google 帳號
                </button>
              )}
            </div>
          </form>
        ) : (
          <form onSubmit={handleUnlockSecurity} className="auth-2fa-form">
            <h1 className="auth-gate-title">雙重驗證解鎖</h1>
            <p className="auth-gate-desc">
              請輸入主管理密碼與 Google Authenticator 6 位數動態驗證碼（或 12 碼緊急恢復碼）。
            </p>

            {error && <div className="auth-gate-error">{error}</div>}

            <label className="auth-field">
              <span>主管理密碼</span>
              <div className="auth-input-row">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={masterPassword}
                  onChange={(e) => setMasterPassword(e.target.value)}
                  placeholder="輸入主管理密碼..."
                  required
                />
                <button
                  type="button"
                  className="auth-toggle-btn"
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? '隱藏密碼' : '顯示密碼'}
                </button>
              </div>
            </label>

            <label className="auth-field">
              <span>6 位數動態驗證碼 / 緊急恢復碼</span>
              <input
                type="text"
                value={secondFactor}
                onChange={(e) => setSecondFactor(e.target.value)}
                placeholder="123456 或 XXXX-XXXX-XXXX"
                required
              />
            </label>

            {lockout.failures > 0 && lockout.lockedUntil === 0 && (
              <div className="auth-hint">
                已錯誤 {lockout.failures} / {MAX_AUTH_FAILURES} 次
              </div>
            )}

            <div className="auth-actions">
              <button
                type="submit"
                className="auth-google-btn"
                disabled={loading}
              >
                {loading ? '驗證中...' : '解鎖工作區'}
              </button>
              {!localEnv && (
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={onLogout}
                >
                  切換 Google 帳號
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
