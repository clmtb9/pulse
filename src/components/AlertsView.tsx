import React, { useEffect, useState } from 'react';
import { Activity, Bell, BellRing, Pencil, Plus, Trash2 } from 'lucide-react';
import { AlertConditionKind, SmartAlertRule, WatchAsset } from '../types/trading';
import {
  AlertRuleInput,
  BrowserNotificationState,
  buildAlertRuleInput,
  inferConditionKind
} from '../services/alertService';
import { WebPushState } from '../services/pushService';

interface AlertsViewProps {
  alerts: SmartAlertRule[];
  watchlist: WatchAsset[];
  alertsEnabled: boolean;
  preselectedSymbol?: string | null;
  onClearPreselectedSymbol?: () => void;
  notificationPermission: BrowserNotificationState;
  onRequestNotificationPermission: () => void;
  webPushState: WebPushState;
  webPushBusy: boolean;
  onToggleWebPush: () => void;
  onToggleAlert: (id: string) => void;
  onCreateAlert: (rule: AlertRuleInput) => void;
  onUpdateAlert: (id: string, updates: AlertRuleInput) => void;
  onDeleteAlert: (id: string) => void;
  onEvaluateNow: () => void;
}

const CONDITION_OPTIONS: { value: AlertConditionKind; label: string }[] = [
  { value: 'rsi_gt', label: 'RSI (14) >' },
  { value: 'rsi_lt', label: 'RSI (14) <' },
  { value: 'price_gte', label: 'Prix ≥' },
  { value: 'price_lte', label: 'Prix ≤' }
];

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  watchlist,
  alertsEnabled,
  preselectedSymbol,
  onClearPreselectedSymbol,
  notificationPermission,
  onRequestNotificationPermission,
  webPushState,
  webPushBusy,
  onToggleWebPush,
  onToggleAlert,
  onCreateAlert,
  onUpdateAlert,
  onDeleteAlert,
  onEvaluateNow
}) => {
  const defaultSymbol = watchlist[0]?.symbol || 'BTC/USDT';

  const [selectedSymbol, setSelectedSymbol] = useState(defaultSymbol);
  const [conditionKind, setConditionKind] = useState<AlertConditionKind>('rsi_gt');
  const [thresholdInput, setThresholdInput] = useState('70');
  const [conditionLabel, setConditionLabel] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editSymbol, setEditSymbol] = useState(defaultSymbol);
  const [editKind, setEditKind] = useState<AlertConditionKind>('rsi_gt');
  const [editThreshold, setEditThreshold] = useState('70');
  const [editLabel, setEditLabel] = useState('');

  useEffect(() => {
    if (preselectedSymbol) {
      setSelectedSymbol(preselectedSymbol);
      onClearPreselectedSymbol?.();
    }
  }, [preselectedSymbol, onClearPreselectedSymbol]);

  useEffect(() => {
    if (watchlist.length === 0) return;
    if (!watchlist.some((a) => a.symbol === selectedSymbol)) {
      setSelectedSymbol(watchlist[0].symbol);
    }
  }, [watchlist, selectedSymbol]);

  const handleKindChange = (nextKind: AlertConditionKind) => {
    setConditionKind(nextKind);
    if (nextKind === 'rsi_gt') {
      setThresholdInput('70');
      return;
    }
    if (nextKind === 'rsi_lt') {
      setThresholdInput('30');
      return;
    }
    const asset = watchlist.find((a) => a.symbol === selectedSymbol);
    if (asset) {
      setThresholdInput(String(asset.basePrice));
    }
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numThreshold = Number(thresholdInput);
    if (!Number.isFinite(numThreshold)) return;

    onCreateAlert(
      buildAlertRuleInput(selectedSymbol, conditionKind, numThreshold, conditionLabel)
    );
    setConditionLabel('');
  };

  const startEditing = (rule: SmartAlertRule) => {
    const inferred = inferConditionKind(rule);
    setEditingId(rule.id);
    setEditSymbol(rule.symbol);
    setEditKind(inferred.kind);
    setEditThreshold(inferred.threshold);
    setEditLabel(rule.conditionLabel);
  };

  const handleSaveEdit = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const numThreshold = Number(editThreshold);
    if (!Number.isFinite(numThreshold)) return;

    onUpdateAlert(id, buildAlertRuleInput(editSymbol, editKind, numThreshold, editLabel));
    setEditingId(null);
  };

  const symbolChoices = (currentSymbol: string) => {
    const exists = watchlist.some((a) => a.symbol === currentSymbol);
    return exists
      ? watchlist
      : [
          { id: 'current', symbol: currentSymbol, name: currentSymbol } as WatchAsset,
          ...watchlist
        ];
  };

  return (
    <>
      <section className="pulse-section">
        <h2 className="pulse-h2">Nouvelle règle d&apos;alerte</h2>
        <form onSubmit={handleAdd} className="pulse-card" style={{ display: 'grid', gap: 10 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr) 96px',
              gap: 10
            }}
          >
            <select
              className="pulse-select"
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
            >
              {symbolChoices(selectedSymbol).map((a) => (
                <option key={a.id} value={a.symbol}>
                  {a.symbol} — {a.name}
                </option>
              ))}
            </select>

            <select
              className="pulse-select"
              value={conditionKind}
              onChange={(e) => handleKindChange(e.target.value as AlertConditionKind)}
            >
              {CONDITION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              type="number"
              step="any"
              className="pulse-input tabular"
              placeholder="Seuil"
              value={thresholdInput}
              onChange={(e) => setThresholdInput(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <input
              type="text"
              className="pulse-input"
              placeholder="Description optionnelle (auto-générée si vide)"
              value={conditionLabel}
              onChange={(e) => setConditionLabel(e.target.value)}
            />
            <button type="submit" className="pulse-btn pulse-btn--primary">
              <Plus size={16} strokeWidth={2.2} />
              <span>Créer</span>
            </button>
          </div>
        </form>
      </section>

      {alertsEnabled &&
        notificationPermission !== 'granted' &&
        notificationPermission !== 'unsupported' && (
          <div className="pulse-banner">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <BellRing size={17} strokeWidth={2} style={{ color: 'var(--muted)', flexShrink: 0 }} />
              <span className="pulse-muted">
                {notificationPermission === 'default'
                  ? 'Activez les notifications système pour recevoir les alertes même en arrière-plan.'
                  : 'Notifications système bloquées dans votre navigateur (les alertes visuelles restent actives).'}
              </span>
            </div>
            {notificationPermission === 'default' && (
              <button
                type="button"
                className="pulse-btn pulse-btn--alt pulse-btn--sm"
                onClick={onRequestNotificationPermission}
              >
                Autoriser
              </button>
            )}
          </div>
        )}

      {alertsEnabled && webPushState === 'unsubscribed' && (
        <div className="pulse-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BellRing size={17} strokeWidth={2} style={{ color: 'var(--muted)', flexShrink: 0 }} />
            <span className="pulse-muted">
              Abonnez cet appareil au Web Push pour recevoir les alertes serveur même application fermée.
            </span>
          </div>
          <button
            type="button"
            className="pulse-btn pulse-btn--alt pulse-btn--sm"
            disabled={webPushBusy}
            onClick={onToggleWebPush}
          >
            {webPushBusy ? 'Patientez…' : 'Activer Push'}
          </button>
        </div>
      )}

      <section className="pulse-section">
        <div className="pulse-section-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <h2 className="pulse-h2">Règles configurées</h2>
            {webPushState === 'subscribed' && (
              <span className="pulse-badge" style={{ color: 'var(--ok)' }}>
                Push actif
              </span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="pulse-muted tabular">{alerts.length} règles</span>
            <button
              type="button"
              className="pulse-btn pulse-btn--alt pulse-btn--sm"
              onClick={onEvaluateNow}
              disabled={alerts.length === 0}
            >
              <Activity size={14} strokeWidth={2} />
              <span>Évaluer</span>
            </button>
          </div>
        </div>

        {alerts.length === 0 ? (
          <div className="pulse-empty">
            Aucune règle d&apos;alerte configurée. Créez une règle ci-dessus pour surveiller un seuil RSI ou de prix.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {alerts.map((al) => {
              if (editingId === al.id) {
                return (
                  <form
                    key={al.id}
                    onSubmit={(e) => handleSaveEdit(e, al.id)}
                    className="pulse-card"
                    style={{ display: 'grid', gap: 10 }}
                  >
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr) 96px',
                        gap: 10
                      }}
                    >
                      <select
                        className="pulse-select"
                        value={editSymbol}
                        onChange={(e) => setEditSymbol(e.target.value)}
                      >
                        {symbolChoices(editSymbol).map((a) => (
                          <option key={a.id} value={a.symbol}>
                            {a.symbol}
                          </option>
                        ))}
                      </select>

                      <select
                        className="pulse-select"
                        value={editKind}
                        onChange={(e) => setEditKind(e.target.value as AlertConditionKind)}
                      >
                        {CONDITION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        step="any"
                        className="pulse-input tabular"
                        value={editThreshold}
                        onChange={(e) => setEditThreshold(e.target.value)}
                      />
                    </div>

                    <input
                      type="text"
                      className="pulse-input"
                      placeholder="Libellé de la règle"
                      value={editLabel}
                      onChange={(e) => setEditLabel(e.target.value)}
                    />

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button
                        type="button"
                        className="pulse-btn pulse-btn--alt pulse-btn--sm"
                        onClick={() => setEditingId(null)}
                      >
                        Annuler
                      </button>
                      <button type="submit" className="pulse-btn pulse-btn--primary pulse-btn--sm">
                        Enregistrer
                      </button>
                    </div>
                  </form>
                );
              }

              return (
                <div key={al.id} className="pulse-opt">
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
                    <Bell
                      size={17}
                      strokeWidth={2}
                      style={{
                        marginTop: 2,
                        color: al.active ? 'var(--ok)' : 'var(--muted)',
                        flexShrink: 0
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>
                        <span className="tabular">{al.symbol}</span> · {al.conditionLabel}
                      </div>
                      <div
                        className="pulse-muted tabular"
                        style={{ fontSize: '0.78rem', marginTop: 2 }}
                      >
                        Déclenchée {al.triggeredCount} fois
                        {al.lastTriggeredAt ? ` · Dernier signal : ${al.lastTriggeredAt}` : ''}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => onToggleAlert(al.id)}
                      className={`pulse-btn pulse-btn--sm ${
                        al.active ? 'pulse-btn--primary' : 'pulse-btn--alt'
                      }`}
                    >
                      {al.active ? 'Active' : 'En pause'}
                    </button>
                    <button
                      type="button"
                      className="pulse-icon-btn"
                      aria-label={`Modifier alerte ${al.symbol}`}
                      onClick={() => startEditing(al)}
                    >
                      <Pencil size={15} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      className="pulse-icon-btn pulse-icon-btn--danger"
                      aria-label={`Supprimer alerte ${al.symbol}`}
                      onClick={() => onDeleteAlert(al.id)}
                    >
                      <Trash2 size={15} strokeWidth={2} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
};
