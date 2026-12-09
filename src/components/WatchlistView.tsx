import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { WatchAsset, AssetCategory } from '../types/trading';
import { SparklineSvg } from './SparklineSvg';

interface WatchlistViewProps {
  watchlist: WatchAsset[];
  onAddAsset: (symbol: string, name: string, category: AssetCategory, price: number) => void;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({ watchlist, onAddAsset }) => {
  const [symbol, setSymbol] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('actions');
  const [price, setPrice] = useState('150');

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

        <div className="pulse-grid">
          {watchlist.map((asset) => {
            const isPos = asset.change24hPct >= 0;
            return (
              <div key={asset.id} className="pulse-grid-card pulse-grid-card--active">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong className="tabular" style={{ fontSize: '0.95rem' }}>
                    {asset.symbol}
                  </strong>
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
                </div>

                <div className="pulse-muted" style={{ fontSize: '0.78rem' }}>
                  {asset.name}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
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
      </section>
    </>
  );
};
