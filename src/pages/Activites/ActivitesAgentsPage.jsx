import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Users } from 'lucide-react';
import PersonPhoto from '../../components/agents/PersonPhoto';
import { getUtilisateursEtActivite } from '../../api/activite';
import { getEmployeeInitials, getEmployeePhotoUrl } from '../../utils/employee';
import { formaterDateHeure, nomDuCompte } from '../../utils/activites';

const ROLES = { SPERS_CHEF: 'Chef du Service du Personnel', SPERS_AGENT: 'Agent du Service du Personnel' };

function derniereActivite(compte) {
  if (!compte.derniere_activite) return 'Aucune activité';
  const { date, heure } = formaterDateHeure(compte.derniere_activite);
  return `Dernière : ${date.charAt(0).toLowerCase()}${date.slice(1)}, ${heure}`;
}

/**
 * Activités des agents (chef du Service du Personnel) : une petite carte par
 * compte, qui mène à la liste de ses activités.
 */
export default function ActivitesAgentsPage({ user }) {
  const [comptes, setComptes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let annule = false;
    getUtilisateursEtActivite()
      .then((resultat) => !annule && setComptes(resultat))
      .catch((e) => !annule && setError(e.message || 'Impossible de charger les comptes.'))
      .finally(() => !annule && setLoading(false));
    return () => {
      annule = true;
    };
  }, []);

  return (
    <section className="activities-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Administration</p>
          <h1 className="rf-title">Activités des agents</h1>
          <p className="rf-lead">Choisissez un compte pour voir ce qu’il a fait dans SYGPERS, jour par jour.</p>
        </div>
      </header>

      {loading ? (
        <div className="activites-comptes" aria-busy="true" aria-label="Chargement des comptes">
          {[1, 2, 3, 4].map((n) => <div className="activites-compte activites-compte-attente" key={n} aria-hidden="true" />)}
        </div>
      ) : error ? (
        <div className="activities-state activities-state-error" role="alert">
          <div className="activities-state-icon"><AlertCircle size={22} /></div>
          <h3>Impossible de charger les comptes</h3>
          <p>{error}</p>
        </div>
      ) : comptes.length === 0 ? (
        <div className="activities-state">
          <div className="activities-state-icon"><Users size={22} /></div>
          <h3>Aucun compte</h3>
          <p>Les comptes approuvés apparaîtront ici.</p>
        </div>
      ) : (
        <ul className="activites-comptes">
          {comptes.map((compte) => {
            const nom = nomDuCompte(compte);
            const estMoi = Number(compte.utilisateur_id) === Number(user?.userId);
            const nombre = Number(compte.nombre_activites) || 0;
            return (
              <li key={compte.utilisateur_id}>
                <Link
                  to={`/activites/${compte.utilisateur_id}`}
                  className={`activites-compte rf-card${compte.statut_compte !== 'ACTIF' ? ' is-inactif' : ''}`}
                >
                  <span className="activites-compte-photo">
                    <PersonPhoto
                      src={getEmployeePhotoUrl(compte.photo)}
                      alt=""
                      initials={getEmployeeInitials(compte) || nom.charAt(0).toUpperCase()}
                    />
                  </span>
                  <strong>{nom}{estMoi && <small> (vous)</small>}</strong>
                  <span className="activites-compte-role">{ROLES[compte.role] || compte.role}</span>
                  <span className="activites-compte-nombre">
                    {nombre === 0 ? 'Aucune activité' : `${nombre} activité${nombre > 1 ? 's' : ''}`}
                  </span>
                  {nombre > 0 && <span className="activites-compte-date">{derniereActivite(compte)}</span>}
                  {compte.statut_compte !== 'ACTIF' && <span className="activites-compte-statut">Compte {String(compte.statut_compte || '').toLowerCase().replace('_', ' ')}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
