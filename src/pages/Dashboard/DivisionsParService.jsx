import { useMemo, useRef, useState } from 'react';
import { Segmented } from '../../components/ui';

const NUMBER = new Intl.NumberFormat('fr-FR');
// Une couleur par direction, dans l'ordre fixe de la palette (jamais selon le rang).
const TEINTES = 4;
const VUES = [
  { value: 'diagramme', label: 'Diagramme' },
  { value: 'tableau', label: 'Tableau' },
];

function pluriel(nombre, singulier, plurielForme = `${singulier}s`) {
  return `${NUMBER.format(nombre)} ${nombre > 1 ? plurielForme : singulier}`;
}

/** « Division de la Gestion des Carrières » → « Gestion des Carrières » (le libellé dans la barre). */
function nomCourt(nom) {
  return String(nom || '').replace(/^Division (?:de la |de l['’]|du |des |de )/i, '');
}

function nomChef(structure) {
  const agent = structure?.chef?.agent;
  if (agent) return [agent.prenom, agent.nom].filter(Boolean).join(' ');
  return structure?.chef ? 'Poste libre' : 'Non désigné';
}

/**
 * Les divisions de chaque service, en barres découpées : un segment par division,
 * long de son effectif, suivi en hachures de ses places libres ; un premier
 * segment neutre compte les agents rattachés au service lui-même (son chef).
 * La couleur est celle de la direction. Survol ou focus : la fiche de la division.
 */
export default function DivisionsParService({ structure }) {
  const [vue, setVue] = useState('diagramme');
  const [survol, setSurvol] = useState(null);
  const zoneRef = useRef(null);

  const lignes = useMemo(() => structure.flatMap((direction, rang) => direction.services.map((service) => {
    const dansDivisions = service.divisions.reduce((total, division) => total + division.effectif, 0);
    const libresDivisions = service.divisions.reduce((total, division) => total + division.places_libres, 0);
    return {
      direction,
      teinte: (rang % TEINTES) + 1,
      service,
      auService: Math.max(0, service.effectif - dansDivisions),
      libresAuService: Math.max(0, service.places_libres - libresDivisions),
      total: service.effectif + service.places_libres,
    };
  })), [structure]);

  const maximum = Math.max(1, ...lignes.map((ligne) => ligne.total));
  const largeur = (nombre) => `${(nombre / maximum) * 100}%`;

  function montrer(event, contenu) {
    const zone = zoneRef.current?.getBoundingClientRect();
    const cible = event.currentTarget.getBoundingClientRect();
    if (!zone) return;
    setSurvol({
      ...contenu,
      x: Math.min(Math.max(cible.left - zone.left + cible.width / 2, 120), zone.width - 120),
      y: cible.top - zone.top,
    });
  }

  if (lignes.length === 0) {
    return <div className="dash-chart-empty">Aucun service n’est enregistré.</div>;
  }

  return (
    <div className="dash-divisions">
      <div className="dash-divisions-outils">
        <ul className="dash-divisions-legende" aria-label="Légende">
          {structure.map((direction, rang) => (
            <li key={direction.id}>
              <i className={`dash-teinte-${(rang % TEINTES) + 1}`} aria-hidden="true" />
              {direction.nom}
            </li>
          ))}
          <li><i className="is-service" aria-hidden="true" />Rattachés au service</li>
          <li><i className="is-libre" aria-hidden="true" />Place libre</li>
        </ul>
        <Segmented label="Affichage des divisions" options={VUES} value={vue} onChange={setVue} />
      </div>

      {vue === 'tableau' ? (
        <div className="dash-divisions-table-wrap">
          <table className="dash-divisions-table">
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Division</th>
                <th scope="col">Chef</th>
                <th scope="col" className="is-num">Agents</th>
                <th scope="col" className="is-num">Places libres</th>
              </tr>
            </thead>
            <tbody>
              {lignes.flatMap(({ service }) => service.divisions.map((division, index) => (
                <tr key={division.id}>
                  {index === 0 && <th scope="rowgroup" rowSpan={service.divisions.length}>{service.nom}</th>}
                  <td>{division.nom}</td>
                  <td>{nomChef(division)}</td>
                  <td className="is-num">{NUMBER.format(division.effectif)}</td>
                  <td className="is-num">{NUMBER.format(division.places_libres)}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="dash-divisions-zone" ref={zoneRef} onMouseLeave={() => setSurvol(null)}>
          {lignes.map(({ direction, teinte, service, auService, libresAuService }, index) => (
            <div key={service.id} className="dash-divisions-ligne">
              {(index === 0 || lignes[index - 1].direction.id !== direction.id) && (
                <p className="dash-divisions-direction">{direction.nom}</p>
              )}
              <div className="dash-divisions-service">
                <strong>{service.nom}</strong>
                <small>{pluriel(service.effectif, 'agent')} · {pluriel(service.divisions.length, 'division')}</small>
              </div>
              <div className="dash-divisions-barre" role="list" aria-label={`Divisions du ${service.nom}`}>
                {auService + libresAuService > 0 && (
                  <button
                    type="button"
                    role="listitem"
                    className="dash-segment is-service"
                    style={{ width: largeur(auService + libresAuService) }}
                    aria-label={`${service.nom}, rattachés au service : ${pluriel(auService, 'agent')}`}
                    onMouseEnter={(event) => montrer(event, {
                      titre: `${service.nom} (hors divisions)`,
                      chef: `Chef de service : ${nomChef(service)}`,
                      agents: auService,
                      libres: libresAuService,
                    })}
                    onFocus={(event) => montrer(event, {
                      titre: `${service.nom} (hors divisions)`,
                      chef: `Chef de service : ${nomChef(service)}`,
                      agents: auService,
                      libres: libresAuService,
                    })}
                    onBlur={() => setSurvol(null)}
                  >
                    <span className="dash-segment-plein" style={{ flexGrow: auService }} />
                    {libresAuService > 0 && <span className="dash-segment-libre" style={{ flexGrow: libresAuService }} />}
                  </button>
                )}
                {service.divisions.map((division, rangDivision) => {
                  const fiche = {
                    titre: division.nom,
                    chef: `Chef de division : ${nomChef(division)}`,
                    agents: division.effectif,
                    libres: division.places_libres,
                    postes: division.postes,
                    description: division.description,
                  };
                  return (
                    <button
                      key={division.id}
                      type="button"
                      role="listitem"
                      className={`dash-segment dash-teinte-${teinte}${rangDivision % 2 ? ' is-pair' : ''}${survol?.titre === division.nom ? ' is-actif' : ''}`}
                      style={{ width: largeur(division.effectif + division.places_libres) }}
                      aria-label={`${division.nom} : ${pluriel(division.effectif, 'agent')}, ${pluriel(division.places_libres, 'place libre', 'places libres')}, chef ${nomChef(division)}`}
                      onMouseEnter={(event) => montrer(event, fiche)}
                      onFocus={(event) => montrer(event, fiche)}
                      onBlur={() => setSurvol(null)}
                    >
                      {division.effectif > 0 && (
                        <span className="dash-segment-plein" style={{ flexGrow: division.effectif }}>
                          <span className="dash-segment-texte">{nomCourt(division.nom)}</span>
                        </span>
                      )}
                      {division.places_libres > 0 && (
                        <span className="dash-segment-libre" style={{ flexGrow: division.places_libres }} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {survol && (
            <div className="dash-divisions-bulle" style={{ left: survol.x, top: survol.y }} role="status">
              <strong>{survol.titre}</strong>
              <span>{survol.chef}</span>
              <dl>
                <div><dt>Agents</dt><dd>{NUMBER.format(survol.agents)}</dd></div>
                {survol.postes != null && <div><dt>Postes</dt><dd>{NUMBER.format(survol.postes)}</dd></div>}
                <div><dt>Places libres</dt><dd>{NUMBER.format(survol.libres)}</dd></div>
              </dl>
              {survol.description && <p>{survol.description}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
