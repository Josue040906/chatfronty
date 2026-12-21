import LienAgent from '../../components/agents/LienAgent';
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
import { decouperDescription, formaterDateHeure } from '../../utils/activites';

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

/**
 * Le journal des activités, jour par jour : utilisé pour « Mes activités » et
 * pour les activités d'un utilisateur (vue du chef).
 */
export default function JournalActivites({
  activites,
  loading,
  error,
  titreErreur = 'Impossible de charger les activités',
  texteVide = 'Les actions effectuées dans SYGPERS apparaîtront ici.',
}) {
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
          <h3>{titreErreur}</h3>
          <p>{error}</p>
        </div>
      ) : activites.length === 0 ? (
        <div className="activities-state">
          <div className="activities-state-icon">
            <History size={22} />
          </div>
          <h3>Pas encore d’activité</h3>
          <p>{texteVide}</p>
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
  );
}
