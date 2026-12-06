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
  type AuthenticatedUser,
  type SecurityConfig,
} from '../core/auth';
import { APP_VERSION } from '../version';

interface AuthGateProps {
  hasToken: boolean;
  isUnlocked: boolean;
  onAuthenticated: (token: string, user: AuthenticatedUser) => void;
  onUnlocked: () => void;
  onLogout: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  hasToken,
  isUnlocked,
  onAuthenticated,
  onUnlocked,
  onLogout,
}) => {
  const [clientId, setClientId] = useState(getSavedAuthClientId);
  const [showClientConfig, setShowClientConfig] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 2FA Security Gate states (enforced on non-localhost, bypassed locally)
  const [secConfig, setSecConfig] = useState<SecurityConfig | null>(() =>
    loadSecurityConfig(),
  );
  const [masterPassword, setMasterPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [secondFactor, setSecondFactor] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [setupConfirmed, setSetupConfirmed] = useState(false);
  const [lockout, setLockout] = useState(readLockoutState);

  useEffect(() => {
    if (hasToken && !isUnlocked && !secConfig && !totpSecret) {
      setTotpSecret(generateBase32Secret());
      setRecoveryCodes(generateRecoveryCodes(6));
    }
  }, [hasToken, isUnlocked, secConfig, totpSecret]);

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const activeClientId = clientId.trim() || DEFAULT_GOOGLE_CLIENT_ID;
      saveAuthClientId(activeClientId);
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

  const handleSetupSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (masterPassword.length < 10) {
      setError('主密碼長度至少需 10 個字元');
      return;
    }
    if (masterPassword !== confirmPassword) {
      setError('兩次輸入的主密碼不一致');
      return;
    }
    if (!setupConfirmed) {
      setError('請確認已妥善備份 TOTP 密鑰與緊急恢復碼');
      return;
    }
    setLoading(true);
    try {
      const cfg = await createSecurityConfig(
        masterPassword,
        totpSecret,
        recoveryCodes,
      );
      saveSecurityConfig(cfg);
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
      <div className="auth-gate-card">
        <div className="auth-gate-header">
          <div className="auth-gate-logo">XMind Studio</div>
          <span className="version-badge">{APP_VERSION}</span>
        </div>

        {!hasToken ? (
          <>
            <h1 className="auth-gate-title">個人專屬心智圖工作台</h1>
            <p className="auth-gate-desc">
              {localEnv
                ? '本地端模式：請使用授權 Google 帳號登入即可開啟工作區。'
                : '網路端安全模式：請先通過 Google 帳號白名單認證，並完成雙重驗證 (2FA)。'}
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
                {showClientConfig ? '收合 OAuth Client ID 設定' : '進階：自訂 OAuth Client ID'}
              </button>
              {showClientConfig && (
                <div className="auth-client-box">
                  <label htmlFor="mindmap-oauth-client-id">
                    Google OAuth 2.0 Client ID
                  </label>
                  <input
                    id="mindmap-oauth-client-id"
                    type="text"
                    value={clientId}
                    onChange={(e) => setClientId(e.target.value)}
                    placeholder={DEFAULT_GOOGLE_CLIENT_ID}
                  />
                </div>
              )}
            </div>
          </>
        ) : !secConfig ? (
          <form onSubmit={handleSetupSecurity} className="auth-2fa-form">
            <h1 className="auth-gate-title">設定網路端雙重驗證 (2FA)</h1>
            <p className="auth-gate-desc">
              偵測到遠端連線環境，首次使用請設定主密碼與 TOTP 驗證器。
            </p>

            {error && <div className="auth-gate-error">{error}</div>}

            <div className="auth-secret-box">
              <div>
                <strong>TOTP 手動密鑰 (Base32)：</strong>
                <code>{totpSecret}</code>
              </div>
              <div className="auth-otp-uri">
                {buildOtpAuthUri(totpSecret)}
              </div>
              <div className="auth-recovery-list">
                <strong>緊急恢復碼（各限用一次）：</strong>
                <div className="auth-recovery-grid">
                  {recoveryCodes.map((code) => (
                    <code key={code}>{code}</code>
                  ))}
                </div>
              </div>
            </div>

            <label className="auth-field">
              <span>主密碼（至少 10 字元）</span>
              <input
                type="password"
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                required
              />
            </label>

            <label className="auth-field">
              <span>確認主密碼</span>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </label>

            <label className="auth-checkbox">
              <input
                type="checkbox"
                checked={setupConfirmed}
                onChange={(e) => setSetupConfirmed(e.target.checked)}
              />
              <span>我已妥善保存 TOTP 密鑰與緊急恢復碼</span>
            </label>

            <div className="auth-actions">
              <button
                type="submit"
                className="auth-google-btn"
                disabled={loading}
              >
                {loading ? '加密建立中...' : '啟用並進入工作區'}
              </button>
              <button
                type="button"
                className="auth-link-btn"
                onClick={onLogout}
              >
                登出 Google 帳號
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleUnlockSecurity} className="auth-2fa-form">
            <h1 className="auth-gate-title">雙重驗證解鎖</h1>
            <p className="auth-gate-desc">
              請輸入主密碼與 6 位數 TOTP 驗證碼（或 12 碼緊急恢復碼）。
            </p>

            {error && <div className="auth-gate-error">{error}</div>}

            <label className="auth-field">
              <span>主密碼</span>
              <input
                type="password"
                value={masterPassword}
                onChange={(e) => setMasterPassword(e.target.value)}
                required
              />
            </label>

            <label className="auth-field">
              <span>6 位數驗證碼 / 緊急恢復碼</span>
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
              <button
                type="button"
                className="auth-link-btn"
                onClick={onLogout}
              >
                切換 Google 帳號
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
