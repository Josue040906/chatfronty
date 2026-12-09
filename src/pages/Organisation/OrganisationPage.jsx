import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  Handle,
  Position,
  ReactFlow,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
  Building2,
  CircleHelp,
  Maximize,
  Minus,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { getOrganisationData } from '../../api/organisation';
import EmployeePhoto from '../../components/EmployeePhoto';
import PlanDesPostes from '../../components/organisation/PlanDesPostes';
import { MINISTERE } from '../../config/ministere';
import useMediaQuery from '../../hooks/useMediaQuery';
import {
  getEmployeeInitials,
  getEmployeePhotoUrl,
} from '../../utils/employee';

// Disposition en colonnes : une colonne par direction, ses services en dessous,
// et sous chaque service ses divisions, en retrait.
const COLUMN_WIDTH = 300;
const COLUMN_GAP = 32;
const DIRECTION_HEIGHT = 108;
const SERVICE_INDENT = 26;
const SERVICE_HEIGHT = 82;
const DIVISION_INDENT = 54;
const DIVISION_HEIGHT = 62;
const ROW_GAP = 10;
const SERVICE_BLOCK_GAP = 18;
const DIRECTIONS_Y = 190;
const CHART_X = 40;
const MINISTRY_WIDTH = 220;

function normalized(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLocaleLowerCase('fr');
}

function getAgentName(agent) {
  return [agent?.prenom, agent?.nom].filter(Boolean).join(' ').trim();
}

function chefName(structure) {
  const agent = structure?.chef?.agent;
  return agent ? getAgentName(agent) || 'Nom non renseigné' : '';
}

function pluriel(nombre, singulier, plurielForme = `${singulier}s`) {
  return `${nombre} ${nombre > 1 ? plurielForme : singulier}`;
}

function InvisibleHandles() {
  return (
    <>
      <Handle type="target" position={Position.Top} id="top-target" className="org-handle" />
      <Handle type="source" position={Position.Bottom} id="bottom-source" className="org-handle" />
      <Handle type="target" position={Position.Left} id="left-target" className="org-handle" />
      {/* La branche descend du bord gauche du nœud parent vers ses enfants en retrait. */}
      <Handle type="source" position={Position.Bottom} id="trunk-source" className="org-handle org-handle-trunk" />
    </>
  );
}

function MinistryBranchEdge({ id, sourceX, sourceY, targetX, targetY, style }) {
  const branchY = sourceY + 48;
  const path = `M ${sourceX},${sourceY} V ${branchY} H ${targetX} V ${targetY}`;
  return <path id={id} d={path} className="react-flow__edge-path org-ministry-branch-path" style={style} fill="none" />;
}

/** Une branche de l'arbre : on descend le long du parent, puis on rejoint l'enfant par la gauche. */
function TrunkEdge({ id, sourceX, sourceY, targetX, targetY, style }) {
  const path = `M ${sourceX},${sourceY} V ${targetY} H ${targetX}`;
  return <path id={id} d={path} className="react-flow__edge-path org-service-branch-path" style={style} fill="none" />;
}

const edgeTypes = {
  ministryBranch: MinistryBranchEdge,
  trunk: TrunkEdge,
};

function MinistryNode({ data }) {
  return (
    <div className="org-ministry-node">
      <InvisibleHandles />
      <span className="org-eyebrow-light">Ministère</span>
      <strong>{pluriel(data.directionCount, 'direction')}</strong>
      <small>{pluriel(data.agentCount, 'agent')}</small>
    </div>
  );
}

function DirectionNode({ data }) {
  const { direction } = data;
  return (
    <div className="org-node-wrap">
      <InvisibleHandles />
      <button
        type="button"
        className={`org-direction-node nodrag nopan${direction.non_rattache ? ' is-non-rattache' : ''}`}
        onClick={() => data.onSelect(direction)}
        aria-label={`Ouvrir la direction ${direction.nom} et consulter ${direction.effectif} agents`}
      >
        <strong className="org-direction-name">{direction.nom}</strong>
        <span className="org-direction-meta">
          {pluriel(direction.services.length, 'service')}
          {' · '}
          {pluriel(direction.services.reduce((total, service) => total + service.divisions.length, 0), 'division')}
          {' · '}
          {pluriel(direction.effectif, 'agent')}
        </span>
        {direction.non_rattache ? (
          <span className="org-leader org-leader-empty">Rattachés directement au ministère</span>
        ) : (
          <span className={`org-leader ${data.leader ? '' : 'org-leader-empty'}`}>
            Directeur : {data.leader || (direction.chef ? 'poste libre' : 'non désigné')}
          </span>
        )}
      </button>
    </div>
  );
}

