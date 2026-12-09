import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { getAFaire } from '../../api/aFaire';
import { getTodoItems } from '../assistant/assistant-actions';
import { libelleCourt, rangerPointDuJour } from '../../utils/pointDuJour';

const AUJOURDHUI = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/**
 * La bienvenue de l'accueil, puis « le point du jour » : ce qui est à traiter,
 * à surveiller et à venir, chaque ligne ouvrant la liste filtrée.
 * Lu dans l'API RH, sans le modèle.
 */
export default function PointDuJour({ prenom }) {
  const [etat, setEtat] = useState({ chargement: true, items: [] });

  useEffect(() => {
    const controller = new AbortController();
    getAFaire(controller.signal)
      .then((elements) => setEtat({ chargement: false, items: getTodoItems(elements) }))
      .catch(() => { if (!controller.signal.aborted) setEtat({ chargement: false, items: [] }); });
    return () => controller.abort();
  }, []);

  const { chargement, items } = etat;
  const { groupes, rappels } = rangerPointDuJour(items);

  return (
    <section className="accueil-bandeau" aria-labelledby="accueil-titre">
      <header className="accueil-bienvenue">
        <h1 id="accueil-titre">{prenom ? `Bonjour ${prenom}` : 'Bonjour'}</h1>
        <p className="accueil-date">{AUJOURDHUI.format(new Date())}</p>
      </header>

      <div className="point-du-jour" aria-label="Le point du jour">
        <h2 className="point-du-jour-titre">Le point du jour</h2>
        {chargement ? (
          <div className="point-du-jour-groupes" aria-hidden="true">
            {[0, 1, 2].map((index) => <div key={index} className="point-du-jour-attente" />)}
          </div>
        ) : items.length === 0 ? (
          <p className="point-du-jour-vide">Aucune demande en attente, aucun dossier à compléter.</p>
        ) : (
          <>
            <div className="point-du-jour-groupes">
              {groupes.map((groupe) => (
                <section key={groupe.id} className={`point-du-jour-groupe is-${groupe.id}`} aria-label={groupe.titre}>
                  <h3>{groupe.titre}</h3>
                  <ul>
                    {groupe.items.map((item) => (
                      <li key={item.code || item.label}>
                        <Link to={item.route} className="point-du-jour-ligne" title={item.label}>
                          <span className="point-du-jour-nombre">{item.count}</span>
                          <span className="point-du-jour-libelle">{libelleCourt(item)}</span>
                          <ChevronRight className="point-du-jour-fleche" size={15} aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            {rappels.map((item) => (
              <Link key={item.code} to={item.route} className="point-du-jour-rappel">
                <strong>{item.count}</strong> {item.label.charAt(0).toLowerCase() + item.label.slice(1)}
                <ChevronRight size={14} aria-hidden="true" />
              </Link>
            ))}
          </>
        )}
      </div>
    </section>
  );
}
