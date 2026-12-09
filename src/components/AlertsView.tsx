import React, { useState } from 'react';
import { Bell, Plus } from 'lucide-react';
import { SmartAlertRule, WatchAsset } from '../types/trading';

interface AlertsViewProps {
  alerts: SmartAlertRule[];
  watchlist: WatchAsset[];
  onToggleAlert: (id: string) => void;
  onCreateAlert: (symbol: string, conditionLabel: string, rsiThreshold?: number) => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  alerts,
  watchlist,
  onToggleAlert,
  onCreateAlert
}) => {
  const [selectedSymbol, setSelectedSymbol] = useState(watchlist[0]?.symbol || 'BTC/USDT');
  const [conditionLabel, setConditionLabel] = useState('RSI (14) > 70 (surachat)');
  const [rsiInput, setRsiInput] = useState('70');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!conditionLabel.trim()) return;
    const parsedRsi = Number(rsiInput);
    onCreateAlert(
      selectedSymbol,
      conditionLabel.trim(),
      Number.isFinite(parsedRsi) ? parsedRsi : undefined
    );
    setConditionLabel('');
  };

  return (
    <>
      <section className="pulse-section">
        <h2 className="pulse-h2">Nouvelle règle d&apos;alerte</h2>
        <form onSubmit={handleAdd} className="pulse-card" style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: 10 }}>
            <select
              className="pulse-select"
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
            >
              {watchlist.map((a) => (
                <option key={a.id} value={a.symbol}>
                  {a.symbol} — {a.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              className="pulse-input tabular"
              placeholder="Seuil RSI"
              value={rsiInput}
              onChange={(e) => setRsiInput(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <input
              type="text"
              className="pulse-input"
              placeholder="Condition (ex. Cassure résistance + news haussière)"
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

      <section className="pulse-section">
        <div className="pulse-section-header">
          <h2 className="pulse-h2">Règles configurées</h2>
          <span className="pulse-muted tabular">{alerts.length} règles</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {alerts.map((al) => (
            <div key={al.id} className="pulse-opt">
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <Bell size={17} strokeWidth={2} style={{ marginTop: 2, color: al.active ? 'var(--ok)' : 'var(--muted)' }} />
                <div>
                  <div style={{ fontWeight: 600 }}>
                    <span className="tabular">{al.symbol}</span> · {al.conditionLabel}
                  </div>
                  <div className="pulse-muted tabular" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                    Déclenchée {al.triggeredCount} fois
                    {al.lastTriggeredAt ? ` · Dernier signal : ${al.lastTriggeredAt}` : ''}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onToggleAlert(al.id)}
                className={`pulse-btn pulse-btn--sm ${al.active ? 'pulse-btn--primary' : 'pulse-btn--alt'}`}
              >
                {al.active ? 'Active' : 'En pause'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </>
  );
};
