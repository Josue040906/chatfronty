import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Armchair, ChevronRight, Hourglass, Palmtree, Search, UserRoundSearch, X } from 'lucide-react';
import { getEtatPostes } from '../../api/postes';
import CandidatsReleve from './CandidatsReleve';
import { formatJour } from '../../utils/documentCycle';
import { natureDepart, totauxPostes } from '../../utils/postes';
import { classeTypeEmploi } from '../../utils/typeEmploi';
import { getEmployeeInitials, getEmployeePhotoUrl } from '../../utils/employee';
import { estServicePersonnel } from '../../utils/session';
import PersonPhoto from '../agents/PersonPhoto';
import TypeEmploiBadge from '../agents/TypeEmploiBadge';

function sansAccents(texte) {
  return String(texte || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
}

/** Le groupe d'un poste dans le plan d'un service : la direction, une division, ou le service lui-même. */
function groupeDansLeService(poste) {
  if (poste.dirige_niveau === 'DIRECTION') return 'Direction';
  return poste.division || 'Rattachés au service';
}

/** La rangée de sièges d'un poste, en miniature : occupé, qui se libère, libre. */
function Sieges({ poste }) {
  const sieges = [
    ...poste.occupants.map((agent) => (agent.depart_prevu ? 'depart' : 'occupe')),
    ...Array.from({ length: poste.libres }, () => 'libre'),
  ];
  return (
    <span className="pa-sieges" aria-hidden="true">
      {sieges.slice(0, 12).map((etat, index) => <i key={index} className={`is-${etat}`} />)}
      {sieges.length > 12 && <b>+{sieges.length - 12}</b>}
    </span>
  );
}

/**
 * Les postes et les agents d'une direction, d'un service ou d'une division, réunis :
 * chaque poste montre ses titulaires, puis ses places libres. On filtre les places
 * libres ou les départs, on cherche un agent. Les agents sans poste enregistré
 * restent visibles à la fin. « Qui pourrait reprendre ? » propose une relève
 * (une aide : l'humain décide).
 */
export default function PlanDesPostes({ serviceId, directionId, divisionId, agents = [], chefs, onAgentClick }) {
  const [postes, setPostes] = useState(null);
  const [erreur, setErreur] = useState('');
  const [filtre, setFiltre] = useState('tout');
  const [recherche, setRecherche] = useState('');
  const [releve, setReleve] = useState(null);
  // Le Service du Personnel pourvoit les places libres depuis la page Gestion des postes.
  const peutGerer = estServicePersonnel();

  useEffect(() => {
    let cancelled = false;
    getEtatPostes({ serviceId, directionId })
      .then((resultat) => {
        if (!cancelled) {
          setPostes(divisionId
            ? resultat.filter((poste) => String(poste.division_id) === String(divisionId))
            : resultat);
        }
      })
      .catch((err) => { if (!cancelled) setErreur(err?.message || 'Impossible de charger les postes.'); });
    return () => { cancelled = true; };
  }, [serviceId, directionId, divisionId]);

  // Les agents de la structure qui n'occupent aucun des postes listés.
  const sansPoste = useMemo(() => {
    if (!postes) return [];
    const occupants = new Set(postes.flatMap((poste) => poste.occupants.map((agent) => String(agent.id))));
    return agents.filter((agent) => !occupants.has(String(agent.id)));
  }, [postes, agents]);

  if (erreur) return <p className="rf-error" role="alert">{erreur}</p>;
  if (!postes) return <p className="rf-note">Chargement des postes et des agents…</p>;

  const totaux = totauxPostes(postes);
  const taux = totaux.places ? Math.round((totaux.occupees / totaux.places) * 100) : 0;
  const cherche = sansAccents(recherche.trim());
  const correspond = (agent) => !cherche
    || sansAccents(`${agent.prenom} ${agent.nom} ${agent.matricule}`).includes(cherche);

  // Ce que montre chaque poste selon le filtre et la recherche.
  const vus = postes.map((poste) => {
    const posteCorrespond = cherche && sansAccents(poste.intitule).includes(cherche);
    let occupants = poste.occupants.filter((agent) => posteCorrespond || correspond(agent));
    let libres = cherche && !posteCorrespond ? 0 : poste.libres;
    if (filtre === 'libres') occupants = [];
    if (filtre === 'departs') { occupants = occupants.filter((agent) => agent.depart_prevu); libres = 0; }
    return { poste, occupants, libres };
  }).filter(({ occupants, libres }) => occupants.length > 0 || libres > 0);

  // Une direction se lit par service, un service par division, une division d'un seul tenant.
  const cleGroupe = directionId ? (poste) => poste.service
    : divisionId ? () => '' : groupeDansLeService;
  const groupes = vus.reduce((acc, vu) => {
    const cle = cleGroupe(vu.poste) || '';
    (acc[cle] = acc[cle] || []).push(vu);
    return acc;
  }, {});
  const autres = filtre === 'tout' ? sansPoste.filter(correspond) : [];

  const filtres = [
    ['tout', 'Tout'],
    ['libres', `Places libres · ${totaux.libres}`],
    ['departs', `Départs · ${totaux.departs}`],
  ];

  return (
    <section className="pa" aria-label="Postes et agents">
      <div className="pa-tete">
        <p className="rf-eyebrow">Postes et agents</p>
        <div className="pa-chiffres">
          <span><strong>{totaux.occupees}</strong>/{totaux.places} places occupées</span>
          <span className="is-libre"><strong>{totaux.libres}</strong> libre{totaux.libres > 1 ? 's' : ''}</span>
          {totaux.departs > 0 && <span className="is-depart"><strong>{totaux.departs}</strong> départ{totaux.departs > 1 ? 's' : ''} dans l’année</span>}
        </div>
        <span className="pa-barre" aria-hidden="true"><span style={{ width: `${taux}%` }} /></span>
      </div>

      <div className="pa-outils">
        <div className="segment" role="group" aria-label="Afficher">
          {filtres.map(([cle, libelle]) => (
            <button key={cle} type="button" aria-pressed={filtre === cle} onClick={() => setFiltre(cle)}>{libelle}</button>
          ))}
        </div>
        <label className="rf-search pa-recherche">
          <Search size={15} aria-hidden="true" />
          <input type="search" value={recherche} onChange={(event) => setRecherche(event.target.value)}
            placeholder="Agent, matricule ou poste" aria-label="Rechercher un agent, un matricule ou un poste" />
          {recherche && (
            <button type="button" className="org-clear" onClick={() => setRecherche('')} aria-label="Effacer la recherche"><X size={14} /></button>
          )}
        </label>
      </div>

      {postes.length === 0 && agents.length === 0 && <p className="rf-note">Aucun poste n’est défini ici.</p>}
      {(postes.length > 0 || agents.length > 0) && vus.length === 0 && autres.length === 0 && (
        <p className="rf-note">
          {filtre === 'libres' ? 'Aucune place libre ici : tous les postes sont pourvus.'
            : filtre === 'departs' ? 'Aucun départ annoncé dans l’année.'
              : 'Aucun agent ni poste ne correspond.'}
        </p>
      )}

      {Object.entries(groupes).map(([groupe, liste]) => (
        <div key={groupe || 'tout'} className="pa-groupe">
          {groupe && <h3>{groupe}</h3>}
          {liste.map(({ poste, occupants, libres }) => (
            <article key={poste.id} className={`pa-poste is-${String(poste.statut).toLowerCase()}`}>
              <header>
                <strong>{poste.intitule}</strong>
                <Sieges poste={poste} />
                <span className="pa-compte">{poste.occupes}/{poste.nombre_places}</span>
              </header>
              <ul>
                {occupants.map((agent) => {
                  const fonction = chefs?.get(String(agent.id));
                  return (
                    <li key={agent.id}>
                      <button type="button" className="pa-agent" onClick={() => onAgentClick?.(agent.id)}>
                        <span className={`pa-avatar avatar-type ${classeTypeEmploi(agent.type_emploi)}`}>
                          <PersonPhoto src={getEmployeePhotoUrl(agent.photo)} alt="" initials={getEmployeeInitials(agent)} />
                        </span>
                        <span className="pa-agent-texte">
                          <strong>{agent.prenom} {agent.nom}</strong>
                          <small>
                            {agent.matricule && <code>{agent.matricule}</code>}
                            <TypeEmploiBadge type={agent.type_emploi} />
                          </small>
                        </span>
                        <span className="pa-marques">
                          {fonction && <span className="is-chef">{fonction}</span>}
                          {agent.en_conge_jusquau && <span className="is-conge"><Palmtree size={12} aria-hidden="true" />En congé</span>}
                          {agent.depart_prevu && (
                            <span className="is-depart" title={natureDepart(agent.motif_depart) ? `Départ : ${natureDepart(agent.motif_depart)}` : undefined}>
                              <Hourglass size={12} aria-hidden="true" />Se libère le {formatJour(agent.depart_prevu)}
                              {natureDepart(agent.motif_depart).startsWith('mutation') ? ' (mutation)' : ''}
                            </span>
                          )}
                        </span>
                        <ChevronRight size={15} aria-hidden="true" className="pa-fleche" />
                      </button>
                    </li>
                  );
                })}
                {Array.from({ length: libres }, (_, index) => (
                  <li key={`libre-${index}`}>
                    {peutGerer ? (
                      <Link to={`/postes?poste=${poste.id}`} className="pa-libre is-lien" title={`Choisir un agent pour le poste ${poste.intitule}`}>
                        <span className="pa-avatar"><Armchair size={16} aria-hidden="true" /></span>
                        <span className="pa-agent-texte"><strong>Place libre</strong><small>Personne n’occupe cette place</small></span>
                        <span className="pa-action">Choisir un agent<ChevronRight size={14} aria-hidden="true" /></span>
                      </Link>
                    ) : (
                      <span className="pa-libre">
                        <span className="pa-avatar"><Armchair size={16} aria-hidden="true" /></span>
                        <span className="pa-agent-texte"><strong>Place libre</strong><small>Personne n’occupe cette place</small></span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {poste.statut === 'SE_LIBERE' && filtre !== 'libres' && (peutGerer ? (
                <Link className="pa-releve" to={`/postes?poste=${poste.id}`}>
                  <UserRoundSearch size={15} aria-hidden="true" /> Choisir un successeur
                </Link>
              ) : (
                <button type="button" className="pa-releve" onClick={() => setReleve(releve === poste.id ? null : poste.id)}
                  aria-expanded={releve === poste.id}>
                  <UserRoundSearch size={15} aria-hidden="true" /> Qui pourrait reprendre ce poste ?
                </button>
              ))}
              {releve === poste.id && (
                <div className="plan-releve">
                  <p>Agents de la même direction, classés selon ce qui les rapproche du poste. L’humain décide.</p>
                  <CandidatsReleve
                    posteId={poste.id}
                    renderAction={onAgentClick ? (agent) => (
                      <button type="button" className="rf-btn rf-btn-sm" onClick={() => onAgentClick(agent.id)}>Voir</button>
                    ) : undefined}
                  />
                </div>
              )}
            </article>
          ))}
        </div>
      ))}

      {autres.length > 0 && (
        <div className="pa-groupe">
          <h3>Sans poste enregistré</h3>
          <article className="pa-poste">
            <ul>
              {autres.map((agent) => (
                <li key={agent.id}>
                  <button type="button" className="pa-agent" onClick={() => onAgentClick?.(agent.id)}>
                    <span className={`pa-avatar avatar-type ${classeTypeEmploi(agent.type_emploi)}`}>
                      <PersonPhoto src={getEmployeePhotoUrl(agent.photo)} alt="" initials={getEmployeeInitials(agent)} />
                    </span>
                    <span className="pa-agent-texte">
                      <strong>{agent.prenom} {agent.nom}</strong>
                      <small>{agent.matricule && <code>{agent.matricule}</code>}{agent.poste || 'Poste non renseigné'}</small>
                    </span>
                    <span className="pa-marques">{chefs?.get(String(agent.id)) && <span className="is-chef">{chefs.get(String(agent.id))}</span>}</span>
                    <ChevronRight size={15} aria-hidden="true" className="pa-fleche" />
                  </button>
                </li>
              ))}
            </ul>
          </article>
        </div>
      )}
    </section>
  );
}
