import React from 'react';
import { Activity, Settings } from 'lucide-react';

interface HeaderProps {
  liveConnected: boolean;
  onOpenSettings: () => void;
}

export const Header: React.FC<HeaderProps> = ({ liveConnected, onOpenSettings }) => {
  return (
    <header className="pulse-header">
      <div className="pulse-header-inner">
        <div className="pulse-brand">
          <div className="pulse-logo-box" aria-hidden="true">
            <Activity size={17} strokeWidth={2.2} />
          </div>
          <h1 className="pulse-title">Pulse</h1>
        </div>

        <div className="pulse-header-actions">
          <div className="pulse-status-pill" title={liveConnected ? 'Flux marché actif' : 'Mode simulation locale'}>
            <span
              className={`pulse-status-dot ${liveConnected ? 'pulse-status-dot--ok' : 'pulse-status-dot--bad'}`}
            />
            <span>{liveConnected ? 'Flux actif' : 'Veille locale'}</span>
          </div>

          <button
            type="button"
            className="pulse-link-btn"
            onClick={onOpenSettings}
            aria-label="Réglages"
            title="Réglages"
          >
            <Settings size={19} strokeWidth={2} />
          </button>
        </div>
      </div>
    </header>
  );
};
