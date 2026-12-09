import React from 'react';
import { RefreshCw, Sparkles, ArrowUpRight } from 'lucide-react';
import { MarketNewsItem, WatchAsset, HorizonProfile, RiskTolerance } from '../types/trading';

interface BriefingViewProps {
  news: MarketNewsItem[];
  watchlist: WatchAsset[];
  horizon: HorizonProfile;
  riskTolerance: RiskTolerance;
  isRefreshing: boolean;
  onRefresh: () => void;
  onGenerateIdeaFromNews: (newsItem: MarketNewsItem) => void;
}

export const BriefingView: React.FC<BriefingViewProps> = ({
  news,
  watchlist,
  horizon,
  riskTolerance,
  isRefreshing,
  onRefresh,
  onGenerateIdeaFromNews
}) => {
  const bullishCount = news.filter((n) => n.sentiment === 'haussier').length;
  const bearishCount = news.filter((n) => n.sentiment === 'baissier').length;

  return (
    <>
      <section className="pulse-section">
        <div className="pulse-section-header">
          <h2 className="pulse-h2">Synthèse du flux</h2>
          <button
            type="button"
            className="pulse-btn pulse-btn--alt pulse-btn--sm"
            onClick={onRefresh}
            disabled={isRefreshing}
          >
            <RefreshCw size={14} strokeWidth={2} />
            <span>{isRefreshing ? 'Mise à jour…' : 'Actualiser'}</span>
          </button>
        </div>

        <div className="pulse-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>
                Lecture croisée actualités & technique
              </div>
              <div className="pulse-muted" style={{ marginTop: 4 }}>
                Profil actif : horizon <strong>{horizon}</strong> · risque <strong>{riskTolerance}</strong> ·{' '}
                <span className="tabular">{watchlist.length} actifs suivis</span>
              </div>
            </div>
            <div className="tabular" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
              <span style={{ color: 'var(--ok)' }}>{bullishCount} haussiers</span>
              {' · '}
              <span style={{ color: 'var(--bad)' }}>{bearishCount} baissiers</span>
            </div>
          </div>
        </div>
      </section>

      <section className="pulse-section">
        <div className="pulse-section-header">
          <h2 className="pulse-h2">Actualités qualifiées</h2>
          <span className="pulse-muted tabular">{news.length} dépêches</span>
        </div>

        {news.length === 0 ? (
          <div className="pulse-empty">Aucune actualité disponible pour le moment.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {news.map((item) => {
              const stanceColor =
                item.sentiment === 'haussier'
                  ? 'var(--ok)'
                  : item.sentiment === 'baissier'
                  ? 'var(--bad)'
                  : 'var(--muted)';

              return (
                <article key={item.id} className="pulse-row pulse-row--interactive">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 6
                    }}
                  >
                    <span className="pulse-muted tabular">
                      {item.source} · {item.publishedAt}
                    </span>
                    <span
                      className="tabular"
                      style={{ fontSize: '0.78rem', fontWeight: 600, color: stanceColor }}
                    >
                      {item.sentiment.toUpperCase()} · Impact {item.impactScore}/100
                    </span>
                  </div>

                  <div style={{ fontWeight: 600, fontSize: '0.98rem', marginBottom: 6 }}>
                    {item.title}
                  </div>
                  <p className="pulse-muted" style={{ margin: '0 0 12px 0' }}>
                    {item.summary}
                  </p>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 8
                    }}
                  >
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {item.relatedSymbols.map((sym) => (
                        <span
                          key={sym}
                          className="tabular"
                          style={{
                            fontSize: '0.76rem',
                            padding: '3px 8px',
                            borderRadius: 8,
                            border: '1px solid var(--line)',
                            color: 'var(--text)'
                          }}
                        >
                          {sym}
                        </span>
                      ))}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="pulse-link-btn"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }}
                      >
                        <span>Source</span>
                        <ArrowUpRight size={14} strokeWidth={2} />
                      </a>
                      <button
                        type="button"
                        className="pulse-btn pulse-btn--primary pulse-btn--sm"
                        onClick={() => onGenerateIdeaFromNews(item)}
                      >
                        <Sparkles size={14} strokeWidth={2} />
                        <span>Piste d&apos;analyse</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
};