function ServiceNode({ data }) {
  const { service } = data;
  return (
    <div className="org-node-wrap">
      <InvisibleHandles />
      <button
        type="button"
        className={`org-service-node nodrag nopan ${data.isSelected ? 'is-selected' : ''}`}
        onClick={() => data.onSelect(service)}
        aria-label={`Ouvrir le service ${service.nom} et consulter ${service.effectif} agents`}
      >
        <span className="org-service-count" aria-hidden="true">{service.effectif}</span>
        <span className="org-service-copy">
          <strong>{service.nom}</strong>
          <small>Chef : {data.leader || (service.chef ? 'poste libre' : 'non désigné')}</small>
        </span>
        <span className="org-service-code">{service.code}</span>
      </button>
    </div>
  );
}

function DivisionNode({ data }) {
  const { division } = data;
  const libre = division.chef && !division.chef.agent;
  return (
    <div className="org-node-wrap">
      <InvisibleHandles />
      <button
        type="button"
        className={`org-division-node nodrag nopan ${data.isSelected ? 'is-selected' : ''}`}
        onClick={() => data.onSelect(division)}
        aria-label={`Ouvrir la ${division.nom} et consulter ${division.effectif} agents`}
      >
        <span className="org-division-copy">
          <strong>{division.nom}</strong>
          <small className={libre ? 'is-libre' : ''}>
            {data.leader ? `Chef : ${data.leader}` : libre ? 'Chef : poste libre' : 'Chef non désigné'}
          </small>
        </span>
        <span className="org-division-count">
          {division.effectif}
          {division.places_libres > 0 && (
            <i title={`${pluriel(division.places_libres, 'place libre', 'places libres')}`}>+{division.places_libres}</i>
          )}
        </span>
      </button>
    </div>
  );
}

const nodeTypes = {
  ministry: MinistryNode,
  direction: DirectionNode,
  service: ServiceNode,
  division: DivisionNode,
};

const AVATAR_TONES = ['gold', 'green', 'blue', 'red'];

function AgentAvatar({ agent, index }) {
  const photo = getEmployeePhotoUrl(agent?.photo);
  return (
    <span className={`org-avatar org-avatar-${AVATAR_TONES[index % AVATAR_TONES.length]}`} aria-hidden="true">
      {getEmployeeInitials(agent) || '?'}
      {photo && <EmployeePhoto src={photo} alt="" />}
    </span>
  );
}

/**
 * Fenêtre d'effectif, commune aux directions, services et divisions.
 * `groupes` (facultatif) : les sous-structures, en filtres (services d'une
 * direction, divisions d'un service). `chefs` : agent → « Chef de division »…
 */
