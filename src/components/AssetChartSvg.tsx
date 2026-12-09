import React, { useEffect, useState } from 'react';

interface AssetChartSvgProps {
  values: number[];
  positive: boolean;
  referencePrice?: number;
}

export const AssetChartSvg: React.FC<AssetChartSvgProps> = ({
  values,
  positive,
  referencePrice
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number>(Math.max(0, values.length - 1));

  useEffect(() => {
    setSelectedIndex(Math.max(0, values.length - 1));
  }, [values]);

  if (!values || values.length < 2) {
    return (
      <div className="pulse-chart-wrap pulse-muted" style={{ textAlign: 'center' }}>
        Historique insuffisant pour tracer la courbe.
      </div>
    );
  }

  const width = 440;
  const height = 160;
  const padX = 14;
  const padY = 16;

  const hasRef = typeof referencePrice === 'number' && Number.isFinite(referencePrice);
  const scaleValues = hasRef ? [...values, referencePrice as number] : values;
  const min = Math.min(...scaleValues);
  const max = Math.max(...scaleValues);
  const range = max - min || 1;

  const toX = (idx: number) => padX + (idx / (values.length - 1)) * (width - padX * 2);
  const toY = (val: number) => height - padY - ((val - min) / range) * (height - padY * 2);

  const coords = values.map((val, idx) => ({
    x: toX(idx),
    y: toY(val),
    val
  }));

  const pointsAttr = coords.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(' ');
  const safeIndex = Math.min(Math.max(0, selectedIndex), values.length - 1);
  const activePoint = coords[safeIndex];
  const firstVal = values[0];
  const deltaPct = firstVal > 0 ? ((activePoint.val - firstVal) / firstVal) * 100 : 0;
  const lineColor = positive ? 'var(--ok)' : 'var(--bad)';
  const deltaColor = deltaPct >= 0 ? 'var(--ok)' : 'var(--bad)';

  const refY = hasRef ? toY(referencePrice as number) : null;
  const guideYs = [padY, height / 2, height - padY];

  return (
    <div className="pulse-chart-wrap">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 8,
          marginBottom: 8,
          fontSize: '0.82rem'
        }}
      >
        <span className="pulse-muted tabular">
          {safeIndex === values.length - 1
            ? 'Dernier cours'
            : `Point ${safeIndex + 1}/${values.length}`}
        </span>
        <div className="tabular" style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
          <span>{activePoint.val.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}</span>
          <span style={{ color: deltaColor }}>
            {deltaPct >= 0 ? '+' : ''}
            {deltaPct.toFixed(2)}%
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height="160"
        fill="none"
        role="img"
        aria-label="Courbe d'évolution des cours"
        style={{ display: 'block', overflow: 'visible' }}
      >
        {guideYs.map((gy, idx) => (
          <line
            key={idx}
            x1={padX}
            y1={gy}
            x2={width - padX}
            y2={gy}
            stroke="var(--line)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
        ))}

        {refY !== null && hasRef && (
          <g>
            <line
              x1={padX}
              y1={refY}
              x2={width - padX}
              y2={refY}
              stroke="var(--muted)"
              strokeWidth="1.2"
              strokeDasharray="5 4"
            />
            <text
              x={width - padX}
              y={Math.max(12, refY - 5)}
              textAnchor="end"
              fill="var(--muted)"
              fontSize="11"
              className="tabular"
            >
              Seuil {(referencePrice as number).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
            </text>
          </g>
        )}

        <polyline
          points={pointsAttr}
          fill="none"
          stroke={lineColor}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {coords.map((pt, idx) => {
          const isSelected = idx === safeIndex;
          return (
            <g
              key={idx}
              tabIndex={0}
              role="button"
              aria-label={`Point ${idx + 1} : ${pt.val.toLocaleString('fr-FR', {
                maximumFractionDigits: 2
              })}`}
              onMouseEnter={() => setSelectedIndex(idx)}
              onFocus={() => setSelectedIndex(idx)}
              onClick={() => setSelectedIndex(idx)}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              <circle cx={pt.x} cy={pt.y} r="11" fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 4.5 : 2.5}
                fill={isSelected ? 'var(--card)' : lineColor}
                stroke={lineColor}
                strokeWidth={isSelected ? 2 : 0}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
