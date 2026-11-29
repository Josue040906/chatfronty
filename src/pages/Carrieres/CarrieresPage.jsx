import LienAgent from '../../components/agents/LienAgent';
import { useEffect, useMemo, useState } from 'react';
import { classeTypeEmploi } from '../../utils/typeEmploi';
import {
  ArrowRight,
  CalendarDays,
  Search,
  UserRound,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { getAgents } from '../../api/agents';
import FiltreTypeGrade from '../../components/agents/FiltreTypeGrade';
import { contientTexte } from '../../utils/structure';
import PersonPhoto from '../../components/agents/PersonPhoto';
import {
  getEmployeePhotoUrl,
  getEmployeeInitials,
} from '../../utils/employee';
import AfficherPlus, { useAfficherPlus } from '../../components/ui/AfficherPlus';
import AgentPresence from '../../components/agents/AgentPresence';
import TypeEmploiBadge from '../../components/agents/TypeEmploiBadge';

const MONTHS = [
  'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin',
  'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
];
const AVATAR_TONES = ['gold', 'green', 'blue', 'red', 'sand'];

function formatDate(value) {
  if (!value) {
    return '—';
  }

  const datePart = String(value).split('T')[0];

  const [year, month, day] = datePart.split('-');

  if (!year || !month || !day || !MONTHS[Number(month) - 1]) {
    return '—';
  }

  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
}


/** « 13 ans », « 8 mois » : le temps passé depuis l'embauche. */
function anciennete(date) {
  if (!date) return '—';
  const debut = new Date(date);
  const maintenant = new Date();
  const mois = (maintenant.getFullYear() - debut.getFullYear()) * 12 + maintenant.getMonth() - debut.getMonth();
  if (mois < 12) return `${Math.max(mois, 0)} mois`;
  const ans = Math.floor(mois / 12);
  return `${ans} an${ans > 1 ? 's' : ''}`;
}

export default function CarrieresPage() {
  const navigate = useNavigate();

  const [agents, setAgents] = useState([]);
  const [search, setSearch] = useState('');
  const [filtre, setFiltre] = useState({ type: '', grade: '' });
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

  const filteredAgents = useMemo(() => agents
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
    ], search)), [agents, search, filtre]);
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
          <p className="rf-eyebrow">Suivi administratif</p>
          <h1 className="rf-title">Carrières</h1>
          <p className="rf-lead">
            Consultez la situation de carrière et l'évolution
            professionnelle des agents.
          </p>
        </div>
        <span className="carrieres-total">
          <strong>{agents.length}</strong> agents suivis
        </span>
      </header>

      <div className="carrieres-toolbar">
        <label className="rf-search carrieres-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="text"
            placeholder="Rechercher un agent, un matricule, un poste, une division..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Rechercher un agent"
          />
          {search && (
            <button
              type="button"
              className="carrieres-clear"
              onClick={() => setSearch('')}
              aria-label="Effacer la recherche"
            >
              ×
            </button>
          )}
        </label>
        <FiltreTypeGrade agents={agents} type={filtre.type} grade={filtre.grade} onChange={setFiltre} />
        <span className="carrieres-result-count">
          {filteredAgents.length} résultat
          {filteredAgents.length > 1 ? 's' : ''}
        </span>
      </div>

      {filteredAgents.length === 0 ? (
        <div className="carrieres-empty rf-card">
          <UserRound size={28} />
          <strong>Aucun agent trouvé</strong>
          <span>Modifiez votre recherche pour retrouver un agent.</span>
        </div>
      ) : (
        <div className="carrieres-grid">
          {pagination.visibles.map((agent, index) => (
            <article className="rf-card career-agent-card" key={agent.id}>
              <div className="career-agent-card-top">
                <span className={`career-agent-avatar tone-${AVATAR_TONES[index % AVATAR_TONES.length]} avatar-type ${classeTypeEmploi(agent.type_emploi)}`}>
                  <PersonPhoto
                    src={getEmployeePhotoUrl(agent.photo)}
                    alt={`${agent.prenom || ''} ${agent.nom || ''}`.trim()}
                    initials={getEmployeeInitials(agent)}
                  />
                </span>
                <div className="career-agent-identity">
                  <h2><LienAgent id={agent.id} nom={`${agent.prenom || ''} ${agent.nom || ''}`.trim()} photo={agent.photo} variante="texte" /></h2>
                  <span>{agent.matricule}</span>
                  <TypeEmploiBadge type={agent.type_emploi} />
                </div>
              </div>

              <dl className="career-agent-main">
                <div className="career-agent-wide">
                  <dt>Poste</dt>
                  <dd>{[agent.poste, agent.division || agent.service].filter(Boolean).join(' · ') || 'Non renseigné'}</dd>
                </div>
                <div className="career-agent-wide">
                  <dt>Grade</dt>
                  <dd>
                    {agent.grade_libelle
                      ? <>{agent.grade_libelle} <span className="career-agent-code">{agent.grade_code}</span></>
                      : 'Non renseigné'}
                  </dd>
                </div>
                <div>
                  <dt>Indice</dt>
                  <dd>{agent.indice ?? '—'}</dd>
                </div>
                <div>
                  <dt><CalendarDays size={14} /> Ancienneté</dt>
                  <dd title={`Embauché le ${formatDate(agent.date_embauche)}`}>{anciennete(agent.date_embauche)}</dd>
                </div>
              </dl>
              <AgentPresence agent={agent} />

              <button
                type="button"
                className="career-agent-link"
                onClick={() => navigate(`/carrieres/${agent.id}/analyse`)}
              >
                <span>Analyser la carrière</span>
                <ArrowRight size={16} />
              </button>
            </article>
          ))}
        </div>
      )}
      {filteredAgents.length > 0 && (
        <AfficherPlus pagination={pagination} pas={24} libelle="agents" />
      )}
    </section>
  );
}
