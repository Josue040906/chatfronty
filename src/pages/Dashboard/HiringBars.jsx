import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

const NUMBER_FORMATTER = new Intl.NumberFormat('fr-FR');
const DATE_FORMATTER = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' });

const FALLBACK_WIDTH = 476;
const MIN_SLOT_WIDTH = 14;
const HEIGHT = 204;
const TOP = 16;
const SOL = 176;
const FERMETURE_MS = 160;

function nomAgent(agent) {
  return [agent.prenom, agent.nom].filter(Boolean).join(' ') || agent.matricule || 'Agent';
}

function jour(date) {
  const valeur = new Date(date);
  return Number.isNaN(valeur.getTime()) ? '' : DATE_FORMATTER.format(valeur);
}

/**
 * Recrutements et départs par année, en deux bâtons côte à côte. Le survol ou le
 * focus d'une année donne ses nombres et la liste des agents recrutés, chacun vers sa fiche.
 * Le filet doré est la moyenne des recrutements.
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

  const chartWidth = Math.max(containerWidth || FALLBACK_WIDTH, items.length * MIN_SLOT_WIDTH);
  const slotWidth = chartWidth / items.length;
  const barWidth = Math.min(10, Math.max(4, (slotWidth - 6) / 2));
  const maximum = Math.max(1, summary.peak, ...items.map((item) => item.departs));
  const hauteur = (value) => (value / maximum) * (SOL - TOP);
  // Cinq années au plus sur l'axe, la première et la dernière comprises.
  const pas = Math.max(1, Math.ceil((items.length - 1) / 4));
  const marquee = (index) => index === items.length - 1
    || (index % pas === 0 && items.length - 1 - index >= pas / 2);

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
          {summary.average > 0 && (
            <line className="dash-bars-moyenne" x1={0} x2={chartWidth}
              y1={SOL - hauteur(summary.average)} y2={SOL - hauteur(summary.average)}>
              <title>Moyenne des recrutements</title>
            </line>
          )}
          {items.map((item, index) => {
            const centre = index * slotWidth + slotWidth / 2;
            const isActive = index === survol?.index;
            const label = `${item.year} : ${NUMBER_FORMATTER.format(item.value)} recruté${item.value > 1 ? 's' : ''}`
              + `, ${NUMBER_FORMATTER.format(item.departs)} départ${item.departs > 1 ? 's' : ''}`;
            return (
              <g
                key={item.year}
                className={`dash-bars-group${isActive ? ' is-active' : ''}`}
                tabIndex={0}
                role="button"
                aria-label={item.value > 0 ? `${label}. Voir les agents recrutés` : label}
                aria-expanded={isActive}
                onMouseEnter={(event) => ouvrir(index, event.currentTarget.querySelector('.dash-bar-recrutes'))}
                onMouseLeave={fermerBientot}
                onFocus={(event) => ouvrir(index, event.currentTarget.querySelector('.dash-bar-recrutes'))}
                onBlur={(event) => {
                  if (!zoneRef.current?.contains(event.relatedTarget)) fermerBientot();
                }}
              >
                <title>{label}</title>
                <rect className="dash-bars-hit" x={index * slotWidth} y={0} width={slotWidth} height={HEIGHT} />
                <rect className="dash-bar-recrutes" x={centre - barWidth - 1} y={SOL - hauteur(item.value)}
                  width={barWidth} height={hauteur(item.value)} rx={2} />
                <rect className="dash-bar-departs" x={centre + 1} y={SOL - hauteur(item.departs)}
                  width={barWidth} height={hauteur(item.departs)} rx={2} />
                {(marquee(index) || isActive) && (
                  <text className="dash-bars-year" x={index === 0 ? 0 : index === items.length - 1 ? chartWidth : centre}
                    y={HEIGHT - 6} textAnchor={index === 0 ? 'start' : index === items.length - 1 ? 'end' : 'middle'}>
                    {item.year}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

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
