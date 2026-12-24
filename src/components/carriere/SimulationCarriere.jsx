import { useEffect, useState } from 'react';
import { Palmtree } from 'lucide-react';
import { getSimulation } from '../../api/carrieres';
import { gradeCourt } from '../../utils/parcours';
import { formatJour } from '../../utils/documentCycle';

const annee = (date) => String(date || '').slice(0, 4);

/**
 * La simulation de carrière en escalier : une marche par grade, haute comme son indice.
 * Plein : parcouru. Or : le grade actuel. Pointillé : projection indicative de l'API
 * (un avancement à chaque durée minimale). « actualisation » change après chaque
 * opération enregistrée : la simulation est alors relue.
 */
export default function SimulationCarriere({ employeId, onSimulation, actualisation = 0 }) {
  const [simulation, setSimulation] = useState(null);

  useEffect(() => {
    let cancelled = false;
    getSimulation(employeId)
      .then((resultat) => {
        if (cancelled) return;
        setSimulation(resultat);
        onSimulation?.(resultat);
      })
      .catch(() => { if (!cancelled) setSimulation(null); });
    return () => { cancelled = true; };
  }, [employeId, onSimulation, actualisation]);

  const etapes = (simulation?.etapes || []).filter((etape) => etape.indice != null);
  const marches = etapes.filter((etape) => etape.evenement !== 'RETRAITE');
  if (marches.length === 0) return null;
  const retraite = etapes.find((etape) => etape.evenement === 'RETRAITE');
  const indices = etapes.map((etape) => Number(etape.indice));
  const bas = Math.min(...indices);
  const ecart = Math.max(1, Math.max(...indices) - bas);
  const hauteur = (indice) => 24 + ((Number(indice) - bas) / ecart) * 144;

  return (
    <section className="escalier" aria-labelledby="simulation-titre">
      <header>
        <h2 id="simulation-titre">Simulation de carrière</h2>
        <p><span className="is-passe">Parcouru</span><span className="is-projete">Projection indicative</span></p>
      </header>
      <ol>
        {marches.map((etape) => {
          const actuel = etape.nature === 'ACTUEL';
          const etat = actuel ? 'is-actuel' : etape.nature === 'PROJETE' ? 'is-projete' : 'is-passe';
          return (
            <li
              key={`${etape.date}-${etape.gradeCode}`}
              className={etat}
              title={`${formatJour(etape.date)} : ${etape.gradeLibelle} (${etape.gradeCode})${etape.categorie ? `, catégorie ${etape.categorie}` : ''}, indice ${etape.indice}${etat === 'is-projete' ? ', projection' : ''}`}
            >
              {actuel && <span className="escalier-repere"><b>Actuel</b>Indice {etape.indice}</span>}
              <i style={{ height: `${hauteur(etape.indice)}px` }} aria-hidden="true" />
              <strong>{annee(etape.date)}</strong>
              <small>{gradeCourt(etape.gradeLibelle).replace(/ éch\.$/, '') || etape.gradeCode}</small>
            </li>
          );
        })}
        {retraite && (
          <li className="is-retraite" title={`Retraite possible le ${formatJour(retraite.date)}, indice ${retraite.indice}`}>
            <span className="escalier-repere"><Palmtree size={16} aria-hidden="true" /><b>Retraite</b></span>
            <i aria-hidden="true" />
            <strong>{annee(retraite.date)}</strong>
            <small>Indice {retraite.indice}</small>
          </li>
        )}
      </ol>
    </section>
  );
}
