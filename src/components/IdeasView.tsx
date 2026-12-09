import React, { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import {
  HorizonProfile,
  InvestmentIdea,
  RiskTolerance,
  SentimentLabel
} from '../types/trading';

export interface IdeaUpdateInput {
  title: string;
  thesis: string;
  triggerCondition: string;
  invalidation: string;
  stance: SentimentLabel;
  horizon: HorizonProfile;
  riskLevel: RiskTolerance;
  confidencePct: number;
}

interface IdeasViewProps {
  ideas: InvestmentIdea[];
  onUpdateIdea: (id: string, updates: IdeaUpdateInput) => void;
  onDeleteIdea: (id: string) => void;
}

export const IdeasView: React.FC<IdeasViewProps> = ({
  ideas,
  onUpdateIdea,
  onDeleteIdea
}) => {
  const [filterStance, setFilterStance] = useState<'tous' | SentimentLabel>('tous');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [editTitle, setEditTitle] = useState('');
  const [editThesis, setEditThesis] = useState('');
  const [editTrigger, setEditTrigger] = useState('');
  const [editInvalidation, setEditInvalidation] = useState('');
  const [editStance, setEditStance] = useState<SentimentLabel>('neutre');
  const [editHorizon, setEditHorizon] = useState<HorizonProfile>('swing');
  const [editRisk, setEditRisk] = useState<RiskTolerance>('equilibre');
  const [editConfidence, setEditConfidence] = useState('70');

  const filtered =
    filterStance === 'tous' ? ideas : ideas.filter((i) => i.stance === filterStance);

  const startEditing = (idea: InvestmentIdea) => {
    setConfirmDeleteId(null);
    setEditingId(idea.id);
    setEditTitle(idea.title);
    setEditThesis(idea.thesis);
    setEditTrigger(idea.triggerCondition);
    setEditInvalidation(idea.invalidation);
    setEditStance(idea.stance);
    setEditHorizon(idea.horizon);
    setEditRisk(idea.riskLevel);
    setEditConfidence(String(idea.confidencePct));
  };

  const handleSaveEdit = (e: React.FormEvent, id: string) => {
    e.preventDefault();
    const title = editTitle.trim();
    const thesis = editThesis.trim();
    const triggerCondition = editTrigger.trim();
    const invalidation = editInvalidation.trim();
    if (!title || !thesis || !triggerCondition || !invalidation) return;

    const rawConf = Number(editConfidence);
    const confidencePct = Number.isFinite(rawConf)
      ? Math.min(99, Math.max(1, Math.round(rawConf)))
      : 70;

    onUpdateIdea(id, {
      title,
      thesis,
      triggerCondition,
      invalidation,
      stance: editStance,
      horizon: editHorizon,
      riskLevel: editRisk,
      confidencePct
    });
    setEditingId(null);
  };

  return (
    <section className="pulse-section">
      <div className="pulse-section-header">
        <h2 className="pulse-h2">Pistes d&apos;investissement (scénarios)</h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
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
            if (editingId === idea.id) {
              return (
                <form
                  key={idea.id}
                  onSubmit={(e) => handleSaveEdit(e, idea.id)}
                  className="pulse-card"
                  style={{ display: 'grid', gap: 10 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong className="tabular">
                      {idea.symbol} · Édition du scénario
                    </strong>
                    <span className="pulse-muted tabular" style={{ fontSize: '0.78rem' }}>
                      {idea.createdAt}
                    </span>
                  </div>

                  <input
                    type="text"
                    className="pulse-input"
                    placeholder="Titre du scénario"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    required
                  />

                  <textarea
                    className="pulse-input"
                    rows={3}
                    placeholder="Thèse d'analyse"
                    value={editThesis}
                    onChange={(e) => setEditThesis(e.target.value)}
                    style={{ resize: 'vertical' }}
                    required
                  />

                  <input
                    type="text"
                    className="pulse-input"
                    placeholder="Déclencheur à surveiller"
                    value={editTrigger}
                    onChange={(e) => setEditTrigger(e.target.value)}
                    required
                  />

                  <input
                    type="text"
                    className="pulse-input"
                    placeholder="Condition d'invalidation"
                    value={editInvalidation}
                    onChange={(e) => setEditInvalidation(e.target.value)}
                    required
                  />

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                      gap: 8
                    }}
                  >
                    <select
                      className="pulse-select"
                      value={editStance}
                      onChange={(e) => setEditStance(e.target.value as SentimentLabel)}
                    >
                      <option value="haussier">Haussier</option>
                      <option value="neutre">Neutre</option>
                      <option value="baissier">Baissier</option>
                    </select>

                    <select
                      className="pulse-select"
                      value={editHorizon}
                      onChange={(e) => setEditHorizon(e.target.value as HorizonProfile)}
                    >
                      <option value="day">Day</option>
                      <option value="swing">Swing</option>
                      <option value="long">Long</option>
                    </select>

                    <select
                      className="pulse-select"
                      value={editRisk}
                      onChange={(e) => setEditRisk(e.target.value as RiskTolerance)}
                    >
                      <option value="prudent">Prudent</option>
                      <option value="equilibre">Équilibré</option>
                      <option value="dynamique">Dynamique</option>
                    </select>

                    <input
                      type="number"
                      min={1}
                      max={99}
                      className="pulse-input tabular"
                      placeholder="Cohérence %"
                      value={editConfidence}
                      onChange={(e) => setEditConfidence(e.target.value)}
                    />
                  </div>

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

            const color =
              idea.stance === 'haussier'
                ? 'var(--ok)'
                : idea.stance === 'baissier'
                ? 'var(--bad)'
                : 'var(--muted)';

            return (
              <article
                key={idea.id}
                className="pulse-card"
                style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                    flexWrap: 'wrap'
                  }}
                >
                  <div>
                    <strong className="tabular" style={{ fontSize: '0.98rem' }}>
                      {idea.symbol}
                    </strong>{' '}
                    <span className="pulse-muted">· {idea.assetName}</span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="tabular" style={{ fontSize: '0.8rem', fontWeight: 600, color }}>
                      {idea.stance.toUpperCase()} · Cohérence {idea.confidencePct}%
                    </span>
                    <button
                      type="button"
                      className="pulse-icon-btn"
                      aria-label={`Modifier piste ${idea.symbol}`}
                      onClick={() => startEditing(idea)}
                    >
                      <Pencil size={14} strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      className="pulse-icon-btn pulse-icon-btn--danger"
                      aria-label={`Supprimer piste ${idea.symbol}`}
                      onClick={() =>
                        setConfirmDeleteId((prev) => (prev === idea.id ? null : idea.id))
                      }
                    >
                      <Trash2 size={14} strokeWidth={2} />
                    </button>
                  </div>
                </div>

                {confirmDeleteId === idea.id && (
                  <div className="pulse-opt" style={{ background: 'var(--bg)' }}>
                    <span className="pulse-muted" style={{ fontSize: '0.82rem' }}>
                      Supprimer ce scénario d&apos;analyse ?
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="pulse-btn pulse-btn--danger pulse-btn--sm"
                        onClick={() => {
                          onDeleteIdea(idea.id);
                          setConfirmDeleteId(null);
                        }}
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        className="pulse-btn pulse-btn--alt pulse-btn--sm"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                )}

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
