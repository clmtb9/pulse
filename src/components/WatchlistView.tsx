import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  AssetCategory,
  InvestmentIdea,
  SmartAlertRule,
  WatchAsset
} from '../types/trading';
import { SparklineSvg } from './SparklineSvg';
import { AssetDetailModal } from './AssetDetailModal';

interface WatchlistViewProps {
  watchlist: WatchAsset[];
  alerts: SmartAlertRule[];
  ideas: InvestmentIdea[];
  onAddAsset: (symbol: string, name: string, category: AssetCategory, price: number) => void;
  onUpdateAsset: (
    id: string,
    updates: { name: string; category: AssetCategory; basePrice: number }
  ) => void;
  onDeleteAsset: (id: string) => void;
  onCreateAlertForSymbol: (symbol: string) => void;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  watchlist,
  alerts,
  ideas,
  onAddAsset,
  onUpdateAsset,
  onDeleteAsset,
  onCreateAlertForSymbol
}) => {
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('actions');
  const [price, setPrice] = useState('150');
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const selectedAsset = watchlist.find((a) => a.id === selectedAssetId) ?? null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSymbol = symbol.trim().toUpperCase();
    const numPrice = Number(price);
    if (!cleanSymbol || !Number.isFinite(numPrice) || numPrice <= 0) return;
    onAddAsset(cleanSymbol, name.trim() || cleanSymbol, category, numPrice);
    setSymbol('');
    setName('');
  };

  return (
    <>
      <section className="pulse-section">
        <h2 className="pulse-h2">Ajouter un actif à la watchlist</h2>
        <form onSubmit={handleSubmit} className="pulse-card" style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <input
              type="text"
              className="pulse-input"
              placeholder="Symbole (ex. AAPL, SOL/USDT)"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
            />
            <input
              type="text"
              className="pulse-input"
              placeholder="Nom (optionnel)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 10 }}>
            <select
              className="pulse-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as AssetCategory)}
            >
              <option value="actions">Actions</option>
              <option value="crypto">Crypto</option>
              <option value="indices">Indices</option>
            </select>

            <input
              type="number"
              step="any"
              className="pulse-input tabular"
              placeholder="Prix"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
            />

            <button type="submit" className="pulse-btn pulse-btn--primary">
              <Plus size={16} strokeWidth={2.2} />
              <span>Suivre</span>
            </button>
          </div>
        </form>
      </section>

      <section className="pulse-section">
        <div className="pulse-section-header">
          <h2 className="pulse-h2">Actifs surveillés</h2>
          <span className="pulse-muted tabular">{watchlist.length} actifs</span>
        </div>

        {watchlist.length === 0 ? (
          <div className="pulse-empty">
            Aucun actif dans votre watchlist. Ajoutez un symbole ci-dessus pour démarrer le suivi.
          </div>
        ) : (
          <div className="pulse-grid">
            {watchlist.map((asset) => {
              const isPos = asset.change24hPct >= 0;
              const isSelected = selectedAssetId === asset.id;

              return (
                <div
                  key={asset.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedAssetId(asset.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedAssetId(asset.id);
                    }
                  }}
                  className={`pulse-grid-card ${isSelected ? 'pulse-grid-card--active' : ''}`}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <strong className="tabular" style={{ fontSize: '0.95rem' }}>
                      {asset.symbol}
                    </strong>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        className="tabular"
                        style={{
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: isPos ? 'var(--ok)' : 'var(--bad)'
                        }}
                      >
                        {isPos ? '+' : ''}
                        {asset.change24hPct.toFixed(2)}%
                      </span>
                      <button
                        type="button"
                        className="pulse-icon-btn pulse-icon-btn--danger"
                        style={{ width: 26, height: 26, borderRadius: 8 }}
                        aria-label={`Supprimer ${asset.symbol}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAsset(asset.id);
                        }}
                      >
                        <Trash2 size={13} strokeWidth={2} />
                      </button>
                    </div>
                  </div>

                  <div className="pulse-muted" style={{ fontSize: '0.78rem' }}>
                    {asset.name}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8
                    }}
                  >
                    <span className="tabular" style={{ fontWeight: 700, fontSize: '1.02rem' }}>
                      {asset.basePrice.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
                    </span>
                    <SparklineSvg values={asset.sparkline} positive={isPos} />
                  </div>

                  <div className="pulse-muted tabular" style={{ fontSize: '0.75rem' }}>
                    RSI(14) {asset.rsi14.toFixed(1)} · {asset.lastUpdated}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <AssetDetailModal
        asset={selectedAsset}
        alerts={alerts}
        ideasCount={
          selectedAsset
            ? ideas.filter(
                (idea) => idea.symbol.toUpperCase() === selectedAsset.symbol.toUpperCase()
              ).length
            : 0
        }
        onClose={() => setSelectedAssetId(null)}
        onUpdateAsset={onUpdateAsset}
        onDeleteAsset={onDeleteAsset}
        onCreateAlertForSymbol={onCreateAlertForSymbol}
      />
    </>
  );
};
