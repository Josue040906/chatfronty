import { useEffect, useMemo, useState } from 'react';
import { classeTypeEmploi } from '../../utils/typeEmploi';
import {
  ArrowUpRight,
  ChartNoAxesColumn,
  ChevronRight,
  Search,
  UserPlus,
  UserRound,
  X,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { demanderBandiakam } from '../../components/assistant/bandiakam-events';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { readPrefill } from '../../utils/bandyPrefill';

import { getAgents, searchAgentIds } from '../../api/agents';
import FiltreTypeGrade from '../../components/agents/FiltreTypeGrade';
import FiltrePresence from '../../components/agents/FiltrePresence';
import { PRESENCES, filtrerPresence } from '../../utils/presenceAgent';
import { TYPES_EMPLOI } from '../../utils/typeEmploi';
import { contientTexte } from '../../utils/structure';
import { Skeleton } from '../../components/ui';
import useMediaQuery from '../../hooks/useMediaQuery';
import useUrlFilter from '../../hooks/useUrlFilter';
import {
  getEmployeePhotoUrl,
  getEmployeeInitials,
} from '../../utils/employee';
import AgentPresence from '../../components/agents/AgentPresence';
import TypeEmploiBadge from '../../components/agents/TypeEmploiBadge';
import PersonPhoto from '../../components/agents/PersonPhoto';
import CreateAgentModal from './CreateAgentModal';
import AfficherPlus, { useAfficherPlus } from '../../components/ui/AfficherPlus';
import { dureeService, finDeService, libelleDuree } from '../../utils/agentFaits';
import { formatJour } from '../../utils/documentCycle';
import { useToast } from '../../components/ui/toastContext';

function formatName(agent) {
  return `${agent.prenom || ''} ${agent.nom || ''}`.trim();
}

const DOSSIER_FILTERS = ['incomplet'];
// Filtre par type d'emploi, porté par l'adresse (/agents?type=Stagiaire).

export default function AgentsPage({ user }) {
  const navigate = useNavigate();
  const showSummary = useMediaQuery('(min-width: 1101px)');
  const canCreateAgent = ['SPERS_AGENT', 'SPERS_CHEF'].includes(user?.role);
  const [agents, setAgents] = useState([]);
  const [search, setSearch] = useState('');
  // « incomplet » : seulement les dossiers que l'API juge incomplets.
  const [dossierFilter, setDossierFilter] = useUrlFilter('dossier', DOSSIER_FILTERS, '');
  // « recherche » : les critères d'un filtrage de Bandy, relancés auprès de l'API.
  const [recherche, setRecherche] = useUrlFilter('recherche', null, '');
  const [typeFilter] = useUrlFilter('type', TYPES_EMPLOI, '');
  // Un grade du type choisi (/agents?type=Fonctionnaire&grade=3C2E).
  const [gradeFilter] = useUrlFilter('grade', null, '');
  // En activité par défaut ; les anciens agents restent au dossier (?presence=partis).
  // Une sélection de Band'IAkam montre tous ses agents, partis compris, sauf choix contraire.
  const [presenceChoisie, setPresenceChoisie] = useUrlFilter('presence', PRESENCES, '');
  const presenceParDefaut = recherche ? 'tous' : 'actifs';
  const presence = presenceChoisie || presenceParDefaut;
  const choisirPresence = (valeur) => setPresenceChoisie(valeur === presenceParDefaut ? '' : valeur);
  const [selection, setSelection] = useState({ recherche: '', ids: null, failed: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  // Le bouton « + » du menu ouvre la création depuis n'importe quel écran : /agents?nouveau=1.
  const [searchParams, setSearchParams] = useSearchParams();
  const creationDemandee = searchParams.get('nouveau') === '1';
  // Une création préparée par Band'IAkam : chaque navigation qui en porte une ouvre la
  // fenêtre préremplie, même si la page Agents était déjà affichée ; fermer l'oublie.
  const location = useLocation();
  const [navigationTraitee, setNavigationTraitee] = useState(null);
  const prefillCreation = navigationTraitee === location.key ? null : readPrefill(location.state);
  const creationOuverte = createOpen || creationDemandee || Boolean(prefillCreation);

  function fermerCreation() {
    setCreateOpen(false);
    setNavigationTraitee(location.key);
    if (creationDemandee) {
      setSearchParams({}, { replace: true });
    }
  }
  const toast = useToast();
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function loadAgents() {
      setLoading(true);
      setError('');

      try {
        const result = await getAgents();

        if (!cancelled) {
          setAgents(result);
        }
      } catch (err) {
        console.error(err);

        if (!cancelled) {
          setError(
            'Impossible de charger la liste des agents.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadAgents();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!recherche) {
      return undefined;
    }
    let cancelled = false;
    searchAgentIds(recherche)
      .then((ids) => !cancelled && setSelection({ recherche, ids: new Set(ids), failed: false }))
      .catch(() => !cancelled && setSelection({ recherche, ids: new Set(), failed: true }));
    return () => {
      cancelled = true;
    };
  }, [recherche]);

  const selectionReady = !recherche || selection.recherche === recherche;
  const selectedIds = recherche && selectionReady ? selection.ids : null;

  const agentsPresents = useMemo(() => filtrerPresence(agents, presence), [agents, presence]);
  const incompleteCount = useMemo(
    () => agentsPresents.filter((agent) => agent.dossier_complet === false).length,
    [agentsPresents]
  );

  const filteredAgents = useMemo(() => {
    const listedAgents = agentsPresents
      .filter((agent) => !selectedIds || selectedIds.has(String(agent.id)))
      .filter((agent) => dossierFilter !== 'incomplet' || agent.dossier_complet === false)
      .filter((agent) => !typeFilter || agent.type_emploi === typeFilter)
      .filter((agent) => !gradeFilter || agent.grade_code === gradeFilter);

    return listedAgents.filter((agent) => contientTexte([
      agent.matricule,
      agent.nom,
      agent.prenom,
      agent.poste,
      agent.code_service,
      agent.service,
      agent.code_division,
      agent.division,
      agent.direction,
    ], search));
  }, [agentsPresents, dossierFilter, gradeFilter, search, selectedIds, typeFilter]);
  const pagination = useAfficherPlus(filteredAgents);

  // Recherche, dossier ou sélection de Bandy : un clic ramène à la liste complète.
  const filtered = Boolean(search.trim() || dossierFilter || recherche || typeFilter || gradeFilter || presenceChoisie);
  // Le type et le grade changent ensemble, en une seule mise à jour de l'adresse.
  function choisirTypeGrade({ type, grade }) {
    setSearchParams((courants) => {
      const suivants = new URLSearchParams(courants);
      if (type) suivants.set('type', type); else suivants.delete('type');
      if (grade) suivants.set('grade', grade); else suivants.delete('grade');
      return suivants;
    }, { replace: true });
  }

  function resetFilters() {
    setSearch('');
    // Une seule navigation retire tous les filtres de l'adresse (dossier, recherche).
    navigate({ search: '' }, { replace: true });
  }

  const selectedAgent = filteredAgents.find(
    (agent) => String(agent.id) === String(selectedId)
  );

  async function handleAgentCreated(feedback) {
    fermerCreation();
    if (feedback?.tone === 'success') toast.succes(feedback.message);
    else toast.erreur(feedback?.message);

    try {
      const result = await getAgents();
      setAgents(result);
    } catch (refreshError) {
      console.error('Agent créé, mais impossible d’actualiser la liste.', refreshError);
      toast.erreur(`${feedback.message} La liste n’a pas pu être actualisée.`);
    }
  }

  function openProfile(agent) {
    navigate(`/agents/${agent.id}`);
  }

  function openCareer(agent) {
    navigate(`/carrieres/${agent.id}/analyse`);
  }

  // Sur grand écran, un clic sélectionne l'agent (résumé à droite) et un
  // double clic ou « Voir le profil » ouvre sa fiche. Sur petit écran, il
  // n'y a pas de volet : un clic ouvre directement la fiche, comme avant.
  function activate(agent) {
    if (showSummary) {
      setSelectedId(agent.id);
    } else {
      openProfile(agent);
    }
  }

  if (loading || !selectionReady) {
    return (
      <div className="rf-page agents-screen" role="status" aria-busy="true">
        <span className="ui-visually-hidden">Chargement des agents...</span>
        <div className="rf-list" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((index) => (
            <Skeleton key={index} width="100%" height={74} radius="24px" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rf-page agents-screen">
        <header className="rf-head">
          <div>
            <p className="rf-eyebrow">Personnel</p>
            <h1 className="rf-title">Agents</h1>
          </div>
        </header>
        <div className="rf-card agents-empty" role="alert">
          <h2>Chargement impossible</h2>
          <p>{error}</p>
          <button
            type="button"
            className="rf-btn rf-btn-primary"
            onClick={() => window.location.reload()}
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  const enActivite = agents.filter((agent) => !agent.date_depart && !agent.date_retraite).length;

  return (
    <div className="rf-page agents-screen">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Personnel</p>
          <h1 className="rf-title">Agents</h1>
          <p className="rf-lead">
            {agents.length} dossier{agents.length > 1 ? 's' : ''}, dont {enActivite} en activité.
          </p>
        </div>

        {canCreateAgent && (
          <button
            type="button"
            className="rf-btn rf-btn-primary"
            onClick={() => {
              setCreateOpen(true);
            }}
          >
            <UserPlus size={18} />
            Ajouter un agent
          </button>
        )}
      </header>

      {recherche && selection.failed && (
        <p className="rf-error" role="alert">
          La sélection de Band’IAkam n’a pas pu être relancée. Retirez-la pour revoir tous les agents.
        </p>
      )}


      <div className="rf-toolbar agents-outils">
        <label className="rf-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher par nom, matricule, poste, division ou service..."
            aria-label="Rechercher un agent"
          />
        </label>
        <FiltrePresence agents={agents} presence={presence} onChange={choisirPresence} />
        <div className="rf-chips" role="group" aria-label="Dossiers">
          <button
            type="button"
            className="rf-chip"
            aria-pressed={dossierFilter === ''}
            onClick={() => setDossierFilter('')}
          >
            Tous les dossiers
            <span>{agentsPresents.length}</span>
          </button>
          <button
            type="button"
            className="rf-chip"
            aria-pressed={dossierFilter === 'incomplet'}
            onClick={() => setDossierFilter('incomplet')}
          >
            Dossiers incomplets
            <span>{incompleteCount}</span>
          </button>
        </div>
        <FiltreTypeGrade
          agents={agentsPresents}
          type={typeFilter}
          grade={gradeFilter}
          onChange={choisirTypeGrade}
        />
        {recherche && (
          <button
            type="button"
            className="rf-chip"
            aria-pressed="true"
            title="Retirer la sélection de Band’IAkam"
            onClick={() => setRecherche('')}
          >
            Sélection de Band’IAkam
            <span>{selectedIds?.size ?? 0}</span>
            <X size={14} aria-hidden="true" />
          </button>
        )}
        <span className="ui-visually-hidden" aria-live="polite">{filteredAgents.length} agents affichés</span>
        {filtered && (
          <button type="button" className="rf-btn agents-reset" onClick={resetFilters}>
            Réinitialiser
          </button>
        )}
      </div>

      <div className="agents-layout">
        <section aria-label="Liste des agents" className="agents-main">
          {filteredAgents.length === 0 ? (
            <div className="rf-card agents-empty">
              <h2>Aucun agent trouvé</h2>
              <p>Aucun agent ne correspond à votre recherche.</p>
              {filtered && (
                <button type="button" className="rf-btn" onClick={resetFilters}>
                  Revoir tous les agents
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="agents-columns" aria-hidden="true">
                <span>Agent</span>
                <span>Poste et affectation</span>
                <span>Embauche</span>
                <span />
              </div>

              <div className="rf-list">
                {pagination.visibles.map((agent, index) => {
                  const isSelected = selectedAgent?.id === agent.id;
                  const photoUrl = getEmployeePhotoUrl(agent.photo);

                  return (
                    <div
                      key={agent.id}
                      role="button"
                      tabIndex={0}
                      className={`rf-row agents-row${isSelected ? ' is-selected' : ''}`}
                      aria-current={isSelected ? 'true' : undefined}
                      onClick={() => activate(agent)}
                      onDoubleClick={() => openProfile(agent)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          openProfile(agent);
                        } else if (event.key === ' ') {
                          event.preventDefault();
                          activate(agent);
                        }
                      }}
                    >
                      <span className="agents-row-person">
                        <span className={`rf-avatar rf-avatar-lg rf-avatar-tone-${index % 5} avatar-type ${classeTypeEmploi(agent.type_emploi)}`}>
                          <PersonPhoto
                            src={photoUrl}
                            alt={`Photo de ${formatName(agent)}`}
                            initials={getEmployeeInitials(agent)}
                          />
                        </span>
                        <span className="agents-row-identite">
                          <strong>{formatName(agent)}</strong>
                          <span className="agents-row-badges">
                            <span className="rf-mono">{agent.matricule || '—'}</span>
                            <TypeEmploiBadge type={agent.type_emploi} />
                            <AgentPresence agent={agent} />
                          </span>
                        </span>
                      </span>
                      <span className="agents-row-poste">
                        <strong>{agent.poste || 'Poste non renseigné'}</strong>
                        <small>{agent.division || agent.service || '—'}</small>
                      </span>
                      <span className="rf-mono agents-row-date">{formatJour(agent.date_embauche)}</span>
                      <ChevronRight className="agents-row-fleche" size={16} aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
              <AfficherPlus pagination={pagination} libelle="agents" />
            </>
          )}
        </section>

        {showSummary ? (
          <aside
            className="rf-card rf-aside agents-aside"
            aria-label="Résumé de l'agent"
          >
            {selectedAgent ? (
              <div key={selectedAgent.id} className="agents-aside-body">
                <div className="agents-aside-tete">
                <button type="button" className="agents-aside-fermer" aria-label="Fermer le résumé" onClick={() => setSelectedId(null)}>
                  <X size={16} />
                </button>
                <div className={`agents-aside-avatar avatar-type ${classeTypeEmploi(selectedAgent.type_emploi)}`}>
                  <PersonPhoto
                    src={getEmployeePhotoUrl(selectedAgent.photo)}
                    alt={`Photo de ${formatName(selectedAgent)}`}
                    initials={getEmployeeInitials(selectedAgent)}
                  />
                </div>
                <h2>{formatName(selectedAgent)}</h2>
                <p className="agents-aside-matricule">
                  <TypeEmploiBadge type={selectedAgent.type_emploi} />
                  <span className="rf-mono">{selectedAgent.matricule || '—'}</span>
                </p>
                </div>
                <dl className="rf-dl agents-aside-list">
                  <div>
                    <dt>Poste</dt>
                    <dd>{selectedAgent.poste || '—'}</dd>
                  </div>
                  <div>
                    <dt>Division</dt>
                    <dd>{selectedAgent.division || '—'}</dd>
                  </div>
                  <div>
                    <dt>Service</dt>
                    <dd>{selectedAgent.service || '—'}</dd>
                  </div>
                  <div>
                    <dt>Embauche</dt>
                    <dd>{formatJour(selectedAgent.date_embauche)}</dd>
                  </div>
                  <div>
                    <dt>Ancienneté</dt>
                    <dd>{libelleDuree(dureeService(selectedAgent.date_embauche, finDeService(selectedAgent))) || '—'}</dd>
                  </div>
                </dl>
                <div className="agents-aside-actions">
                  <button
                    type="button"
                    className="rf-btn rf-btn-primary"
                    onClick={() => openProfile(selectedAgent)}
                  >
                    <ArrowUpRight size={16} aria-hidden="true" />
                    Ouvrir le dossier
                  </button>
                  <button
                    type="button"
                    className="rf-btn"
                    onClick={() => openCareer(selectedAgent)}
                  >
                    <ChartNoAxesColumn size={16} aria-hidden="true" />
                    Analyser la carrière
                  </button>
                  <button type="button" className="agents-aside-bandiakam"
                    onClick={() => demanderBandiakam(`Présente-moi la situation de ${formatName(selectedAgent)}.`)}>
                    <Sparkles size={16} aria-hidden="true" />
                    Demander à Band’IAkam à propos de {selectedAgent.prenom || 'cet agent'}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="agents-aside-empty">
                <UserRound size={24} aria-hidden="true" />
                <p>Sélectionnez un agent pour voir son résumé.</p>
              </div>
            )}
          </aside>
        ) : null}
      </div>

      {creationOuverte && canCreateAgent && (
        <CreateAgentModal
          key={prefillCreation ? location.key : 'creation'}
          prefill={prefillCreation}
          acteurId={user?.userId}
          onClose={fermerCreation}
          onCreated={handleAgentCreated}
        />
      )}
    </div>
  );
}
