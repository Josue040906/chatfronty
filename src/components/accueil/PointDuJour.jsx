import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronRight, FilePlus2, Palmtree, UserPlus } from 'lucide-react';
import { getAFaire } from '../../api/aFaire';
import { getTodoItems } from '../assistant/assistant-actions';
import { detailCourt, libelleCourt, rangerPointDuJour } from '../../utils/pointDuJour';
import { estServicePersonnel } from '../../utils/session';
import Echeancier from './Echeancier';

const AUJOURDHUI = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** La journée en une phrase : ce qui est à traiter, puis ce qui est à surveiller. */
function resume(lignes) {
  const compter = (id) => lignes.filter((ligne) => ligne.groupe.id === id);
  const phrase = (liste) => liste.map((ligne) => `${ligne.count} ${libelleCourt(ligne)}`).slice(0, 2).join(' et ');
  const traiter = compter('traiter');
  const surveiller = compter('surveiller');
  if (traiter.length === 0 && surveiller.length === 0) return 'Rien n’attend votre action aujourd’hui.';
  return [
    traiter.length > 0 && `À traiter : ${phrase(traiter)}.`,
    surveiller.length > 0 && `À surveiller : ${phrase(surveiller)}.`,
  ].filter(Boolean).join(' ');
}

/**
 * La bienvenue de l'accueil, puis « le point du jour » : ce qui est à traiter,
 * à surveiller et à venir, chaque ligne ouvrant la liste filtrée ; à côté,
 * les prochaines dates d'effet. Lu dans l'API RH, sans le modèle.
 */
export default function PointDuJour({ prenom, agents }) {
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
  const lignes = groupes.flatMap((groupe) => groupe.items.map((item) => ({ ...item, groupe })));

  return (
    <section className="accueil-bandeau" aria-labelledby="accueil-titre">
      <header className="rf-head accueil-bienvenue">
        <div>
          <p className="rf-eyebrow accueil-date">{AUJOURDHUI.format(new Date())}</p>
          <h1 id="accueil-titre" className="rf-title">
            {prenom ? <>Bonjour, <span>{prenom}.</span></> : 'Bonjour.'}
          </h1>
          {!chargement && <p className="rf-lead">{resume(lignes)}</p>}
        </div>
        <div className="accueil-actions">
          <Link to="/documents/nouveau" className="rf-btn">
            <FilePlus2 size={16} aria-hidden="true" />
            Nouveau document
          </Link>
          {estServicePersonnel() && (
            <Link to="/agents?nouveau=1" className="rf-btn rf-btn-primary">
              <UserPlus size={16} aria-hidden="true" />
              Ajouter un agent
            </Link>
          )}
        </div>
      </header>

      <div className="accueil-grille">
        <section className="point-du-jour" aria-labelledby="point-du-jour-titre">
          <header className="point-du-jour-tete">
            <h2 id="point-du-jour-titre">Le point du jour</h2>
            <p>Ce qui demande votre attention, par ordre d’urgence</p>
          </header>
          {chargement ? (
            <div aria-hidden="true">
              {[0, 1, 2].map((index) => <div key={index} className="point-du-jour-attente" />)}
            </div>
          ) : lignes.length === 0 ? (
            <p className="point-du-jour-vide">Aucune demande en attente, aucun dossier à compléter.</p>
          ) : (
            <ul className="point-du-jour-liste">
              {lignes.map((item) => (
                <li key={item.code || item.label}>
                  <Link to={item.route} className={`point-du-jour-ligne is-${item.groupe.id}`} title={item.label}>
                    <span className="point-du-jour-nombre">{item.count}</span>
                    <span className="point-du-jour-libelle">
                      <strong>{libelleCourt(item)}</strong>
                      {detailCourt(item) && <small>{detailCourt(item)}</small>}
                    </span>
                    <span className="point-du-jour-etiquette">{item.groupe.titre}</span>
                    <ChevronRight className="point-du-jour-fleche" size={16} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {rappels.map((item) => (
            <Link key={item.code} to={item.route} className="point-du-jour-rappel">
              <Palmtree size={16} aria-hidden="true" />
              <span><strong>{item.count}</strong> {item.label.charAt(0).toLowerCase() + item.label.slice(1)}</span>
              <em>Voir la liste</em>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          ))}
        </section>

        <Echeancier agents={agents} />
      </div>
    </section>
  );
}
