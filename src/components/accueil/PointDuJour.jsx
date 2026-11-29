import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { getAFaire } from '../../api/aFaire';
import { getTodoItems } from '../assistant/assistant-actions';

// L'API décide quoi afficher et dans quel ordre ; le front ne choisit que le ton de
// chaque sujet qu'il connaît : à traiter, à surveiller (risque), ou à venir.
const TONS = {
  comptes_en_attente: 'action',
  demandes_sans_reponse: 'action',
  demandes_applicables: 'action',
  dossiers_incomplets: 'action',
  demandes_impossibles: 'alerte',
  releve_a_organiser: 'alerte',
  anciennetes_du_mois: 'avenir',
  retraites_de_l_annee: 'avenir',
  conges_a_poser: 'avenir',
  postes_se_liberent: 'avenir',
};

const AUJOURDHUI = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** « 5 sujets à traiter et 2 à venir » : le point du jour dit en une phrase. */
function resume(items) {
  const avenir = items.filter((item) => TONS[item.code] === 'avenir').length;
  const traiter = items.length - avenir;
  const morceaux = [];
  if (traiter) morceaux.push(`${traiter} sujet${traiter > 1 ? 's' : ''} à traiter`);
  if (avenir) morceaux.push(`${avenir} ${traiter ? '' : `sujet${avenir > 1 ? 's' : ''} `}à venir`);
  return morceaux.length ? `Aujourd’hui : ${morceaux.join(' et ')}.` : 'Rien ne vous attend aujourd’hui : tout est à jour.';
}

/**
 * La bienvenue de l'accueil : la date, le prénom, et « le point du jour » (ce qui
 * demande une action, puis ce qui arrive), chaque ligne ouvrant la liste filtrée.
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

  return (
    <section className="accueil-bandeau" aria-labelledby="accueil-titre">
      <div className="accueil-bienvenue">
        <p className="accueil-date">{AUJOURDHUI.format(new Date())}</p>
        <h1 id="accueil-titre">{prenom ? `Bonjour ${prenom}` : 'Bonjour'}</h1>
        <p className="accueil-resume">{chargement ? 'Lecture de ce qui vous attend…' : resume(items)}</p>
      </div>

      <div className="point-du-jour" aria-label="Le point du jour">
        <p className="point-du-jour-titre">Le point du jour</p>
        {chargement ? (
          <ul className="point-du-jour-liste" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => <li key={index} className="point-du-jour-attente" />)}
          </ul>
        ) : items.length === 0 ? (
          <p className="point-du-jour-vide">Aucune demande en attente, aucun dossier à compléter.</p>
        ) : (
          <ul className="point-du-jour-liste">
            {items.map((item) => (
              <li key={item.code || item.label}>
                <Link to={item.route} className={`point-du-jour-ligne is-${TONS[item.code] || 'action'}`} title={item.label}>
                  <span className="point-du-jour-nombre">{item.count}</span>
                  <span className="point-du-jour-libelle">{item.label}</span>
                  <ChevronRight className="point-du-jour-fleche" size={16} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
