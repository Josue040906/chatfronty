import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Armchair,
  Building2,
  CircleHelp,
  Maximize,
  Search,
  UserRound,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { getOrganisationData } from '../../api/organisation';
import EmployeePhoto from '../../components/EmployeePhoto';
import PlanDesPostes from '../../components/organisation/PlanDesPostes';
import Fenetre from '../../components/ui/Fenetre';
import { MINISTERE } from '../../config/ministere';
import useMediaQuery from '../../hooks/useMediaQuery';
import { classeTypeEmploi } from '../../utils/typeEmploi';
import { getEmployeeInitials, getEmployeePhotoUrl } from '../../utils/employee';

const NIVEAUX = {
  direction: { nom: 'Direction', chef: 'Directeur' },
  service: { nom: 'Service', chef: 'Chef de service' },
  division: { nom: 'Division', chef: 'Chef de division' },
};

function normalized(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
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

/** Les places libres d'une structure : le chiffre de l'API, sinon la somme de ce qu'elle contient. */
function placesLibres(noeud) {
  if (Number.isFinite(noeud?.places_libres)) return noeud.places_libres;
  const enfants = noeud?.services || noeud?.divisions || [];
  return enfants.reduce((total, enfant) => total + placesLibres(enfant), 0);
}

function AgentAvatar({ agent }) {
  const photo = getEmployeePhotoUrl(agent?.photo);
  return (
    <span className={`org-avatar avatar-type ${classeTypeEmploi(agent?.type_emploi)}`} aria-hidden="true">
      {getEmployeeInitials(agent) || '?'}
      {photo && <EmployeePhoto src={photo} alt="" />}
    </span>
  );
}

/** Une carte de l'arbre : sa nature, son nom, son chef, ses agents et ses places libres. */
function CarteStructure({ niveau, noeud, choisie, onChoisir }) {
  const libres = placesLibres(noeud);
  const chef = chefName(noeud);
  const Balise = onChoisir ? 'button' : 'div';
  return (
    <Balise
      {...(onChoisir ? { type: 'button', onClick: () => onChoisir(niveau, noeud), 'aria-pressed': Boolean(choisie) } : {})}
      className={`arbre-noeud is-${niveau}${choisie ? ' is-choisie' : ''}`}
    >
      <span className="arbre-noeud-sorte">
        {noeud.non_rattache ? 'Rattachés au ministère' : NIVEAUX[niveau].nom}
        {noeud.code && <code>{noeud.code}</code>}
      </span>
      <strong title={noeud.nom}>{noeud.nom}</strong>
      {!noeud.non_rattache && (
        <small className={chef ? '' : 'is-vacant'}>
          {chef || (noeud.chef ? `${NIVEAUX[niveau].chef} : poste libre` : `${NIVEAUX[niveau].chef} non désigné`)}
        </small>
      )}
      <span className="arbre-noeud-pied">
        <span><UserRound size={12} aria-hidden="true" />{noeud.effectif ?? 0}</span>
        {libres > 0 && <span className="is-libre"><Armchair size={12} aria-hidden="true" />{pluriel(libres, 'libre')}</span>}
      </span>
    </Balise>
  );
}

/**
 * L'organigramme entier, en racine : la DGBF et son Directeur Général, puis les
 * directions, services, divisions.
 * Horizontal (de gauche à droite) ou vertical (de haut en bas) ; les traits sont dessinés en CSS.
 */
function ArbreOrganisation({ directionGenerale, directions, totalAgents, sens, zoom, selectedId, onChoisir, arbreRef }) {
  const choisie = (niveau, noeud) => selectedId === `${niveau}:${noeud.id}`;
  const directeurGeneral = chefName(directionGenerale);
  return (
    <div className={`arbre-org is-${sens}`} ref={arbreRef} style={{ zoom }}>
      <ul className="arbre-racine">
        <li>
          <div className="arbre-noeud is-ministere">
            <span className="arbre-noeud-sorte">{directionGenerale?.sigle || 'Ministère'}</span>
            <strong>{directionGenerale?.nom || MINISTERE}</strong>
            {directionGenerale?.chef && (
              <small className={directeurGeneral ? '' : 'is-vacant'}>
                {directeurGeneral || 'Directeur Général : poste libre'}
              </small>
            )}
            <span className="arbre-noeud-pied"><span><UserRound size={12} aria-hidden="true" />{totalAgents}</span></span>
          </div>
          <ul>
            {directions.map((direction) => (
              <li key={direction.id ?? 'non-rattache'}>
                <CarteStructure
                  niveau="direction"
                  noeud={direction}
                  choisie={choisie('direction', direction)}
                  onChoisir={direction.non_rattache ? undefined : onChoisir}
                />
                {direction.services.length > 0 && (
                  <ul>
                    {direction.services.map((service) => (
                      <li key={service.id}>
                        <CarteStructure niveau="service" noeud={service} choisie={choisie('service', service)} onChoisir={onChoisir} />
                        {service.divisions.length > 0 && (
                          <ul className="arbre-feuilles">
                            {service.divisions.map((division) => (
                              <li key={division.id}>
                                <CarteStructure niveau="division" noeud={division} choisie={choisie('division', division)} onChoisir={onChoisir} />
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </li>
      </ul>
    </div>
  );
}

/**
 * La fenêtre d'une structure : son chef, ce qu'elle contient (on y navigue sans fermer),
 * puis ses postes et ses agents réunis : qui occupe quoi, les places libres, les départs.
 */
function FenetreStructure({ selection, structure, agents, chefs, onChoisir, onClose, onAgent }) {
  const { niveau, noeud } = selection;
  const services = structure.flatMap((direction) => direction.services);
  // Le Directeur Général et les directeurs ne sont pas comptés dans le service de leur poste.
  const directeurs = new Set(structure.map((direction) => String(direction.chef?.agent?.id)));
  chefs.forEach((fonction, id) => { if (fonction === 'Directeur Général') directeurs.add(id); });
  let parent = null;
  let parentNiveau = null;
  let enfants = [];
  let enfantNiveau = null;
  let portee;
  let agentsIci;
  if (niveau === 'direction') {
    const ids = new Set(noeud.services.map((service) => String(service.id)));
    enfants = noeud.services;
    enfantNiveau = 'service';
    portee = { directionId: noeud.id };
    agentsIci = agents.filter((agent) => ids.has(String(agent.service_id)));
  } else if (niveau === 'service') {
    parent = structure.find((direction) => direction.services.some((service) => service.id === noeud.id));
    parentNiveau = parent?.non_rattache ? null : 'direction';
    enfants = noeud.divisions;
    enfantNiveau = 'division';
    portee = { serviceId: noeud.id };
    agentsIci = agents.filter((agent) => String(agent.service_id) === String(noeud.id) && !directeurs.has(String(agent.id)));
  } else {
    parent = services.find((service) => service.divisions.some((division) => division.id === noeud.id));
    parentNiveau = 'service';
    portee = { serviceId: parent?.id, divisionId: noeud.id };
    agentsIci = agents.filter((agent) => String(agent.division_id) === String(noeud.id));
  }
  const chef = noeud.chef?.agent;

  return (
    <Fenetre
      panneau
      className="fenetre-structure"
      surtitre={NIVEAUX[niveau].nom}
      titre={noeud.nom}
      onClose={onClose}
      detail={(
        <>
          {parent && (parentNiveau
            ? <button type="button" className="fenetre-structure-parent" onClick={() => onChoisir(parentNiveau, parent)}>{parent.nom}</button>
            : <span>{parent.nom}</span>)}
          {noeud.description && <p>{noeud.description}</p>}
        </>
      )}
    >
      <div className="fenetre-structure-chef">
        {chef ? <AgentAvatar agent={chef} /> : <span className="org-avatar is-vide"><UserRound size={15} aria-hidden="true" /></span>}
        <span>
          <small>{NIVEAUX[niveau].chef}</small>
          {chef
            ? <button type="button" onClick={() => onAgent(chef.id)}>{getAgentName(chef) || 'Nom non renseigné'}</button>
            : <em>{noeud.chef ? 'Poste libre' : 'Non désigné'}</em>}
        </span>
      </div>

      {enfants.length > 0 && (
        <div className="fenetre-structure-enfants">
          <p className="rf-eyebrow">{pluriel(enfants.length, NIVEAUX[enfantNiveau].nom.toLowerCase())}</p>
          <div>
            {enfants.map((enfant) => {
              const libres = placesLibres(enfant);
              return (
                <button key={enfant.id} type="button" onClick={() => onChoisir(enfantNiveau, enfant)}>
                  <strong>{enfant.nom}</strong>
                  <small>{pluriel(enfant.effectif ?? 0, 'agent')}{libres > 0 ? ` · ${pluriel(libres, 'place libre', 'places libres')}` : ''}</small>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <PlanDesPostes
        key={`${niveau}:${noeud.id}`}
        {...portee}
        agents={agentsIci}
        chefs={chefs}
        onAgentClick={onAgent}
      />
    </Fenetre>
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


/** Les chefs en poste : identifiant d'agent → fonction (« Directeur Général », « Directeur »…). */
function chefsEnPoste(structure, directionGenerale) {
  const chefs = new Map();
  const noter = (noeud, fonction) => {
    if (noeud?.chef?.agent?.id != null) chefs.set(String(noeud.chef.agent.id), fonction);
  };
  noter(directionGenerale, 'Directeur Général');
  structure.forEach((direction) => {
    noter(direction, 'Directeur');
    direction.services.forEach((service) => {
      noter(service, 'Chef de service');
      service.divisions.forEach((division) => noter(division, 'Chef de division'));
    });
  });
  return chefs;
}

function lireSens() {
  try { return localStorage.getItem('organigramme-sens') === 'horizontal' ? 'horizontal' : 'vertical'; } catch { return 'vertical'; }
}

export default function OrganisationPage() {
  const navigate = useNavigate();
  // Vertical (de haut en bas, par défaut) ou horizontal (de gauche à droite). Le choix est retenu.
  const [sens, setSens] = useState(lireSens);
  const [zoom, setZoom] = useState(1);
  // Sur téléphone, l'arbre serait illisible : la même organisation en liste dépliable.
  const enListe = useMediaQuery('(max-width: 700px)');
  const [data, setData] = useState({ structure: [], agents: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  // { niveau: 'direction' | 'service' | 'division', noeud } : la fenêtre ouverte.
  const [selection, setSelection] = useState(null);
  const [structureQuery, setStructureQuery] = useState('');
  const zoneRef = useRef(null);
  const arbreRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    getOrganisationData()
      .then((result) => { if (!cancelled) setData(result); })
      .catch((loadError) => {
        console.error('Impossible de charger les données de l’organisation.', loadError);
        if (!cancelled) setError(loadError?.message || 'Impossible de charger les données de l’organisation.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const chefs = useMemo(
    () => chefsEnPoste(data.structure, data.directionGenerale),
    [data.structure, data.directionGenerale],
  );
  const choisir = useCallback((niveau, noeud) => setSelection({ niveau, noeud }), []);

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

  // « Ajuster » : l'arbre entier tient dans la largeur de la zone (jamais agrandi au-delà de 100 %).
  const ajuster = useCallback(() => {
    const zone = zoneRef.current;
    const arbre = arbreRef.current;
    if (!zone || !arbre) return;
    const echelle = Number(arbre.style.zoom) || 1;
    const largeur = arbre.scrollWidth / echelle;
    const hauteur = arbre.scrollHeight / echelle;
    // L'arbre entier dans la largeur, et dans la hauteur de l'écran (sans descendre sous 55 %).
    const enLargeur = (zone.clientWidth - 56) / largeur;
    const enHauteur = Math.max(0.55, (window.innerHeight - zone.getBoundingClientRect().top - 24) / hauteur);
    setZoom(Math.max(0.4, Math.min(1, Math.floor(Math.min(enLargeur, enHauteur) * 20) / 20)));
  }, []);
  useLayoutEffect(() => {
    if (!loading && !enListe) ajuster();
  }, [loading, enListe, sens, visibleDirections, ajuster]);

  function changerSens(valeur) {
    setSens(valeur);
    try { localStorage.setItem('organigramme-sens', valeur); } catch { /* préférence facultative */ }
  }

  const fermer = useCallback(() => setSelection(null), []);
  const openAgent = useCallback((id) => navigate(`/agents/${id}`), [navigate]);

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

  const totalDirections = data.structure.filter((direction) => !direction.non_rattache).length;
  const totalServices = data.structure.reduce((total, direction) => total + direction.services.length, 0);
  const totalDivisions = data.structure.reduce((total, direction) =>
    total + direction.services.reduce((sous, service) => sous + service.divisions.length, 0), 0);
  const totalDirects = data.structure.filter((direction) => direction.non_rattache)
    .reduce((total, direction) => total + direction.services.length, 0);
  const totalLibres = data.structure.reduce((total, direction) => total + placesLibres(direction), 0);
  const selectedId = selection ? `${selection.niveau}:${selection.noeud.id}` : '';

  return (
    <section className="page-section organisation-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Organisation</p>
          <h1 className="rf-title">Organigramme</h1>
          <p className="rf-lead">Choisissez une carte pour voir ses postes et ses agents.</p>
        </div>
      </header>

      <dl className="rf-card org-chiffres" aria-label="Indicateurs de la structure">
        {[
          ['Directions', totalDirections, 'rattachées au ministère'],
          ['Services', totalServices, totalDirects > 0 ? `dont ${pluriel(totalDirects, 'rattaché')} directement` : 'dans les directions'],
          ['Divisions', totalDivisions, 'avec leurs chefs'],
          ['Places libres', totalLibres, totalLibres ? 'signalées dans l’arbre' : 'tous les postes sont pourvus'],
        ].map(([label, valeur, note]) => (
          <div key={label}><dt>{label}</dt><dd>{valeur}<small>{note}</small></dd></div>
        ))}
      </dl>

      <section className="rf-card org-arbre-carte" aria-label="Organigramme">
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
          {!enListe && (
            <>
              <div className="segment" role="group" aria-label="Sens de l’arbre">
                <button type="button" aria-pressed={sens === 'vertical'} onClick={() => changerSens('vertical')}>Vertical</button>
                <button type="button" aria-pressed={sens === 'horizontal'} onClick={() => changerSens('horizontal')}>Horizontal</button>
              </div>
              <div className="org-zoom" role="group" aria-label="Zoom">
                <button type="button" onClick={() => setZoom((z) => Math.max(0.4, Math.round((z - 0.1) * 10) / 10))} aria-label="Zoom arrière"><ZoomOut size={16} /></button>
                <span>{Math.round(zoom * 100)} %</span>
                <button type="button" onClick={() => setZoom((z) => Math.min(1.4, Math.round((z + 0.1) * 10) / 10))} aria-label="Zoom avant"><ZoomIn size={16} /></button>
                <button type="button" onClick={ajuster} aria-label="Ajuster à la largeur" title="Ajuster à la largeur"><Maximize size={15} /></button>
              </div>
            </>
          )}
        </div>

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
            <button type="button" className="rf-btn" onClick={() => setStructureQuery('')}>Effacer la recherche</button>
          </div>
        ) : enListe ? (
          <OrgListe
            directions={visibleDirections}
            onDirection={(noeud) => choisir('direction', noeud)}
            onService={(noeud) => choisir('service', noeud)}
            onDivision={(noeud) => choisir('division', noeud)}
          />
        ) : (
          <div className="org-arbre-zone" ref={zoneRef}>
            <ArbreOrganisation
              directionGenerale={data.directionGenerale}
              directions={visibleDirections}
              totalAgents={data.agents.length}
              sens={sens}
              zoom={zoom}
              selectedId={selectedId}
              onChoisir={choisir}
              arbreRef={arbreRef}
            />
          </div>
        )}
      </section>

      {selection && (
        <FenetreStructure
          selection={selection}
          structure={data.structure}
          agents={data.agents}
          chefs={chefs}
          onChoisir={choisir}
          onClose={fermer}
          onAgent={openAgent}
        />
      )}
    </section>
  );
}
