import { useEffect, useState } from 'react';
import { getActivites } from '../../api/activite';
import JournalActivites from './JournalActivites';

export default function MesActivitesPage() {
  const [activites, setActivites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    getActivites()
      .then((resultat) => !cancelled && setActivites(resultat))
      .catch((loadError) => !cancelled && setError(loadError.message || 'Impossible de charger les activités.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="activities-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Votre espace</p>
          <h1 className="rf-title">Mes activités</h1>
          <p className="rf-lead">Ce que vous avez fait dans SYGPERS, jour par jour.</p>
        </div>
      </header>

      <JournalActivites
        activites={activites}
        loading={loading}
        error={error}
        titreErreur="Impossible de charger vos activités"
        texteVide="Les actions que vous effectuerez dans SYGPERS apparaîtront ici."
      />
    </section>
  );
}
