import { useState } from 'react';

import { getPieSlices } from './dashboard-metrics';
import { getRingArcPath } from './dashboard-insights';

const NUMBER_FORMATTER = new Intl.NumberFormat('fr-FR');
// Cinq parts nommées ; au-delà d’une sixième, les plus petites parts sont regroupées.
const MAX_PARTS = 5;
const CENTER = 100;
const RADIUS = 78;
const STROKE_WIDTH = 24;
const SEGMENT_GAP = 1.4;

/** « Service du Budget » → « Budget » : le niveau est déjà dit par le titre. */
function nomCourt(label) {
  const court = String(label).replace(/^(Service|Division)\s+(de la |du |des |de l’|de l'|de )?/i, '');
  return court ? court.charAt(0).toUpperCase() + court.slice(1) : label;
}

function getColor(slice, index) {
  return slice.autres ? 'var(--chart-autres)' : `var(--chart-${index + 1})`;
}

/** Les 5 plus grandes parts, puis « n autres » qui regroupe le reste (son détail en info-bulle). */
function regrouper(items) {
  if (items.length <= MAX_PARTS + 1) return items;
  const reste = items.slice(MAX_PARTS);
  return [
    ...items.slice(0, MAX_PARTS),
    {
      label: `${reste.length} autres`,
      value: reste.reduce((somme, item) => somme + item.value, 0),
      autres: true,
      detail: reste.map((item) => `${item.label} : ${item.value}`).join('\n'),
    },
  ];
}

/**
 * Anneau des effectifs. Le survol d'un arc, comme celui (ou le focus
 * clavier) d'une ligne de la légende, met l'arc et sa ligne en avant et
 * affiche son effectif au centre.
 * Les données viennent de getEmployeeDistribution ; rien n'est ajouté.
 */
export default function WorkforceDonut({ items: toutes }) {
  const items = regrouper(toutes);
  const [activeIndex, setActiveIndex] = useState(null);
  const total = items.reduce((sum, item) => sum + item.value, 0);

  if (total === 0) {
    return (
      <div className="dash-chart-empty">
        Aucune donnée d’effectif à représenter.
      </div>
    );
  }

  const slices = getPieSlices(items, total);
  const active = activeIndex === null ? undefined : slices[activeIndex];

  return (
    <div className="dash-donut-layout">
      <div
        className={`dash-donut${active ? ' dash-donut-has-active' : ''}`}
      >
        <svg
          viewBox="0 0 200 200"
          role="img"
          aria-label={`Répartition de ${NUMBER_FORMATTER.format(total)} agents`}
        >
          <circle
            className="dash-donut-track"
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            strokeWidth={STROKE_WIDTH}
          />
          {slices.map((slice, index) => {
            const isActive = index === activeIndex;
            const common = {
              className: `dash-donut-arc${isActive ? ' is-active' : ''}`,
              stroke: getColor(slice, index),
              strokeWidth: isActive ? STROKE_WIDTH + 6 : STROKE_WIDTH,
              pathLength: 100,
              onMouseEnter: () => setActiveIndex(index),
              onMouseLeave: () => setActiveIndex(null),
              style: {
                '--draw-length': 100,
                animationDelay: `${index * 90}ms`,
              },
            };

            if (slice.value === total) {
              return (
                <circle
                  key={slice.label}
                  cx={CENTER}
                  cy={CENTER}
                  r={RADIUS}
                  {...common}
                />
              );
            }

            const span = slice.endAngle - slice.startAngle;
            const gap = slices.length > 1 && span > SEGMENT_GAP * 3
              ? SEGMENT_GAP
              : 0;

            return (
              <path
                key={slice.label}
                d={getRingArcPath(
                  slice.startAngle + gap / 2,
                  slice.endAngle - gap / 2,
                  RADIUS,
                  CENTER
                )}
                {...common}
              />
            );
          })}
        </svg>

        <div className="dash-donut-center" aria-hidden="true">
          <strong>
            {NUMBER_FORMATTER.format(active ? active.value : total)}
          </strong>
          <span>{active ? active.label : 'agents'}</span>
        </div>
      </div>

      <ul className="dash-legend">
        {slices.map((slice, index) => {
          const percent = Math.round(slice.value / total * 100);

          return (
            <li
              key={slice.label}
              className={index === activeIndex ? 'is-active' : ''}
              tabIndex={0}
              aria-label={`${slice.label} : ${NUMBER_FORMATTER.format(slice.value)} agents (${percent} %)`}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
              onFocus={() => setActiveIndex(index)}
              onBlur={() => setActiveIndex(null)}
            >
              <span
                className="dash-legend-swatch"
                style={{ '--chart-color': getColor(slice, index) }}
                aria-hidden="true"
              />
              <span className="dash-legend-label" title={slice.detail || slice.label}>
                {nomCourt(slice.label)}
              </span>
              <strong>{NUMBER_FORMATTER.format(slice.value)}</strong>
              <span className="dash-legend-percent">{percent} %</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
