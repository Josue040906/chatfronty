import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus2, UserPlus } from 'lucide-react';
import { getAFaire } from '../../api/aFaire';
import { getTodoItems } from '../assistant/assistant-actions';
import { ouvrirPointDuJour } from '../assistant/bandiakam-events';
import { libelleCourt, rangerPointDuJour } from '../../utils/pointDuJour';
import { estServicePersonnel } from '../../utils/session';

const AUJOURDHUI = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** La journée en une phrase : ce qui est à traiter, puis ce qui est à surveiller. */
function resume(groupes) {
  const phrase = (id) => {
    const groupe = groupes.find((g) => g.id === id);
    return groupe ? groupe.items.map((item) => `${item.count} ${libelleCourt(item)}`).slice(0, 2).join(' et ') : '';
  };
  const traiter = phrase('traiter');
  const surveiller = phrase('surveiller');
  if (!traiter && !surveiller) return 'Rien n’attend votre action aujourd’hui.';
  return [traiter && `À traiter : ${traiter}.`, surveiller && `À surveiller : ${surveiller}.`]
    .filter(Boolean).join(' ');
}

/**
 * La bienvenue de l'accueil : la date, « Bonjour », la journée en une phrase et
 * les actions courantes. Le point du jour complet est dans Band'IAkam.
 */
export default function Bienvenue({ prenom }) {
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
      <header className="rf-head accueil-bienvenue">
        <div>
          <p className="rf-eyebrow accueil-date">{AUJOURDHUI.format(new Date())}</p>
          <h1 id="accueil-titre" className="rf-title">
            {prenom ? <>Bonjour, <span>{prenom}.</span></> : 'Bonjour.'}
          </h1>
          {!chargement && (
            <p className="rf-lead">
              {resume(rangerPointDuJour(items).groupes)}
              {items.length > 0 && (
                <button type="button" className="accueil-voir-point" onClick={ouvrirPointDuJour}>
                  Voir le point du jour
                </button>
              )}
            </p>
          )}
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
    </section>
  );
}
