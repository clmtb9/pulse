import React, { useEffect, useState } from 'react';
import { Bell, Pencil, Trash2, X } from 'lucide-react';
import { AssetCategory, SmartAlertRule, WatchAsset } from '../types/trading';
import { AssetChartSvg } from './AssetChartSvg';

interface AssetDetailModalProps {
  asset: WatchAsset | null;
  alerts: SmartAlertRule[];
  ideasCount: number;
  onClose: () => void;
  onUpdateAsset: (
    id: string,
    updates: { name: string; category: AssetCategory; basePrice: number }
  ) => void;
  onDeleteAsset: (id: string) => void;
  onCreateAlertForSymbol: (symbol: string) => void;
}

const CATEGORY_LABELS: Record<AssetCategory, string> = {
  crypto: 'Crypto',
  actions: 'Actions',
  indices: 'Indices'
};

export const AssetDetailModal: React.FC<AssetDetailModalProps> = ({
  asset,
  alerts,
  ideasCount,
  onClose,
  onUpdateAsset,
  onDeleteAsset,
  onCreateAlertForSymbol
}) => {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState<AssetCategory>('actions');
  const [editPrice, setEditPrice] = useState('');

  useEffect(() => {
    if (!asset) return;
    setEditing(false);
    setConfirmDelete(false);
    setEditName(asset.name);
    setEditCategory(asset.category);
    setEditPrice(String(asset.basePrice));
  }, [asset]);

  useEffect(() => {
    if (!asset) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [asset, onClose]);

  if (!asset) return null;

  const isPos = asset.change24hPct >= 0;
  const assetAlerts = alerts.filter(
    (al) => al.symbol.toUpperCase() === asset.symbol.toUpperCase()
  );
  const activeAlerts = assetAlerts.filter((al) => al.active);
  const refAlert = activeAlerts.find(
    (al) => typeof al.targetPrice === 'number' && Number.isFinite(al.targetPrice)
  );

  const minSpark = Math.min(...asset.sparkline);
  const maxSpark = Math.max(...asset.sparkline);

  const rsiStatus =
    asset.rsi14 > 70
      ? { label: 'Surachat', color: 'var(--bad)' }
      : asset.rsi14 < 30
      ? { label: 'Survente', color: 'var(--ok)' }
      : { label: 'Neutre', color: 'var(--muted)' };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const numPrice = Number(editPrice);
    if (!Number.isFinite(numPrice) || numPrice <= 0) return;
    onUpdateAsset(asset.id, {
      name: editName.trim() || asset.symbol,
      category: editCategory,
      basePrice: numPrice
    });
    setEditing(false);
  };

  return (
    <div
      className="pulse-modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Détail ${asset.symbol}`}
    >
      <div
        className="pulse-modal-sheet pulse-modal-sheet--wide"
        onClick={(e) => e.stopPropagation()}
        style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h2 className="tabular" style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                {asset.symbol}
              </h2>
              <span className="pulse-badge">{CATEGORY_LABELS[asset.category]}</span>
            </div>
            <div className="pulse-muted">{asset.name}</div>
          </div>

          <button type="button" className="pulse-link-btn" onClick={onClose} aria-label="Fermer">
            <X size={19} strokeWidth={2} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span className="tabular" style={{ fontSize: '1.45rem', fontWeight: 700 }}>
              {asset.basePrice.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
            </span>
            <span
              className="tabular"
              style={{
                fontSize: '0.9rem',
                fontWeight: 600,
                color: isPos ? 'var(--ok)' : 'var(--bad)'
              }}
            >
              {isPos ? '+' : ''}
              {asset.change24hPct.toFixed(2)}%
            </span>
          </div>
          <span className="pulse-muted tabular" style={{ fontSize: '0.78rem' }}>
            {asset.lastUpdated}
          </span>
        </div>

        <AssetChartSvg
          values={asset.sparkline}
          positive={isPos}
          referencePrice={refAlert?.targetPrice}
        />

        <div className="pulse-metric-grid">
          <div className="pulse-metric-cell">
            <span className="pulse-muted" style={{ fontSize: '0.75rem' }}>
              RSI (14)
            </span>
            <strong className="tabular" style={{ fontSize: '0.98rem' }}>
              {asset.rsi14.toFixed(1)}
            </strong>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: rsiStatus.color }}>
              {rsiStatus.label}
            </span>
          </div>

          <div className="pulse-metric-cell">
            <span className="pulse-muted" style={{ fontSize: '0.75rem' }}>
              Écart SMA20
            </span>
            <strong
              className="tabular"
              style={{
                fontSize: '0.98rem',
                color: asset.sma20DistPct >= 0 ? 'var(--ok)' : 'var(--bad)'
              }}
            >
              {asset.sma20DistPct >= 0 ? '+' : ''}
              {asset.sma20DistPct.toFixed(1)}%
            </strong>
            <span className="pulse-muted" style={{ fontSize: '0.74rem' }}>
              Tendance CT
            </span>
          </div>

          <div className="pulse-metric-cell">
            <span className="pulse-muted" style={{ fontSize: '0.75rem' }}>
              Amplitude
            </span>
            <strong className="tabular" style={{ fontSize: '0.86rem' }}>
              {minSpark.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
            </strong>
            <span className="pulse-muted tabular" style={{ fontSize: '0.74rem' }}>
              max {maxSpark.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="pulse-opt">
          <div className="tabular" style={{ fontSize: '0.84rem' }}>
            <strong>{activeAlerts.length}</strong>{' '}
            <span className="pulse-muted">
              alerte{activeAlerts.length > 1 ? 's' : ''} active{activeAlerts.length > 1 ? 's' : ''}
            </span>
            {' · '}
            <strong>{ideasCount}</strong>{' '}
            <span className="pulse-muted">piste{ideasCount > 1 ? 's' : ''}</span>
          </div>
          <button
            type="button"
            className="pulse-btn pulse-btn--alt pulse-btn--sm"
            onClick={() => {
              onCreateAlertForSymbol(asset.symbol);
              onClose();
            }}
          >
            <Bell size={14} strokeWidth={2} />
            <span>Nouvelle alerte</span>
          </button>
        </div>

        {editing && (
          <form
            onSubmit={handleSaveEdit}
            className="pulse-card"
            style={{ display: 'grid', gap: 10, background: 'var(--bg)' }}
          >
            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>Modifier l&apos;actif</div>
            <input
              type="text"
              className="pulse-input"
              placeholder="Nom de l'actif"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <select
                className="pulse-select"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as AssetCategory)}
              >
                <option value="actions">Actions</option>
                <option value="crypto">Crypto</option>
                <option value="indices">Indices</option>
              </select>
              <input
                type="number"
                step="any"
                className="pulse-input tabular"
                placeholder="Cours"
                value={editPrice}
                onChange={(e) => setEditPrice(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="pulse-btn pulse-btn--alt pulse-btn--sm"
                onClick={() => setEditing(false)}
              >
                Annuler
              </button>
              <button type="submit" className="pulse-btn pulse-btn--primary pulse-btn--sm">
                Enregistrer
              </button>
            </div>
          </form>
        )}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            borderTop: '1px solid var(--line)',
            paddingTop: 12
          }}
        >
          {confirmDelete ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="pulse-btn pulse-btn--danger pulse-btn--sm"
                onClick={() => {
                  onDeleteAsset(asset.id);
                  onClose();
                }}
              >
                Confirmer la suppression
              </button>
              <button
                type="button"
                className="pulse-btn pulse-btn--alt pulse-btn--sm"
                onClick={() => setConfirmDelete(false)}
              >
                Annuler
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="pulse-btn pulse-btn--danger pulse-btn--sm"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={14} strokeWidth={2} />
              <span>Retirer de la watchlist</span>
            </button>
          )}

          <button
            type="button"
            className="pulse-btn pulse-btn--alt pulse-btn--sm"
            onClick={() => setEditing((prev) => !prev)}
          >
            <Pencil size={14} strokeWidth={2} />
            <span>{editing ? 'Masquer édition' : 'Modifier'}</span>
          </button>
        </div>

        <div className="pulse-muted" style={{ fontSize: '0.75rem' }}>
          Données et indicateurs fournis à titre d&apos;aide à l&apos;analyse technique.
        </div>
      </div>
    </div>
  );
};
