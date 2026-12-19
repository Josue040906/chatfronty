import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { getDocumentRequests, getDocumentTypes } from '../../api/documents';
import { prochainesDates } from '../../utils/echeancier';

const MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'short', timeZone: 'UTC' });

/** Les prochaines dates d'effet des demandes : acceptées (point plein) ou sans réponse (point creux). */
export default function Echeancier({ agents }) {
  const [etat, setEtat] = useState({ chargement: true, erreur: false, demandes: [], types: [] });

  useEffect(() => {
    let annule = false;
    Promise.all([getDocumentRequests(), getDocumentTypes()])
      .then(([demandes, types]) => {
        if (!annule) setEtat({ chargement: false, erreur: false, demandes, types });
      })
      .catch(() => { if (!annule) setEtat({ chargement: false, erreur: true, demandes: [], types: [] }); });
    return () => { annule = true; };
  }, []);

  const dates = prochainesDates(etat.demandes, etat.types, agents);

  return (
    <section className="echeancier" aria-labelledby="echeancier-titre">
      <p className="rf-eyebrow">Échéancier</p>
      <h2 id="echeancier-titre">Les prochaines dates</h2>
      {dates.length > 0 ? (
        <ol>
          {dates.map((item) => {
            const date = new Date(`${item.date}T00:00:00Z`);
            return (
              <li key={item.id} className={item.acceptee ? 'is-acceptee' : undefined}>
                <time dateTime={item.date}>
                  <strong>{date.getUTCDate()}</strong>
                  <span>{MOIS.format(date)}</span>
                </time>
                <i aria-hidden="true" />
                <Link to={`/documents?document=${encodeURIComponent(item.id)}`}>
                  <strong>{item.agent}</strong>
                  <span>{item.type} · {item.acceptee ? 'acceptée' : 'sans réponse'}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="echeancier-vide">
          {etat.chargement ? 'Chargement…'
            : etat.erreur ? 'Les dates n’ont pas pu être chargées.'
              : 'Aucune demande en cours n’a de date d’effet à venir.'}
        </p>
      )}
      <Link to="/documents" className="echeancier-lien">
        Voir les demandes
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}
