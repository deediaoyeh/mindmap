import React, { useEffect, useState } from 'react';
import {
  DEFAULT_BRAND_CLOUD_HUB_URL,
  getRemainingLockoutSeconds,
  getSecurityAuditLog,
  getSecurityPrefs,
  hasLocalVault,
  initializeLocalVault,
  isCloudEnvironment,
  prepareTotpEnrollment,
  saveSecurityPrefs,
  verifyCloudHubLogin,
  verifyLocalVaultLogin,
  type AuthProviderMode,
  type StudioSession,
} from '../security/studioAuth';
import { APP_VERSION } from '../version';

interface SecurityGateOverlayProps {
  onAuthenticated: (session: StudioSession) => void;
}

export const SecurityGateOverlay: React.FC<SecurityGateOverlayProps> = ({
  onAuthenticated,
}) => {
  const prefs = getSecurityPrefs();
  const [provider, setProvider] = useState<AuthProviderMode>(() =>
    hasLocalVault() && prefs.preferredMode === 'local-vault'
      ? 'local-vault'
      : 'cloud-hub',
  );
  const [password, setPassword] = useState('');
  const [secondFactor, setSecondFactor] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lockSec, setLockSec] = useState(() => getRemainingLockoutSeconds());
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [enrollment, setEnrollment] = useState<{
    secret: string;
    otpauthUri: string;
    qrSvg: string;
  } | null>(null);
  const [setupPw, setSetupPw] = useState('');
  const [setupCode, setSetupCode] = useState('');
  const [issuedRecovery, setIssuedRecovery] = useState<string[] | null>(null);
  const [pendingSession, setPendingSession] = useState<StudioSession | null>(
    null,
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLockSec(getRemainingLockoutSeconds());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const sess =
        provider === 'cloud-hub'
          ? await verifyCloudHubLogin(password, secondFactor)
          : await verifyLocalVaultLogin(password, secondFactor);
      saveSecurityPrefs({ preferredMode: provider });
      setPassword('');
      setSecondFactor('');
      onAuthenticated(sess);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '雙重驗證失敗，請重試。',
      );
      setLockSec(getRemainingLockoutSeconds());
    } finally {
      setSubmitting(false);
    }
  };

  const startLocalEnrollment = () => {
    setErrorMsg('');
    setEnrollment(prepareTotpEnrollment('Deediao'));
    setShowSetupWizard(true);
  };

  const handleCompleteSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      const res = await initializeLocalVault(
        setupPw,
        enrollment.secret,
        setupCode,
      );
      saveSecurityPrefs({ preferredMode: 'local-vault' });
      setIssuedRecovery(res.recoveryCodes);
      setPendingSession(res.session);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '初始化失敗');
    } finally {
      setSubmitting(false);
    }
  };

  if (issuedRecovery && pendingSession) {
    return (
      <div className="cloud-auth-overlay">
        <div className="cloud-auth-card">
          <span className="cloud-gate-kicker">
            RECOVERY CODES · 單次緊急恢復碼
          </span>
          <h1 className="cloud-gate-title">請妥善保存 6 組緊急恢復碼</h1>
          <p className="cloud-gate-desc">
            當手機不在身邊或更換驗證器時，可輸入任一組單次恢復碼代替 6 位數驗證碼登入（每組使用後自動註銷，系統僅保存 SHA-256 雜湊）：
          </p>
          <div className="recovery-codes-grid">
            {issuedRecovery.map((code) => (
              <code key={code} className="recovery-code-item">
                {code}
              </code>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
            <button
              type="button"
              className="toolbar-btn"
              onClick={async () => {
                await navigator.clipboard.writeText(issuedRecovery.join('\n'));
              }}
            >
              📋 複製全部恢復碼
            </button>
            <button
              type="button"
              className="cloud-gate-btn"
              style={{ flex: 1 }}
              onClick={() => onAuthenticated(pendingSession)}
            >
              我已妥善保存，進入心智圖工作台 →
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="cloud-auth-overlay"
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        className="cloud-auth-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cloud-gate-title"
      >
        <div className="cloud-gate-toprow">
          <span className="cloud-gate-kicker">
            CLOUD SECURITY GATE · 雙重驗證安全閘門
          </span>
          <span className="version-badge">{APP_VERSION}</span>
        </div>
        <h1 id="cloud-gate-title" className="cloud-gate-title">
          MindMap Pro 雲端工作台
        </h1>
        <p className="cloud-gate-desc">
          依循「建立個人品牌網站」資安規範，受{' '}
          <strong>
            PBKDF2-SHA256 六十萬次雜湊 ＋ RFC 6238 TOTP 六位數動態驗證碼
          </strong>{' '}
          嚴謹保護。連續失敗 5 次將自動鎖定 15 分鐘，單次憑證 2 小時自動失效。
        </p>

        <div className="auth-provider-tabs">
          <button
            type="button"
            className={`auth-provider-tab ${provider === 'cloud-hub' && !showSetupWizard ? 'active' : ''}`}
            onClick={() => {
              setShowSetupWizard(false);
              setProvider('cloud-hub');
              setErrorMsg('');
            }}
          >
            ☁️ 個人品牌雲端中樞驗證
          </button>
          <button
            type="button"
            className={`auth-provider-tab ${provider === 'local-vault' || showSetupWizard ? 'active' : ''}`}
            onClick={() => {
              setProvider('local-vault');
              setErrorMsg('');
              if (!hasLocalVault()) {
                startLocalEnrollment();
              } else {
                setShowSetupWizard(false);
              }
            }}
          >
            🔐 本機獨立雙重驗證金庫
          </button>
        </div>

        {showSetupWizard && enrollment ? (
          <form
            className="cloud-gate-form"
            onSubmit={handleCompleteSetup}
            autoComplete="off"
          >
            <div className="totp-qr-box">
              <div
                className="totp-qr-svg"
                dangerouslySetInnerHTML={{ __html: enrollment.qrSvg }}
              />
              <div className="totp-qr-meta">
                <div>
                  <strong>步驟 1：離線掃描綁定 2FA</strong>
                </div>
                <div className="field-hint">
                  請以 Google Authenticator / Apple 密碼 App 掃描左側離線產生的 QR Code（密鑰絕不傳送外部伺服器）。
                </div>
                <code className="totp-secret-code">{enrollment.secret}</code>
              </div>
            </div>

            <label className="cloud-gate-field">
              <span>步驟 2：設定主管理密碼（至少 10 碼，含英文與數字/符號）</span>
              <input
                type="password"
                required
                value={setupPw}
                onChange={(e) => setSetupPw(e.target.value)}
                placeholder="設定高強度主管理密碼⋯"
              />
            </label>

            <label className="cloud-gate-field">
              <span>步驟 3：輸入驗證器顯示的 6 位數動態驗證碼</span>
              <input
                type="text"
                inputMode="numeric"
                required
                className="cloud-code-input"
                value={setupCode}
                onChange={(e) => setSetupCode(e.target.value)}
                placeholder="例如 123456"
              />
            </label>

            {errorMsg && (
              <div className="cloud-gate-error" role="alert">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="cloud-gate-btn"
            >
              {submitting ? '正在執行 60 萬次 PBKDF2 金鑰衍生⋯' : '啟用雙重驗證並產生緊急恢復碼'}
            </button>
          </form>
        ) : (
          <form
            className="cloud-gate-form"
            onSubmit={handleLoginSubmit}
            autoComplete="off"
          >
            <label className="cloud-gate-field">
              <span>
                第一因素：主管理密碼 (Master Passphrase)
                {provider === 'cloud-hub' && ' — 與個人品牌工作台相同'}
              </span>
              <input
                type="password"
                required
                autoFocus
                disabled={lockSec > 0 || submitting}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="輸入主管理密碼⋯"
              />
            </label>

            <label className="cloud-gate-field">
              <span>第二因素：6 位數動態驗證碼（或單次緊急恢復碼）</span>
              <input
                type="text"
                required
                disabled={lockSec > 0 || submitting}
                className="cloud-code-input"
                value={secondFactor}
                onChange={(e) => setSecondFactor(e.target.value)}
                placeholder="6 位數驗證碼 或 XXXX-XXXX-XXXX"
              />
            </label>

            {(errorMsg || lockSec > 0) && (
              <div className="cloud-gate-error" role="alert">
                {lockSec > 0
                  ? `防暴力破解保護鎖定中：請於 ${lockSec} 秒後再試。`
                  : errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={lockSec > 0 || submitting}
              className="cloud-gate-btn"
            >
              {submitting
                ? 'PBKDF2 60萬次雜湊與 2FA 驗證中⋯'
                : '驗證身分並解鎖心智圖工作台'}
            </button>
          </form>
        )}

        <div className="cloud-gate-footer">
          <span>
            提示：透過 <code>#share=...</code> 分享之連結仍可依分享權限直接觀看
          </span>
          {provider === 'local-vault' && hasLocalVault() && !showSetupWizard && (
            <button
              type="button"
              className="link-inline-btn"
              onClick={startLocalEnrollment}
            >
              重設本機雙重驗證金庫
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface SecuritySettingsModalProps {
  open: boolean;
  session: StudioSession | null;
  onClose: () => void;
  onLockNow: () => void;
  onSessionChange: (session: StudioSession) => void;
}

export const SecuritySettingsModal: React.FC<SecuritySettingsModalProps> = ({
  open,
  session,
  onClose,
  onLockNow,
  onSessionChange,
}) => {
  const [prefs, setPrefs] = useState(getSecurityPrefs);
  const [hubUrlDraft, setHubUrlDraft] = useState(prefs.cloudHubUrl);
  const [savedBanner, setSavedBanner] = useState('');
  const [enrollment, setEnrollment] = useState<{
    secret: string;
    otpauthUri: string;
    qrSvg: string;
  } | null>(null);
  const [newPw, setNewPw] = useState('');
  const [newTotp, setNewTotp] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [setupErr, setSetupErr] = useState('');

  useEffect(() => {
    if (!open) return;
    const cur = getSecurityPrefs();
    setPrefs(cur);
    setHubUrlDraft(cur.cloudHubUrl);
    setSavedBanner('');
    setEnrollment(null);
    setRecoveryCodes(null);
    setSetupErr('');
  }, [open]);

  if (!open) return null;

  const isCloud = isCloudEnvironment();
  const auditLogs = getSecurityAuditLog();

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div
        className="modal-card"
        style={{ width: 'min(620px, 94vw)', maxHeight: '86vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="shortcut-modal-title">
            🛡 安全規範與雙重驗證設定（個人品牌網站同級資安）
          </div>
          <button type="button" className="toolbar-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="share-perm-list">
            <div style={{ fontSize: 13, color: '#0f172a', lineHeight: 1.6 }}>
              <strong>目前執行環境：</strong>
              {isCloud ? '🌐 公開線上版（強制啟用雙重驗證閘門）' : '💻 本機離線 / 開發環境'}
              <br />
              <strong>認證狀態：</strong>
              {session
                ? `✓ 已通過驗證 (${session.provider === 'cloud-hub' ? '個人品牌雲端中樞' : '本機離線金庫'}，到期時間 ${new Date(session.expiresAtMs).toLocaleTimeString('zh-TW', { hour12: false })})`
                : '尚未登入或處於本機免鎖定模式'}
            </div>

            <label className="share-perm-row">
              <span>本機版開啟時亦強制要求通過雙重驗證登入</span>
              <input
                type="checkbox"
                checked={prefs.requireAuthOnLocal}
                onChange={(e) => {
                  const updated = saveSecurityPrefs({
                    requireAuthOnLocal: e.target.checked,
                  });
                  setPrefs(updated);
                }}
              />
            </label>

            <div className="modal-actions">
              <button
                type="button"
                className="toolbar-btn danger"
                onClick={() => {
                  onClose();
                  onLockNow();
                }}
              >
                🔒 立即鎖定工作區並登出
              </button>
            </div>
          </div>

          <div className="modal-section">
            <label className="field-label">
              Google Workspace 雲端雙重驗證中樞網址（與個人品牌網站共用）
              <input
                type="url"
                className="field-input"
                value={hubUrlDraft}
                onChange={(e) => setHubUrlDraft(e.target.value)}
                placeholder={DEFAULT_BRAND_CLOUD_HUB_URL}
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="toolbar-btn primary"
                onClick={() => {
                  const updated = saveSecurityPrefs({
                    cloudHubUrl: hubUrlDraft.trim() || DEFAULT_BRAND_CLOUD_HUB_URL,
                  });
                  setPrefs(updated);
                  setSavedBanner('✓ 已儲存雲端驗證中樞設定');
                }}
              >
                儲存設定
              </button>
              <button
                type="button"
                className="toolbar-btn"
                onClick={() => {
                  setHubUrlDraft(DEFAULT_BRAND_CLOUD_HUB_URL);
                  const updated = saveSecurityPrefs({
                    cloudHubUrl: DEFAULT_BRAND_CLOUD_HUB_URL,
                  });
                  setPrefs(updated);
                  setSavedBanner('✓ 已還原為個人品牌網站預設雲端中樞');
                }}
              >
                還原預設中樞
              </button>
              {savedBanner && (
                <span style={{ fontSize: 12, color: '#059669' }}>{savedBanner}</span>
              )}
            </div>
          </div>

          <div className="modal-section">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 13 }}>
                🔐 本機離線雙重驗證金庫（PBKDF2 60萬次 + 離線 QR Code）
              </strong>
              <button
                type="button"
                className="toolbar-btn"
                onClick={() => {
                  setEnrollment(prepareTotpEnrollment('Deediao'));
                  setRecoveryCodes(null);
                  setSetupErr('');
                }}
              >
                {hasLocalVault() ? '重新建立本機金庫' : '＋ 初始化本機 2FA 金庫'}
              </button>
            </div>

            {enrollment && !recoveryCodes && (
              <div className="share-perm-list" style={{ marginTop: 8 }}>
                <div className="totp-qr-box">
                  <div
                    className="totp-qr-svg"
                    dangerouslySetInnerHTML={{ __html: enrollment.qrSvg }}
                  />
                  <div className="totp-qr-meta">
                    <div className="field-hint">
                      使用驗證器 App 掃描左側離線 QR Code，再設定主密碼與 6 位數驗證碼：
                    </div>
                    <code className="totp-secret-code">{enrollment.secret}</code>
                  </div>
                </div>
                <input
                  type="password"
                  className="field-input"
                  placeholder="設定主管理密碼（至少 10 碼，含英數/符號）"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                />
                <input
                  type="text"
                  className="field-input"
                  placeholder="輸入驗證器 App 顯示的 6 位數字"
                  value={newTotp}
                  onChange={(e) => setNewTotp(e.target.value)}
                />
                {setupErr && <div className="cloud-gate-error">{setupErr}</div>}
                <button
                  type="button"
                  className="toolbar-btn primary"
                  onClick={async () => {
                    try {
                      setSetupErr('');
                      const res = await initializeLocalVault(
                        newPw,
                        enrollment.secret,
                        newTotp,
                      );
                      setRecoveryCodes(res.recoveryCodes);
                      onSessionChange(res.session);
                    } catch (err) {
                      setSetupErr(err instanceof Error ? err.message : '建立失敗');
                    }
                  }}
                >
                  完成綁定並產生 6 組緊急恢復碼
                </button>
              </div>
            )}

            {recoveryCodes && (
              <div className="share-perm-list" style={{ marginTop: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#059669' }}>
                  ✓ 本機雙重驗證金庫已啟用！請複製保存以下 6 組單次緊急恢復碼：
                </div>
                <div className="recovery-codes-grid">
                  {recoveryCodes.map((c) => (
                    <code key={c} className="recovery-code-item">
                      {c}
                    </code>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="modal-section">
            <strong style={{ fontSize: 13 }}>📋 安全稽核日誌（最近 10 筆）</strong>
            <div className="audit-log-box">
              {auditLogs.length === 0 ? (
                <div className="field-hint">尚無安全事件紀錄。</div>
              ) : (
                auditLogs.slice(0, 10).map((item, idx) => (
                  <div key={idx} className="audit-log-row">
                    <code>{item.timestamp.slice(0, 19).replace('T', ' ')}</code>
                    <strong>{item.event}</strong>
                    <span>{item.detail}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
