import React, { useState } from 'react';
import { InvestmentIdea, SentimentLabel } from '../types/trading';

interface IdeasViewProps {
  ideas: InvestmentIdea[];
}

export const IdeasView: React.FC<IdeasViewProps> = ({ ideas }) => {
  const [filterStance, setFilterStance] = useState<'tous' | SentimentLabel>('tous');

  const filtered =
    filterStance === 'tous' ? ideas : ideas.filter((i) => i.stance === filterStance);

  return (
    <section className="pulse-section">
      <div className="pulse-section-header">
        <h2 className="pulse-h2">Pistes d&apos;investissement (scénarios)</h2>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['tous', 'haussier', 'neutre', 'baissier'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStance(st)}
              className={`pulse-btn pulse-btn--sm ${
                filterStance === st ? 'pulse-btn--primary' : 'pulse-btn--alt'
              }`}
            >
              {st === 'tous' ? 'Tous' : st.charAt(0).toUpperCase() + st.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="pulse-banner">
        <span className="pulse-muted">
          Avertissement : outil d&apos;analyse et d&apos;exploration de scénarios — ne constitue pas un conseil financier personnalisé.
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="pulse-empty">Aucune piste ne correspond à ce filtre.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filtered.map((idea) => {
            const color =
              idea.stance === 'haussier'
                ? 'var(--ok)'
                : idea.stance === 'baissier'
                ? 'var(--bad)'
                : 'var(--muted)';

            return (
              <article key={idea.id} className="pulse-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div>
                    <strong className="tabular" style={{ fontSize: '0.98rem' }}>
                      {idea.symbol}
                    </strong>{' '}
                    <span className="pulse-muted">· {idea.assetName}</span>
                  </div>
                  <span className="tabular" style={{ fontSize: '0.8rem', fontWeight: 600, color }}>
                    {idea.stance.toUpperCase()} · Cohérence {idea.confidencePct}%
                  </span>
                </div>

                <div style={{ fontWeight: 600 }}>{idea.title}</div>
                <p style={{ margin: 0, fontSize: '0.9rem' }}>{idea.thesis}</p>

                <div
                  style={{
                    borderTop: '1px solid var(--line)',
                    paddingTop: 10,
                    display: 'grid',
                    gap: 6,
                    fontSize: '0.84rem'
                  }}
                >
                  <div>
                    <span className="pulse-muted">Déclencheur à surveiller : </span>
                    <span>{idea.triggerCondition}</span>
                  </div>
                  <div>
                    <span className="pulse-muted">Condition d&apos;invalidation : </span>
                    <span>{idea.invalidation}</span>
                  </div>
                  <div className="pulse-muted tabular">
                    Horizon {idea.horizon} · Risque {idea.riskLevel} · {idea.createdAt}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
