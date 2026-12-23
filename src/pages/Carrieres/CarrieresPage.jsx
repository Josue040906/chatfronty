import { useEffect, useMemo, useState } from 'react';
import { classeTypeEmploi } from '../../utils/typeEmploi';
import {
  ArrowRight,
  Search,
  UserRound,
} from 'lucide-react';
import { Link } from 'react-router-dom';

import { getAgents } from '../../api/agents';
import FiltreTypeGrade from '../../components/agents/FiltreTypeGrade';
import FiltrePresence from '../../components/agents/FiltrePresence';
import useUrlFilter from '../../hooks/useUrlFilter';
import { PRESENCES, filtrerPresence } from '../../utils/presenceAgent';
import { contientTexte } from '../../utils/structure';
import PersonPhoto from '../../components/agents/PersonPhoto';
import {
  getEmployeePhotoUrl,
  getEmployeeInitials,
} from '../../utils/employee';
import AfficherPlus, { useAfficherPlus } from '../../components/ui/AfficherPlus';
import AgentPresence from '../../components/agents/AgentPresence';

/** L'ancienneté dans le grade actuel : mois passés, sur la durée exigée par le parcours. */
function progression(agent) {
  if (!agent.grade_depuis) return null;
  const debut = new Date(`${String(agent.grade_depuis).slice(0, 10)}T00:00:00`);
  if (Number.isNaN(debut.getTime())) return null;
  const jour = new Date();
  const mois = Math.max(0, (jour.getFullYear() - debut.getFullYear()) * 12 + jour.getMonth() - debut.getMonth()
    - (jour.getDate() < debut.getDate() ? 1 : 0));
  const total = Number(agent.grade_duree_min) * 12;
  if (!(total > 0)) return { mois, total: null };
  const reste = Math.max(0, total - mois);
  return { mois: Math.min(mois, total), total, reste, etat: reste === 0 ? 'prete' : reste <= 3 ? 'proche' : 'encours' };
}

function Anciennete({ agent }) {
  const suivi = progression(agent);
  if (!suivi) return <span className="carrieres-anciennete is-vide">Non renseignée</span>;
  if (!suivi.total) {
    return <span className="carrieres-anciennete is-vide">{suivi.mois} mois · dernier grade du parcours</span>;
  }
  return (
    <span className={`carrieres-anciennete is-${suivi.etat}`}>
      <span><strong>{suivi.reste === 0 ? 'Condition remplie' : `${suivi.reste} mois restants`}</strong><small>{suivi.mois}/{suivi.total}</small></span>
      <i aria-hidden="true"><b style={{ width: `${(suivi.mois / suivi.total) * 100}%` }} /></i>
    </span>
  );
}

export default function CarrieresPage() {
  const [agents, setAgents] = useState([]);
  const [search, setSearch] = useState('');
  const [filtre, setFiltre] = useState({ type: '', grade: '' });
  // En activité par défaut ; la carrière des anciens agents reste consultable (?presence=partis).
  const [presenceChoisie, setPresenceChoisie] = useUrlFilter('presence', PRESENCES, '');
  const presence = presenceChoisie || 'actifs';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadAgents() {
      try {
        setLoading(true);
        setError('');

        const result = await getAgents();

        setAgents(result);
      } catch (err) {
        console.error(err);

        setError(
          'Impossible de charger les agents pour le module Carrières.'
        );
      } finally {
        setLoading(false);
      }
    }

    loadAgents();
  }, []);

  const agentsPresents = useMemo(() => filtrerPresence(agents, presence), [agents, presence]);
  const filteredAgents = useMemo(() => agentsPresents
    .filter((agent) => !filtre.type || agent.type_emploi === filtre.type)
    .filter((agent) => !filtre.grade || agent.grade_code === filtre.grade)
    .filter((agent) => contientTexte([
      agent.matricule,
      agent.nom,
      agent.prenom,
      agent.poste,
      agent.division,
      agent.code_division,
      agent.service,
      agent.code_service,
      agent.direction,
    ], search)), [agentsPresents, search, filtre]);
  const pagination = useAfficherPlus(filteredAgents, 24);

  if (loading) {
    return (
      <section className="page-section">
        <div className="page-loading">
          Chargement des carrières...
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="page-section">
        <div className="page-error">
          {error}
        </div>
      </section>
    );
  }

  return (
    <section className="page-section carrieres-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Personnel</p>
          <h1 className="rf-title">Carrières</h1>
          <p className="rf-lead">
            Grade, indice et ancienneté dans l’échelon de chaque agent.
          </p>
        </div>
      </header>

      <div className="rf-toolbar carrieres-outils">
        <label className="rf-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Rechercher un agent, un matricule, un poste, une division…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Rechercher un agent"
          />
        </label>
        <FiltrePresence agents={agents} presence={presence}
          onChange={(valeur) => setPresenceChoisie(valeur === 'actifs' ? '' : valeur)} />
        <button type="button" className="rf-chip" aria-pressed={!filtre.type} onClick={() => setFiltre({ type: '', grade: '' })}>
          Tous les types <span>{agentsPresents.length}</span>
        </button>
        <FiltreTypeGrade agents={agentsPresents} type={filtre.type} grade={filtre.grade} onChange={setFiltre} />
      </div>

      {filteredAgents.length === 0 ? (
        <div className="carrieres-empty rf-card">
          <UserRound size={28} />
          <strong>Aucun agent trouvé</strong>
          <span>Modifiez votre recherche pour retrouver un agent.</span>
        </div>
      ) : (
        <div className="rf-list tableau carrieres-tableau">
          <div className="tableau-tete" aria-hidden="true">
            <span />
            <span>Agent</span>
            <span>Grade</span>
            <span className="est-nombre">Indice</span>
            <span>Ancienneté</span>
            <span />
          </div>
          {pagination.visibles.map((agent) => (
            <Link className="tableau-ligne" key={agent.id} to={`/carrieres/${agent.id}/analyse`}>
              <span className={`rf-avatar avatar-type ${classeTypeEmploi(agent.type_emploi)}`}>
                <PersonPhoto
                  src={getEmployeePhotoUrl(agent.photo)}
                  alt=""
                  initials={getEmployeeInitials(agent)}
                />
              </span>
              <span className="tableau-textes">
                <strong>{`${agent.prenom || ''} ${agent.nom || ''}`.trim()}</strong>
                <small>{agent.poste || 'Poste non renseigné'}</small>
                <AgentPresence agent={agent} />
              </span>
              <span className="carrieres-grade">{(agent.grade_libelle || 'Non renseigné').replace(/échelon$/, 'éch.')}</span>
              <span className="rf-mono carrieres-indice">{agent.indice ?? '—'}</span>
              <Anciennete agent={agent} />
              <span className="tableau-action">Analyser <ArrowRight size={14} aria-hidden="true" /></span>
            </Link>
          ))}
        </div>
      )}
      {filteredAgents.length > 0 && (
        <AfficherPlus pagination={pagination} pas={24} libelle="agents" />
      )}
    </section>
  );
}