function OrgAgentsDialog({
  eyebrow,
  title,
  subtitle,
  postes,
  agents,
  groupes,
  chefs,
  onClose,
  onAgentClick,
}) {
  const [query, setQuery] = useState('');
  const [groupe, setGroupe] = useState('');
  // Les postes d'abord : qui occupe quoi, ce qui est libre, ce qui va se libérer.
  const [onglet, setOnglet] = useState(postes ? 'postes' : 'agents');
  const closeButtonRef = useRef(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const groupeActif = (groupes || []).find((item) => item.cle === groupe);
  const filteredAgents = useMemo(() => {
    const search = normalized(query);
    return agents.filter((agent) => {
      if (groupeActif && !groupeActif.contient(agent)) return false;
      if (!search) return true;
      return normalized([agent.matricule, agent.nom, agent.prenom].join(' ')).includes(search);
    });
  }, [agents, query, groupeActif]);

  return (
    <div
      className="org-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="org-dialog" role="dialog" aria-modal="true" aria-labelledby="org-dialog-title">
        <header className="org-dialog-header">
          <div>
            <span className="rf-eyebrow">{eyebrow}</span>
            <h2 id="org-dialog-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button ref={closeButtonRef} type="button" className="rf-icon-btn" onClick={onClose}
            aria-label="Fermer la liste des agents">
            <X size={18} />
          </button>
        </header>

        {postes && (
          <div className="org-dialog-onglets" role="tablist" aria-label="Affichage">
            <button type="button" role="tab" aria-selected={onglet === 'postes'}
              className="rf-chip" aria-pressed={onglet === 'postes'} onClick={() => setOnglet('postes')}>
              Postes
            </button>
            <button type="button" role="tab" aria-selected={onglet === 'agents'}
              className="rf-chip" aria-pressed={onglet === 'agents'} onClick={() => setOnglet('agents')}>
              Agents <span>{agents.length}</span>
            </button>
          </div>
        )}

        {onglet === 'postes' && postes ? (
          <div className="org-agent-list">
            <PlanDesPostes
              serviceId={postes.serviceId}
              directionId={postes.directionId}
              divisionId={postes.divisionId}
              onAgentClick={onAgentClick}
            />
          </div>
        ) : (
          <>
            <p className="org-dialog-hint">Sélectionnez une carte pour ouvrir le profil</p>

            {groupes && groupes.length > 1 && (
              <div className="org-dialog-chips" role="group" aria-label="Filtrer">
                <button type="button" className="rf-chip" aria-pressed={groupe === ''} onClick={() => setGroupe('')}>
                  Tous <span>{agents.length}</span>
                </button>
                {groupes.map((item) => (
                  <button type="button" key={item.cle} className="rf-chip" aria-pressed={groupe === item.cle}
                    onClick={() => setGroupe(item.cle)}>
                    {item.label} <span>{agents.filter(item.contient).length}</span>
                  </button>
                ))}
              </div>
            )}

            <label className="rf-search org-dialog-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Rechercher par nom ou matricule"
                aria-label="Rechercher un agent par nom ou matricule"
              />
              {query && (
                <button type="button" className="org-clear" onClick={() => setQuery('')} aria-label="Effacer la recherche">
                  <X size={15} />
                </button>
              )}
            </label>

            <div className="org-agent-list" aria-live="polite">
              {filteredAgents.length > 0 ? filteredAgents.map((agent, index) => {
                const fonction = chefs.get(String(agent.id));
                return (
                  <button
                    className="org-agent-card"
                    type="button"
                    key={agent.id}
                    onClick={() => onAgentClick(agent.id)}
                    aria-label={`Ouvrir le profil de ${getAgentName(agent) || 'cet agent'}`}
                  >
                    <AgentAvatar agent={agent} index={index} />
                    <span className="org-agent-identity">
                      <strong>{getAgentName(agent) || 'Nom non renseigné'}</strong>
                      <small>{agent.poste || 'Poste non renseigné'}</small>
                      <span className="org-agent-matricule">{agent.matricule || 'Matricule non renseigné'}</span>
                    </span>
                    {fonction ? (
                      <span className="org-agent-tag org-agent-tag-chief">{fonction}</span>
                    ) : agent.division ? (
                      <span className="org-agent-tag">{agent.division}</span>
                    ) : null}
                  </button>
                );
              }) : (
                <div className="org-dialog-empty">
                  <CircleHelp size={22} />
                  <strong>{agents.length ? 'Aucun résultat' : 'Aucun agent rattaché'}</strong>
                  <span>
                    {agents.length ? 'Essayez un autre nom ou matricule.' : 'Aucun agent n’est actuellement associé ici.'}
                  </span>
                </div>
              )}
            </div>
          </>
        )}
        <footer className="org-dialog-footer">Appuyez sur Échap pour fermer</footer>
      </section>
    </div>
  );
}

/**
 * L'organisation en liste dépliable (téléphone) : chaque direction s'ouvre sur ses
 * services et leurs divisions ; un nom ouvre la même fenêtre que dans le schéma.
 */
function OrgListe({ directions, onDirection, onService, onDivision }) {
  return (
    <div className="org-liste">
      {directions.map((direction) => (
        <details key={direction.id ?? 'non-rattache'} className="org-liste-direction" open={directions.length === 1}>
          <summary>
            <strong>{direction.nom}</strong>
            <small>
              {direction.non_rattache ? 'Rattachés au ministère' : `Directeur : ${chefName(direction) || 'poste libre'}`}
              {' · '}{pluriel(direction.effectif, 'agent')}
            </small>
          </summary>
          {!direction.non_rattache && (
            <button type="button" className="org-liste-ouvrir" onClick={() => onDirection(direction)}>
              Voir les postes et les agents de la direction
            </button>
          )}
          {direction.services.map((service) => (
            <div key={service.id} className="org-liste-service">
              <button type="button" onClick={() => onService(service)}>
                <strong>{service.nom}</strong>
                <small>Chef : {chefName(service) || 'poste libre'} · {pluriel(service.effectif, 'agent')}</small>
              </button>
              <ul>
                {service.divisions.map((division) => (
                  <li key={division.id}>
                    <button type="button" onClick={() => onDivision(division)}>
                      <span>{division.nom}</span>
                      <small>
                        {chefName(division) || 'Chef : poste libre'} · {pluriel(division.effectif, 'agent')}
                        {division.places_libres > 0 ? ` · ${pluriel(division.places_libres, 'place libre', 'places libres')}` : ''}
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}

/** Les chefs en poste : identifiant d'agent → fonction (« Directeur », « Chef de service »…). */
function chefsEnPoste(structure) {
  const chefs = new Map();
  const noter = (noeud, fonction) => {
    if (noeud?.chef?.agent?.id != null) chefs.set(String(noeud.chef.agent.id), fonction);
  };
  structure.forEach((direction) => {
    noter(direction, 'Directeur');
    direction.services.forEach((service) => {
      noter(service, 'Chef de service');
      service.divisions.forEach((division) => noter(division, 'Chef de division'));
    });
  });
  return chefs;
}

export default function OrganisationPage() {
  const navigate = useNavigate();
  const flowRef = useRef(null);
  const shellRef = useRef(null);
  // Sur téléphone, le schéma serait illisible : la même organisation en liste dépliable.
  const enListe = useMediaQuery('(max-width: 700px)');
  const [data, setData] = useState({ structure: [], agents: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // { niveau: 'direction' | 'service' | 'division', noeud, parent? }
  const [selection, setSelection] = useState(null);
  const [structureQuery, setStructureQuery] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadOrganisation() {
      setLoading(true);
      setError('');
      try {
        const result = await getOrganisationData();
        if (!cancelled) setData(result);
      } catch (loadError) {
        console.error('Impossible de charger les données de l’organisation.', loadError);
        if (!cancelled) {
          setError(loadError?.message || 'Impossible de charger les données de l’organisation.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadOrganisation();
    return () => {
      cancelled = true;
    };
  }, []);

  const chefs = useMemo(() => chefsEnPoste(data.structure), [data.structure]);

  const select = useCallback((niveau) => (noeud) => setSelection({ niveau, noeud }), []);
  const selectDirection = useMemo(() => select('direction'), [select]);
  const selectService = useMemo(() => select('service'), [select]);
  const selectDivision = useMemo(() => select('division'), [select]);

  // La recherche garde une direction entière si son nom correspond, sinon les
  // services (et leurs divisions) dont le nom ou celui d'une division correspond.
  const visibleDirections = useMemo(() => {
    const query = normalized(structureQuery);
    if (!query) return data.structure;
    return data.structure.flatMap((direction) => {
      if (normalized(direction.nom).includes(query)) return [direction];
      const services = direction.services.flatMap((service) => {
        if (normalized(`${service.nom} ${service.code}`).includes(query)) return [service];
        const divisions = service.divisions.filter((division) =>
          normalized(`${division.nom} ${division.code}`).includes(query));
        return divisions.length ? [{ ...service, divisions }] : [];
      });
      return services.length ? [{ ...direction, services }] : [];
    });
  }, [data.structure, structureQuery]);

  const selectedId = selection ? `${selection.niveau}:${selection.noeud.id}` : '';
  // Le groupe des services non rattachés n'est pas une direction.
  const totalDirections = data.structure.filter((direction) => !direction.non_rattache).length;

  // La largeur du schéma : le zoom de départ s'y ajuste (lisible), on fait défiler la hauteur.
  const chartWidth = Math.max(
    1084,
    CHART_X * 2 + visibleDirections.length * COLUMN_WIDTH + Math.max(0, visibleDirections.length - 1) * COLUMN_GAP
  );
  const { nodes, edges } = useMemo(() => {
    const builtNodes = [];
    const builtEdges = [];
    builtNodes.push({
      id: 'ministry',
      type: 'ministry',
      position: { x: (chartWidth - MINISTRY_WIDTH) / 2, y: 24 },
      data: { directionCount: totalDirections, agentCount: data.agents.length },
      draggable: false,
      selectable: false,
    });

    visibleDirections.forEach((direction, index) => {
      const x = CHART_X + index * (COLUMN_WIDTH + COLUMN_GAP);
      const directionNodeId = `direction:${direction.id}`;
      builtNodes.push({
        id: directionNodeId,
        type: 'direction',
        position: { x, y: DIRECTIONS_Y },
        style: { width: COLUMN_WIDTH, height: DIRECTION_HEIGHT },
        data: { direction, leader: chefName(direction), onSelect: selectDirection },
        draggable: false,
        selectable: false,
      });
      builtEdges.push({
        id: `ministry-${directionNodeId}`,
        source: 'ministry',
        sourceHandle: 'bottom-source',
        target: directionNodeId,
        targetHandle: 'top-target',
        type: 'ministryBranch',
        style: { stroke: 'var(--color-accent)', strokeWidth: 1.5 },
      });

      let y = DIRECTIONS_Y + DIRECTION_HEIGHT + SERVICE_BLOCK_GAP;
      direction.services.forEach((service) => {
        const serviceNodeId = `service:${service.id}`;
        builtNodes.push({
          id: serviceNodeId,
          type: 'service',
          position: { x: x + SERVICE_INDENT, y },
          style: { width: COLUMN_WIDTH - SERVICE_INDENT, height: SERVICE_HEIGHT },
          data: {
            service,
            leader: chefName(service),
            isSelected: selectedId === serviceNodeId,
            onSelect: selectService,
          },
          draggable: false,
          selectable: false,
        });
        builtEdges.push({
          id: `${directionNodeId}-${serviceNodeId}`,
          source: directionNodeId,
          sourceHandle: 'trunk-source',
          target: serviceNodeId,
          targetHandle: 'left-target',
          type: 'trunk',
          style: { stroke: 'var(--color-border-strong)', strokeWidth: 1.4 },
        });
        y += SERVICE_HEIGHT + ROW_GAP;

        service.divisions.forEach((division) => {
          const divisionNodeId = `division:${division.id}`;
          builtNodes.push({
            id: divisionNodeId,
            type: 'division',
            position: { x: x + DIVISION_INDENT, y },
            style: { width: COLUMN_WIDTH - DIVISION_INDENT, height: DIVISION_HEIGHT },
            data: {
              division,
              leader: chefName(division),
              isSelected: selectedId === divisionNodeId,
              onSelect: selectDivision,
            },
            draggable: false,
            selectable: false,
          });
          builtEdges.push({
            id: `${serviceNodeId}-${divisionNodeId}`,
            source: serviceNodeId,
            sourceHandle: 'trunk-source',
            target: divisionNodeId,
            targetHandle: 'left-target',
            type: 'trunk',
            style: { stroke: 'var(--color-border)', strokeWidth: 1.2 },
          });
          y += DIVISION_HEIGHT + ROW_GAP;
        });
        y += SERVICE_BLOCK_GAP - ROW_GAP;
      });
    });

    return { nodes: builtNodes, edges: builtEdges };
  }, [chartWidth, data.agents.length, totalDirections, selectDirection, selectDivision, selectService, selectedId,
    visibleDirections]);

  const closeDialog = useCallback(() => setSelection(null), []);
  const openAgent = useCallback((id) => {
    setSelection(null);
    navigate(`/agents/${id}`);
  }, [navigate]);

  const totalServices = data.structure.reduce((total, direction) => total + direction.services.length, 0);
  const totalDivisions = data.structure.reduce((total, direction) =>
    total + direction.services.reduce((sous, service) => sous + service.divisions.length, 0), 0);
  const totalAgents = data.agents.length;

  // Ajuste le schéma à la largeur de la zone, en haut : les textes restent lisibles et
  // la molette fait défiler la hauteur (le zoom reste aux boutons).
  const fitDiagram = useCallback((duration = 300) => {
    const largeur = shellRef.current?.clientWidth;
    if (!flowRef.current || !largeur) return;
    const zoom = Math.min(1, Math.max(0.55, largeur / chartWidth));
    flowRef.current.setViewport({ x: (largeur - chartWidth * zoom) / 2, y: 0, zoom }, { duration });
  }, [chartWidth]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => fitDiagram(250));
    return () => cancelAnimationFrame(frame);
  }, [fitDiagram, structureQuery]);

  // Le contenu de la fenêtre ouverte : ses agents, ses sous-structures en filtres, son plan des postes.
  const dialog = useMemo(() => {
    if (!selection) return null;
    const { niveau, noeud } = selection;
    const directeurs = new Set(data.structure.map((direction) => String(direction.chef?.agent?.id)));
    if (niveau === 'direction') {
      const serviceIds = new Set(noeud.services.map((service) => String(service.id)));
      return {
        eyebrow: noeud.non_rattache ? 'Services rattachés au ministère' : 'Effectif de la direction',
        title: noeud.nom,
        subtitle: `${pluriel(noeud.effectif, 'agent')} · ${pluriel(noeud.services.length, 'service')}. `
          + 'Choisissez un service pour restreindre la liste.',
        agents: data.agents.filter((agent) => serviceIds.has(String(agent.service_id))),
        groupes: noeud.services.map((service) => ({
          cle: `s${service.id}`,
          label: service.nom,
          contient: (agent) => String(agent.service_id) === String(service.id) && !directeurs.has(String(agent.id)),
        })),
        // Un groupe sans direction n'a pas de plan des postes commun : chaque service a le sien.
        postes: noeud.non_rattache ? null : { directionId: noeud.id },
      };
    }
    if (niveau === 'service') {
      return {
        eyebrow: 'Effectif du service',
        title: noeud.nom,
        subtitle: [
          data.structure.find((direction) => direction.services.some((service) => service.id === noeud.id))?.nom,

          pluriel(noeud.effectif, 'agent'),
          pluriel(noeud.divisions.length, 'division'),
        ].filter(Boolean).join(' · '),
        agents: data.agents.filter((agent) => String(agent.service_id) === String(noeud.id)
          && !directeurs.has(String(agent.id))),
        groupes: noeud.divisions.map((division) => ({
          cle: `d${division.id}`,
          label: division.nom,
          contient: (agent) => String(agent.division_id) === String(division.id),
        })),
        postes: { serviceId: noeud.id },
      };
    }
    const service = data.structure.flatMap((direction) => direction.services)
      .find((item) => item.divisions.some((division) => division.id === noeud.id));
    return {
      eyebrow: 'Effectif de la division',
      title: noeud.nom,
      subtitle: [
        service?.nom,
        pluriel(noeud.effectif, 'agent'),
        noeud.places_libres > 0 ? pluriel(noeud.places_libres, 'place libre', 'places libres') : null,
      ].filter(Boolean).join(' · '),
      description: noeud.description,
      agents: data.agents.filter((agent) => String(agent.division_id) === String(noeud.id)),
      groupes: null,
      postes: { serviceId: service?.id, divisionId: noeud.id },
    };
  }, [data.agents, data.structure, selection]);

  if (loading) {
    return (
      <section className="page-section organisation-page">
        <div className="org-state-card" role="status">
          <span className="org-loading-mark"><Building2 size={22} /></span>
          <strong>Préparation de l’organigramme</strong>
          <span>Chargement de la structure administrative…</span>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="page-section organisation-page">
        <div className="org-state-card org-state-error" role="alert">
          <span className="org-loading-mark"><CircleHelp size={22} /></span>
          <strong>Organigramme indisponible</strong>
          <span>{error}</span>
          <button type="button" onClick={() => window.location.reload()}>Réessayer</button>
        </div>
      </section>
    );
  }

  const visibleCount = visibleDirections.reduce((total, direction) =>
    total + direction.services.length
    + direction.services.reduce((sous, service) => sous + service.divisions.length, 0), 0);

  return (
    <section className="page-section organisation-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">{MINISTERE}</p>
          <h1 className="rf-title">Organigramme</h1>
        </div>
        <div className="org-head-tools">
          <span className="org-current-pill">Structure actuelle</span>
          <button type="button" className="org-tool" onClick={() => flowRef.current?.zoomOut({ duration: 180 })}
            aria-label="Zoom arrière">
            <Minus size={18} />
          </button>
          <button type="button" className="org-tool" onClick={() => flowRef.current?.zoomIn({ duration: 180 })}
            aria-label="Zoom avant">
            <Plus size={18} />
          </button>
          <button type="button" className="org-tool" onClick={() => fitDiagram()} aria-label="Recentrer et ajuster l’organigramme">
            <Maximize size={16} />
          </button>
        </div>
      </header>

      <div className="org-stats" aria-label="Indicateurs de la structure">
        {/* Les compteurs servent aussi de légende : chaque niveau garde sa couleur dans l'arbre. */}
        <span className="is-direction"><strong>{totalDirections}</strong> Directions</span>
        <span className="is-service"><strong>{totalServices}</strong> Services</span>
        <span className="is-division"><strong>{totalDivisions}</strong> Divisions</span>
        <span className="is-agents"><strong>{totalAgents}</strong> Agents référencés</span>
      </div>

      <section className="rf-card org-workspace" aria-label="Organigramme interactif">
        <div className="org-structure-bar">
          <label className="rf-search org-structure-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={structureQuery}
              onChange={(event) => setStructureQuery(event.target.value)}
              placeholder="Rechercher une direction, un service ou une division"
              aria-label="Rechercher une direction, un service ou une division"
            />
            {structureQuery && (
              <button type="button" className="org-clear" onClick={() => setStructureQuery('')}
                aria-label="Effacer la recherche">
                <X size={14} />
              </button>
            )}
          </label>
        </div>
        <div className={`org-flow-shell${enListe ? ' is-liste' : ''}`} ref={shellRef}>
          {data.structure.length === 0 ? (
            <div className="org-empty">
              <span className="org-empty-icon"><Building2 size={23} /></span>
              <strong>Aucune structure disponible</strong>
              <span>Aucune direction n’est actuellement enregistrée dans le référentiel.</span>
            </div>
          ) : visibleDirections.length === 0 ? (
            <div className="org-empty org-filter-empty">
              <span className="org-empty-icon"><Search size={22} /></span>
              <strong>Aucun résultat pour « {structureQuery} »</strong>
              <span>Essayez un autre nom ou code de direction, de service ou de division.</span>
              <button type="button" className="rf-btn" onClick={() => setStructureQuery('')}>
                Effacer la recherche
              </button>
            </div>
          ) : enListe ? (
            <OrgListe
              directions={visibleDirections}
              onDirection={selectDirection}
              onService={selectService}
              onDivision={selectDivision}
            />
          ) : (
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              onInit={(instance) => {
                flowRef.current = instance;
                requestAnimationFrame(() => fitDiagram(0));
              }}
              // Sans gestionnaire de clic, React Flow rend les nœuds (ni déplaçables ni
              // sélectionnables) insensibles à la souris : ce gestionnaire les garde cliquables.
              onNodeClick={(_, node) => {
                if (node.type === 'direction') selectDirection(node.data.direction);
                if (node.type === 'service') selectService(node.data.service);
                if (node.type === 'division') selectDivision(node.data.division);
              }}
              panOnScroll
              zoomOnScroll={false}
              minZoom={0.12}
              maxZoom={1.5}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable={false}
              proOptions={{ hideAttribution: true }}
              aria-label={`Organigramme du ministère, ${totalDirections} directions, ${totalServices} services et ${totalDivisions} divisions`}
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} color="rgb(20 40 29 / 0.14)" />
            </ReactFlow>
          )}
        </div>
        <footer className="org-legend-bar">
          <span className="org-legend-item"><i className="org-legend-ministry" />Ministère</span>
          <span className="org-legend-item"><i className="org-legend-direction" />Direction</span>
          <span className="org-legend-item"><i className="org-legend-service" />Service</span>
          <span className="org-legend-item"><i className="org-legend-division" />Division</span>
          <span className="org-legend-note">
            {structureQuery
              ? `${visibleCount} structure(s) trouvée(s)`
              : `${totalServices} services · ${totalDivisions} divisions`}
          </span>
        </footer>
      </section>

      {dialog && (
        <OrgAgentsDialog
          key={selectedId}
          eyebrow={dialog.eyebrow}
          title={dialog.title}
          subtitle={dialog.description ? `${dialog.subtitle}. ${dialog.description}` : dialog.subtitle}
          agents={dialog.agents}
          groupes={dialog.groupes}
          chefs={chefs}
          postes={dialog.postes}
          onClose={closeDialog}
          onAgentClick={openAgent}
        />
      )}
    </section>
  );
}
