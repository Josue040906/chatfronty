import LienAgent from '../../components/agents/LienAgent';
import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronRight,
  FileOutput,
  History,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import AfficherPlus, { useAfficherPlus } from '../../components/ui/AfficherPlus';
import { getActivites } from '../../api/activite';
import { decouperDescription } from '../../utils/activites';

const TYPE_ACTIONS = {
  CREATION: 'Création',
  MODIFICATION: 'Modification',
  SUPPRESSION: 'Suppression',
  VALIDATION: 'Validation',
  REFUS: 'Refus',
  GENERATION: 'Génération',
  TELEVERSEMENT: 'Téléversement',
};

const TYPE_ICONS = {
  CREATION: Plus,
  MODIFICATION: Pencil,
  SUPPRESSION: Trash2,
  VALIDATION: Check,
  REFUS: X,
  GENERATION: FileOutput,
  TELEVERSEMENT: Upload,
};

const JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const JOUR_ANNEE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** « Aujourd’hui », « Hier », sinon le jour écrit en toutes lettres. */
function nommerJour(date) {
  const maintenant = new Date();
  const hier = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() - 1);
  if (date.toDateString() === maintenant.toDateString()) return 'Aujourd’hui';
  if (date.toDateString() === hier.toDateString()) return 'Hier';
  return (date.getFullYear() === maintenant.getFullYear() ? JOUR : JOUR_ANNEE).format(date);
}

function formaterDateHeure(valeur) {
  const date = new Date(valeur || NaN);
  if (Number.isNaN(date.getTime())) return { date: 'Date inconnue', heure: '—' };
  return {
    date: nommerJour(date),
    heure: date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
  };
}

export default function MesActivitesPage() {
  const [activites, setActivites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function chargerActivites() {
      try {
        const resultat = await getActivites();
        if (!cancelled) {
          setActivites(resultat);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message || 'Impossible de charger les activités.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    chargerActivites();
    return () => {
      cancelled = true;
    };
  }, []);

  // Regroupement par jour (présentation uniquement) : l'ordre reçu est conservé.
  // Les 40 plus récentes, puis 40 de plus à la demande.
  const pagination = useAfficherPlus(activites, 40);
  const jours = [];
  pagination.visibles.forEach((activite) => {
    const { date } = formaterDateHeure(activite.dateHeure);
    const dernier = jours[jours.length - 1];
    if (dernier && dernier.date === date) {
      dernier.items.push(activite);
    } else {
      jours.push({ date, items: [activite] });
    }
  });

  return (
    <section className="activities-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Votre espace</p>
          <h1 className="rf-title">Mes activités</h1>
          <p className="rf-lead">Ce que vous avez fait dans SYGPERS, jour par jour.</p>
        </div>
      </header>

      <div className="journal">
        {loading ? (
          <div
            className="activities-list activities-loading-list"
            aria-label="Chargement des activités"
            aria-busy="true"
          >
            {[1, 2, 3].map((item) => (
              <div className="activity-skeleton" key={item} aria-hidden="true">
                <span className="activity-skeleton-icon" />
                <span className="activity-skeleton-content">
                  <span />
                  <span />
                </span>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="activities-state activities-state-error" role="alert">
            <div className="activities-state-icon">
              <AlertCircle size={22} />
            </div>
            <h3>Impossible de charger vos activités</h3>
            <p>{error}</p>
          </div>
        ) : activites.length === 0 ? (
          <div className="activities-state">
            <div className="activities-state-icon">
              <History size={22} />
            </div>
            <h3>Pas encore d’activité</h3>
            <p>
              Les actions que vous effectuerez dans SYGPERS apparaîtront ici.
            </p>
          </div>
        ) : (
          <div aria-live="polite">
            {jours.map((jour) => (
              <section className="journal-jour" key={jour.date}>
                <h2 className="rf-eyebrow">{jour.date}</h2>
                {jour.items.map((activite) => {
                  const { heure } = formaterDateHeure(activite.dateHeure);
                  const type = activite.typeAction || '';
                  const Icon = TYPE_ICONS[type] || History;
                  const agent = [activite.employePrenom, activite.employeNom].filter(Boolean).join(' ');
                  return (
                    <article className="journal-ligne" key={activite.id}>
                      <time dateTime={activite.dateHeure || undefined}>{heure}</time>
                      <span className="tableau-icone" title={TYPE_ACTIONS[type] || 'Activité'}><Icon size={17} aria-hidden="true" /></span>
                      <div>
                        {(() => {
                          const { titre, detail } = decouperDescription(activite.description);
                          return (
                            <>
                              <h3>{titre}</h3>
                              {detail && <p className="journal-detail">{detail}</p>}
                            </>
                          );
                        })()}
                        <p>
                          {TYPE_ACTIONS[type] || type || 'Activité'}
                          {activite.employeId && agent && <> · <LienAgent id={activite.employeId} nom={agent} variante="texte" /></>}
                        </p>
                      </div>
                      {activite.employeId && (
                        <Link to={`/agents/${activite.employeId}`} aria-label={`Ouvrir le dossier de ${agent || 'cet agent'}`}>
                          <ChevronRight size={16} aria-hidden="true" />
                        </Link>
                      )}
                    </article>
                  );
                })}
              </section>
            ))}
            <AfficherPlus pagination={pagination} pas={40} libelle="activités" />
          </div>
        )}
      </div>
    </section>
  );
}
