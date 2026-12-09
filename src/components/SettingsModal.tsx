import React from 'react';
import { X } from 'lucide-react';
import { UserPreferences, HorizonProfile, RiskTolerance } from '../types/trading';
import { BrowserNotificationState } from '../services/alertService';
import { backendEnabled } from '../services/backendService';
import { WebPushState } from '../services/pushService';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  prefs: UserPreferences;
  onUpdatePrefs: (next: UserPreferences) => void;
  onResetDemoData: () => void;
  notificationPermission: BrowserNotificationState;
  onRequestNotificationPermission: () => void;
  webPushState: WebPushState;
  webPushBusy: boolean;
  onToggleWebPush: () => void;
  onTestWebPush: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  prefs,
  onUpdatePrefs,
  onResetDemoData,
  notificationPermission,
  onRequestNotificationPermission,
  webPushState,
  webPushBusy,
  onToggleWebPush,
  onTestWebPush
}) => {
  if (!open) return null;

  const permLabel =
    notificationPermission === 'granted'
      ? { text: 'Navigateur : autorisées', color: 'var(--ok)' }
      : notificationPermission === 'denied'
      ? { text: 'Navigateur : bloquées', color: 'var(--bad)' }
      : notificationPermission === 'default'
      ? { text: 'Navigateur : en attente', color: 'var(--muted)' }
      : { text: 'Navigateur : non supporté', color: 'var(--muted)' };

  const pushLabel =
    webPushState === 'subscribed'
      ? { text: 'Abonné sur cet appareil', color: 'var(--ok)' }
      : webPushState === 'unsubscribed'
      ? { text: 'Non abonné', color: 'var(--muted)' }
      : webPushState === 'no-backend'
      ? { text: 'Backend non configuré (VITE_API_URL)', color: 'var(--muted)' }
      : { text: 'Non supporté sur ce navigateur', color: 'var(--muted)' };

  return (
    <div className="pulse-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Réglages">
      <div className="pulse-modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 18
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Réglages de Pulse</h2>
          <button type="button" className="pulse-link-btn" onClick={onClose} aria-label="Fermer">
            <X size={19} strokeWidth={2} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label className="pulse-h2" style={{ display: 'block', marginBottom: 6 }}>
              Thème visuel
            </label>
            <select
              className="pulse-select"
              value={prefs.themeMode}
              onChange={(e) =>
                onUpdatePrefs({
                  ...prefs,
                  themeMode: e.target.value as UserPreferences['themeMode']
                })
              }
            >
              <option value="dark">Sombre (défaut)</option>
              <option value="light">Clair</option>
              <option value="system">Système automatique</option>
            </select>
          </div>

          <div>
            <label className="pulse-h2" style={{ display: 'block', marginBottom: 6 }}>
              Horizon d&apos;analyse
            </label>
            <select
              className="pulse-select"
              value={prefs.horizon}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, horizon: e.target.value as HorizonProfile })
              }
            >
              <option value="day">Intraday / court terme</option>
              <option value="swing">Swing trading (quelques jours)</option>
              <option value="long">Investissement moyen / long terme</option>
            </select>
          </div>

          <div>
            <label className="pulse-h2" style={{ display: 'block', marginBottom: 6 }}>
              Profil de risque
            </label>
            <select
              className="pulse-select"
              value={prefs.riskTolerance}
              onChange={(e) =>
                onUpdatePrefs({ ...prefs, riskTolerance: e.target.value as RiskTolerance })
              }
            >
              <option value="prudent">Prudent</option>
              <option value="equilibre">Équilibré</option>
              <option value="dynamique">Dynamique</option>
            </select>
          </div>

          <div>
            <label className="pulse-h2" style={{ display: 'block', marginBottom: 6 }}>
              Clé API Gemini (optionnelle, locale)
            </label>
            <input
              type="password"
              className="pulse-input"
              placeholder="AIza..."
              value={prefs.geminiApiKey || ''}
              onChange={(e) => onUpdatePrefs({ ...prefs, geminiApiKey: e.target.value })}
            />
            <div className="pulse-muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
              Stockée uniquement dans votre navigateur (localStorage). Sans clé, l&apos;app utilise le moteur analytique local.
            </div>
          </div>

          <div className="pulse-opt">
            <div>
              <div>Notifications d&apos;alertes</div>
              <div style={{ fontSize: '0.76rem', color: permLabel.color, marginTop: 2 }}>
                {permLabel.text}
              </div>
            </div>
            <button
              type="button"
              className={`pulse-btn pulse-btn--sm ${prefs.alertsEnabled ? 'pulse-btn--primary' : 'pulse-btn--alt'}`}
              onClick={() => {
                const nextEnabled = !prefs.alertsEnabled;
                onUpdatePrefs({ ...prefs, alertsEnabled: nextEnabled });
                if (nextEnabled && notificationPermission === 'default') {
                  onRequestNotificationPermission();
                }
              }}
            >
              {prefs.alertsEnabled ? 'Activées' : 'Désactivées'}
            </button>
          </div>

          <div className="pulse-opt">
            <div>
              <div>Web Push (arrière-plan)</div>
              <div style={{ fontSize: '0.76rem', color: pushLabel.color, marginTop: 2 }}>
                {pushLabel.text}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {webPushState === 'subscribed' && (
                <button
                  type="button"
                  className="pulse-btn pulse-btn--alt pulse-btn--sm"
                  disabled={webPushBusy}
                  onClick={onTestWebPush}
                >
                  Tester
                </button>
              )}
              {(webPushState === 'subscribed' || webPushState === 'unsubscribed') && (
                <button
                  type="button"
                  className={`pulse-btn pulse-btn--sm ${
                    webPushState === 'subscribed' ? 'pulse-btn--primary' : 'pulse-btn--alt'
                  }`}
                  disabled={webPushBusy}
                  onClick={onToggleWebPush}
                >
                  {webPushBusy
                    ? 'Patientez…'
                    : webPushState === 'subscribed'
                    ? 'Désabonner'
                    : 'Abonner'}
                </button>
              )}
            </div>
          </div>

          {backendEnabled && (
            <div>
              <label className="pulse-h2" style={{ display: 'block', marginBottom: 6 }}>
                Clé d&apos;accès backend (X-API-Key, optionnelle)
              </label>
              <input
                type="password"
                className="pulse-input"
                placeholder="Secret partagé API_SECRET_KEY"
                value={prefs.apiSecretKey || ''}
                onChange={(e) => onUpdatePrefs({ ...prefs, apiSecretKey: e.target.value })}
              />
              <div className="pulse-muted" style={{ fontSize: '0.78rem', marginTop: 4 }}>
                Requise uniquement si API_SECRET_KEY est défini sur le serveur.
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 6 }}>
            <button
              type="button"
              className="pulse-btn pulse-btn--danger pulse-btn--sm"
              onClick={onResetDemoData}
            >
              Réinitialiser données
            </button>
            <button type="button" className="pulse-btn pulse-btn--primary" onClick={onClose}>
              Enregistrer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
