import { useEffect, useId, useState } from 'react';
import { ArrowRight, ChevronRight, Palmtree } from 'lucide-react';
import { getAFaire } from '../../api/aFaire';
import { getTodoItems } from './assistant-actions';
import { detailCourt, libelleCourt, rangerPointDuJour } from '../../utils/pointDuJour';

const AUJOURDHUI = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

/**
 * « Le point du jour » dans Band'IAkam, lu dans l'API RH sans appeler le modèle.
 * Une ligne par sujet, colorée selon l'urgence : rouge à traiter, orange à
 * surveiller, bleu à venir. Un clic ouvre la liste filtrée. Rien ne s'affiche
 * s'il n'y a rien à faire ou si la lecture échoue.
 */
export default function AssistantPointDuJour({ onOpen, disabled }) {
  const [items, setItems] = useState([]);
  const titreId = useId();

  useEffect(() => {
    const controller = new AbortController();
    getAFaire(controller.signal)
      .then((elements) => setItems(getTodoItems(elements)))
      .catch(() => setItems([]));
    return () => controller.abort();
  }, []);

  if (items.length === 0) {
    return null;
  }
  const { groupes, rappels } = rangerPointDuJour(items);
  const lignes = groupes.flatMap((groupe) => groupe.items.map((item) => ({ ...item, groupe })));

  return (
    <section className="bandiakam-point" aria-labelledby={titreId}>
      <header className="bandiakam-point-tete">
        <h2 id={titreId}>Le point du jour</h2>
        <p>{AUJOURDHUI.format(new Date())}, par ordre d’urgence</p>
      </header>
      {lignes.length > 0 && (
        <ul className="bandiakam-point-liste">
          {lignes.map((item) => (
            <li key={item.code || item.label}>
              <button type="button" className={`bandiakam-point-ligne is-${item.groupe.id}`}
                disabled={disabled} onClick={() => onOpen(item.route)} title={item.label}>
                <span className="bandiakam-point-nombre">{item.count}</span>
                <span className="bandiakam-point-libelle">
                  <strong>{libelleCourt(item)}</strong>
                  {detailCourt(item) && <small>{detailCourt(item)}</small>}
                </span>
                <span className="bandiakam-point-etiquette">{item.groupe.titre}</span>
                <ChevronRight className="bandiakam-point-fleche" size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {rappels.map((item) => (
        <button key={item.code} type="button" className="bandiakam-point-rappel"
          disabled={disabled} onClick={() => onOpen(item.route)}>
          <Palmtree size={16} aria-hidden="true" />
          <span><strong>{item.count}</strong> {item.label.charAt(0).toLowerCase() + item.label.slice(1)}</span>
          <ArrowRight size={15} aria-hidden="true" />
        </button>
      ))}
    </section>
  );
}
