import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getActivitesUtilisateur } from '../../api/activite';
import JournalActivites from './JournalActivites';
import { nomDuCompte } from '../../utils/activites';
import { nommerPage } from '../../utils/filAriane';

/** Les activités d'un compte, jour par jour (vue du chef). */
export default function ActivitesUtilisateurPage() {
  const { utilisateurId } = useParams();
  const [etat, setEtat] = useState({ id: null, compte: null, error: '' });

  useEffect(() => {
    let annule = false;
    getActivitesUtilisateur(utilisateurId)
      .then((compte) => !annule && setEtat({ id: utilisateurId, compte, error: '' }))
      .catch((e) => !annule && setEtat({ id: utilisateurId, compte: null, error: e.message || 'Impossible de charger les activités.' }));
    return () => {
      annule = true;
    };
  }, [utilisateurId]);

  const loading = etat.id !== utilisateurId;
  const compte = loading ? null : etat.compte;
  const activites = Array.isArray(compte?.activites) ? compte.activites : [];
  const chemin = useLocation().pathname;
  const nom = compte ? nomDuCompte(compte) : '';
  // Le dernier maillon du fil d'Ariane porte le nom du compte.
  useEffect(() => { if (nom) nommerPage(chemin, nom); }, [chemin, nom]);

  return (
    <section className="activities-page rf-page">
      <header className="rf-head">
        <div>
          <Link to="/activites" className="activites-retour">
            <ArrowLeft size={15} aria-hidden="true" /> Activités des agents
          </Link>
          <h1 className="rf-title">{compte ? nomDuCompte(compte) : loading ? 'Chargement…' : 'Activités'}</h1>
          <p className="rf-lead">
            {compte
              ? `${activites.length} activité${activites.length > 1 ? 's' : ''}, jour par jour.${compte.matricule ? ` Matricule ${compte.matricule}.` : ''}`
              : 'Ce que ce compte a fait dans SYGPERS, jour par jour.'}
          </p>
        </div>
        {compte?.employe_id && (
          <Link to={`/agents/${compte.employe_id}`} className="rf-btn">Voir le dossier</Link>
        )}
      </header>

      <JournalActivites
        activites={activites}
        loading={loading}
        error={loading ? '' : etat.error}
        texteVide="Ce compte n’a encore rien fait dans SYGPERS."
      />
    </section>
  );
}
