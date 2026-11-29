import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const NUMBER_FORMATTER = new Intl.NumberFormat('fr-FR');
const AVERAGE_FORMATTER = new Intl.NumberFormat('fr-FR', {
  maximumFractionDigits: 1,
});
const DATE_FORMATTER = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

const FALLBACK_WIDTH = 560;
const MIN_SLOT_WIDTH = 24;
const HEIGHT = 300;
const LEFT = 34;
const RIGHT_MARGIN = 10;
const TOP = 30;
const PLOT_BOTTOM = 262;
const FERMETURE_MS = 160;

function nomAgent(agent) {
  return [agent.prenom, agent.nom].filter(Boolean).join(' ') || agent.matricule || 'Agent';
}

function jour(date) {
  const valeur = new Date(date);
  return Number.isNaN(valeur.getTime()) ? '' : DATE_FORMATTER.format(valeur);
}

/**
 * Recrutements et départs par année. Les bâtons montent pour les agents
 * recrutés (survol ou focus : la liste de ces agents, chacun vers sa fiche),
 * et descendent sous la ligne zéro pour les agents partis cette année-là.
 * `items` vient de getMouvementsParAnnee ; `summary` (recrutements) de getHiringSummary.
 */
export default function HiringBars({ items, summary }) {
  const containerRef = useRef(null);
  const zoneRef = useRef(null);
  const fermetureRef = useRef(null);
  const [containerWidth, setContainerWidth] = useState(0);
  // { index, x, y } : l'année survolée et où placer sa fenêtre.
  const [survol, setSurvol] = useState(null);

  useEffect(() => {
    const element = containerRef.current;

    if (!element || typeof ResizeObserver === 'undefined') {
      return undefined;
    }

    const observer = new ResizeObserver(([entry]) => {
      setContainerWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  useEffect(() => () => window.clearTimeout(fermetureRef.current), []);

  const minWidth = LEFT + RIGHT_MARGIN + items.length * MIN_SLOT_WIDTH;
  const chartWidth = Math.max(containerWidth || FALLBACK_WIDTH, minWidth);
  const slotWidth = (chartWidth - LEFT - RIGHT_MARGIN) / items.length;
  const barWidth = Math.min(26, slotWidth * 0.62);

  // Une seule unité pour les deux sens : un départ mesure autant qu'un recrutement.
  const tickStep = Math.max(1, Math.ceil(summary.peak / 4));
  const scaleMax = tickStep * Math.max(1, Math.ceil(summary.peak / tickStep));
  const departMax = Math.max(0, ...items.map((item) => item.departs));
  const departScale = departMax === 0 ? 0 : tickStep * Math.ceil(departMax / tickStep);
  const unit = (PLOT_BOTTOM - TOP) / (scaleMax + departScale);
  const zeroY = TOP + scaleMax * unit;
  const ticks = [];
  for (let value = -departScale; value <= scaleMax; value += tickStep) {
    ticks.push(value);
  }

  const toY = (value) => zeroY - value * unit;
  const averageY = toY(summary.average);
  const showFullYear = slotWidth >= 44;
  const totalDeparts = items.reduce((total, item) => total + item.departs, 0);

  function ouvrir(index, element) {
    window.clearTimeout(fermetureRef.current);
    const zone = zoneRef.current?.getBoundingClientRect();
    const barre = element.getBoundingClientRect();
    if (!zone) return;
    setSurvol({
      index,
      x: Math.min(Math.max(barre.left - zone.left + barre.width / 2, 140), zone.width - 140),
      y: barre.top - zone.top,
    });
  }

  function fermerBientot() {
    window.clearTimeout(fermetureRef.current);
    fermetureRef.current = window.setTimeout(() => setSurvol(null), FERMETURE_MS);
  }

  const actif = survol ? items[survol.index] : null;

  return (
    <div className="dash-bars-zone" ref={zoneRef}>
      <div className="dash-bars-scroll" ref={containerRef}>
        <svg
          className="dash-bars"
          viewBox={`0 0 ${chartWidth} ${HEIGHT}`}
          width={chartWidth}
          height={HEIGHT}
          role="group"
          aria-label="Agents recrutés (vers le haut) et agents partis (vers le bas) par année"
        >
          {ticks.map((value) => (
            <g key={value}>
              <line
                className={`dash-bars-grid${value === 0 ? ' is-zero' : ''}`}
                x1={LEFT}
                x2={chartWidth - RIGHT_MARGIN}
                y1={toY(value)}
                y2={toY(value)}
              />
              <text className="dash-bars-tick" x={LEFT - 10} y={toY(value) + 4} textAnchor="end">
                {NUMBER_FORMATTER.format(Math.abs(value))}
              </text>
            </g>
          ))}

          {items.map((item, index) => {
            const x = LEFT + index * slotWidth + (slotWidth - barWidth) / 2;
            const height = item.value === 0 ? 2 : item.value * unit;
            const isPeak = summary.peak > 0 && item.value === summary.peak;
            const isActive = index === survol?.index;
            const label = `${item.year} : ${NUMBER_FORMATTER.format(item.value)} recruté${item.value > 1 ? 's' : ''}`
              + `, ${NUMBER_FORMATTER.format(item.departs)} départ${item.departs > 1 ? 's' : ''}`;

            return (
              <g key={item.year}>
                {item.departs > 0 && (
                  <rect
                    className="dash-bar-depart"
                    x={x}
                    y={zeroY}
                    width={barWidth}
                    height={item.departs * unit}
                    rx={Math.min(7, barWidth / 2)}
                    aria-hidden="true"
                    style={{ animationDelay: `${Math.min(index, 24) * 25}ms` }}
                  />
                )}
                <g
                  className="dash-bars-group"
                  tabIndex={0}
                  role="button"
                  aria-label={item.value > 0 ? `${label}. Voir les agents recrutés` : label}
                  aria-expanded={isActive}
                  onMouseEnter={(event) => ouvrir(index, event.currentTarget.querySelector('.dash-bar'))}
                  onMouseLeave={fermerBientot}
                  onFocus={(event) => ouvrir(index, event.currentTarget.querySelector('.dash-bar'))}
                  onBlur={(event) => {
                    if (!zoneRef.current?.contains(event.relatedTarget)) fermerBientot();
                  }}
                >
                  <rect
                    className="dash-bars-hit"
                    x={LEFT + index * slotWidth}
                    y={TOP - 14}
                    width={slotWidth}
                    height={zeroY - TOP + 14}
                  />
                  <rect
                    className={[
                      'dash-bar',
                      isPeak ? 'is-peak' : '',
                      item.value === 0 ? 'is-empty' : '',
                      isActive ? 'is-active' : '',
                    ].filter(Boolean).join(' ')}
                    x={x}
                    y={zeroY - height}
                    width={barWidth}
                    height={height}
                    rx={Math.min(7, barWidth / 2)}
                    style={{ animationDelay: `${Math.min(index, 24) * 25}ms` }}
                  />
                  {isActive ? (
                    <text
                      className="dash-bars-value"
                      x={x + barWidth / 2}
                      y={Math.max(TOP - 8, zeroY - height - 8)}
                      textAnchor="middle"
                    >
                      {NUMBER_FORMATTER.format(item.value)}
                    </text>
                  ) : null}
                </g>
                <text
                  className={`dash-bars-year${isActive ? ' is-active' : ''}`}
                  x={x + barWidth / 2}
                  y={HEIGHT - 12}
                  textAnchor="middle"
                >
                  {showFullYear ? item.year : `’${item.year.slice(2)}`}
                </text>
              </g>
            );
          })}

          {summary.average > 0 ? (
            <g className="dash-bars-average" aria-hidden="true">
              <line x1={LEFT} x2={chartWidth - RIGHT_MARGIN} y1={averageY} y2={averageY} />
              <rect x={chartWidth - RIGHT_MARGIN - 70} y={averageY - 24} width="66" height="20" rx="10" />
              <text x={chartWidth - RIGHT_MARGIN - 37} y={averageY - 10} textAnchor="middle">
                moy. {AVERAGE_FORMATTER.format(summary.average)}
              </text>
            </g>
          ) : null}
        </svg>
      </div>

      <ul className="dash-bars-legende" aria-label="Légende">
        <li><i className="is-recrutes" aria-hidden="true" />Recrutés</li>
        <li><i className="is-departs" aria-hidden="true" />Départs ({NUMBER_FORMATTER.format(totalDeparts)})</li>
      </ul>

      {actif && actif.value > 0 && (
        <div
          className="dash-recrutes"
          style={{ left: survol.x, top: survol.y }}
          onMouseEnter={() => window.clearTimeout(fermetureRef.current)}
          onMouseLeave={fermerBientot}
          onBlur={(event) => {
            if (!zoneRef.current?.contains(event.relatedTarget)) fermerBientot();
          }}
        >
          <p className="dash-recrutes-titre">
            <strong>{actif.year}</strong>
            {' · '}
            {NUMBER_FORMATTER.format(actif.value)} agent{actif.value > 1 ? 's' : ''} recruté{actif.value > 1 ? 's' : ''}
          </p>
          <ul>
            {actif.agents.map((agent) => (
              <li key={agent.id}>
                <Link to={`/agents/${agent.id}`}>
                  <span className="dash-recrutes-nom">{nomAgent(agent)}</span>
                  <small>
                    {[agent.poste, agent.division || agent.service].filter(Boolean).join(' · ') || 'Sans affectation'}
                  </small>
                </Link>
                <span className="dash-recrutes-date">
                  {jour(agent.date_embauche)}
                  {agent.date_depart ? <em>parti en {String(agent.date_depart).slice(0, 4)}</em> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
