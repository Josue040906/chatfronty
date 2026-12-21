import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { getAgents } from '../../api/agents';
import { getEmployeeInitials, getEmployeePhotoUrl } from '../../utils/employee';
import { formatJour } from '../../utils/documentCycle';
import PersonPhoto from '../agents/PersonPhoto';

const normaliser = (texte) => String(texte || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const TYPES = [
  { value: '', label: 'Type d’emploi' },
  { value: 'Fonctionnaire', label: 'Fonctionnaires' },
  { value: 'Agent contractuel', label: 'Contractuels' },
  { value: 'Stagiaire', label: 'Stagiaires' },
];

/** Les choix d'un filtre, sans doublon, triés par nom : [{ id, nom }]. */
function options(agents, cleId, cleNom) {
  const vus = new Map();
  agents.forEach((agent) => {
    if (agent[cleId] != null && agent[cleNom] && !vus.has(agent[cleId])) vus.set(agent[cleId], agent[cleNom]);
  });
  return [...vus].map(([id, nom]) => ({ id, nom })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/**
 * Choisir l'agent pour un poste, sans avoir à connaître son nom : la liste des
 * agents en activité s'ouvre dès le clic, rangée du plus proche du poste au plus
 * éloigné (même division, même service, même direction, ailleurs). Des filtres
 * (direction, service, division, type d'emploi, « peut diriger » pour un poste de
 * chef) et la saisie l'affinent. Flèches et Entrée pour choisir au clavier.
 */
export default function SelecteurAgent({ poste, exclus, suggestions = [], onChoisir, disabled, focusAuto }) {
  const [agents, setAgents] = useState(null);
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState('');
  const [filtres, setFiltres] = useState({ direction: '', service: '', division: '', type: '' });
  const [dirigeants, setDirigeants] = useState(Boolean(poste.responsable));
  const [actif, setActif] = useState(0);
  const racine = useRef(null);
  const champ = useId();
  const liste = useId();

  useEffect(() => {
    let vivant = true;
    getAgents().then((tous) => { if (vivant) setAgents(tous); }).catch(() => { if (vivant) setAgents([]); });
    return () => { vivant = false; };
  }, []);

  // Un clic ailleurs dans la fenêtre referme la liste.
  useEffect(() => {
    if (!ouvert) return undefined;
    function ailleurs(event) {
      if (racine.current && !racine.current.contains(event.target)) setOuvert(false);
    }
    document.addEventListener('mousedown', ailleurs);
    return () => document.removeEventListener('mousedown', ailleurs);
  }, [ouvert]);

  const enActivite = useMemo(() => (agents || [])
    .filter((agent) => !agent.date_depart && !agent.date_retraite && !exclus.has(agent.id)), [agents, exclus]);

  // Les choix de chaque filtre dépendent du filtre au-dessus (direction → service → division).
  const directions = useMemo(() => options(enActivite, 'direction_id', 'direction'), [enActivite]);
  const services = useMemo(() => options(enActivite
    .filter((a) => !filtres.direction || String(a.direction_id) === filtres.direction), 'service_id', 'service'), [enActivite, filtres.direction]);
  const divisions = useMemo(() => options(enActivite
    .filter((a) => !filtres.service || String(a.service_id) === filtres.service)
    .filter((a) => !filtres.direction || String(a.direction_id) === filtres.direction), 'division_id', 'division'),
  [enActivite, filtres.direction, filtres.service]);

  const rangSuggestion = useMemo(() => new Map(suggestions.map((agent, index) => [agent.id, index + 1])), [suggestions]);

  const groupes = useMemo(() => {
    const recherche = normaliser(saisie.trim());
    const retenus = enActivite
      .filter((a) => !filtres.direction || String(a.direction_id) === filtres.direction)
      .filter((a) => !filtres.service || String(a.service_id) === filtres.service)
      .filter((a) => !filtres.division || String(a.division_id) === filtres.division)
      .filter((a) => !filtres.type || a.type_emploi === filtres.type)
      .filter((a) => !dirigeants || a.peut_diriger !== false)
      .filter((a) => !recherche || normaliser(
        `${a.prenom} ${a.nom} ${a.matricule} ${a.poste} ${a.service} ${a.division} ${a.grade_code} ${a.grade_libelle}`,
      ).includes(recherche));
    // Du plus proche du poste au plus éloigné.
    const proximite = (a) => {
      if (poste.division && a.division === poste.division && a.service_id === poste.service_id) return 0;
      if (a.service_id === poste.service_id) return 1;
      if (a.direction_id != null && a.direction_id === poste.direction_id) return 2;
      return 3;
    };
    const titres = [
      `Même division${poste.division ? ` · ${poste.division}` : ''}`,
      `Même service${poste.service ? ` · ${poste.service}` : ''}`,
      `Même direction${poste.direction ? ` · ${poste.direction}` : ''}`,
      'Autres structures',
    ];
    const ranges = [[], [], [], []];
    retenus.forEach((agent) => ranges[proximite(agent)].push(agent));
    return ranges
      .map((membres, index) => ({
        titre: titres[index],
        membres: membres.sort((a, b) => (rangSuggestion.get(a.id) || 99) - (rangSuggestion.get(b.id) || 99)
          || `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr')),
      }))
      .filter((groupe) => groupe.membres.length > 0);
  }, [enActivite, filtres, dirigeants, saisie, poste, rangSuggestion]);

  const visibles = groupes.flatMap((groupe) => groupe.membres);
  const actifBorne = Math.min(actif, Math.max(visibles.length - 1, 0));

  function filtrer(cle, valeur) {
    setFiltres((courants) => {
      const suivants = { ...courants, [cle]: valeur };
      // Changer de niveau au-dessus remet à zéro les niveaux en dessous.
      if (cle === 'direction') { suivants.service = ''; suivants.division = ''; }
      if (cle === 'service') suivants.division = '';
      return suivants;
    });
    setActif(0);
    setOuvert(true);
  }

  function choisir(agent) {
    onChoisir(agent.id, agent);
    setSaisie('');
    setOuvert(false);
  }

  function clavier(event) {
    if (event.key === 'Escape') {
      if (ouvert) { event.stopPropagation(); setOuvert(false); }
      return;
    }
    if (!visibles.length) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setOuvert(true);
      setActif((index) => (index + 1) % visibles.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActif((index) => (index - 1 + visibles.length) % visibles.length);
    } else if (event.key === 'Enter' && ouvert) {
      event.preventDefault();
      choisir(visibles[actifBorne]);
    }
  }

  let position = -1;
  return (
    <div className="selecteur-agent" ref={racine}>
      <label htmlFor={champ} className="selecteur-agent-titre">Choisir un agent</label>
      <div className="selecteur-agent-champ">
        <Search size={18} aria-hidden="true" />
        <input
          id={champ}
          type="search"
          role="combobox"
          aria-expanded={ouvert}
          aria-controls={liste}
          aria-autocomplete="list"
          aria-activedescendant={ouvert && visibles.length ? `${liste}-${actifBorne}` : undefined}
          value={saisie}
          placeholder="Parcourez la liste, ou tapez un nom, un matricule, un poste, un grade…"
          autoComplete="off"
          autoFocus={focusAuto}
          disabled={disabled}
          onFocus={() => setOuvert(true)}
          onClick={() => setOuvert(true)}
          onChange={(event) => { setSaisie(event.target.value); setActif(0); setOuvert(true); }}
          onKeyDown={clavier}
        />
      </div>

      {ouvert && (
        <div className="selecteur-agent-panneau">
          <div className="selecteur-agent-filtres">
            <select aria-label="Direction" value={filtres.direction} onChange={(e) => filtrer('direction', e.target.value)}>
              <option value="">Direction</option>
              {directions.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
            </select>
            <select aria-label="Service" value={filtres.service} onChange={(e) => filtrer('service', e.target.value)}>
              <option value="">Service</option>
              {services.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
            </select>
            <select aria-label="Division" value={filtres.division} onChange={(e) => filtrer('division', e.target.value)}>
              <option value="">Division</option>
              {divisions.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
            </select>
            <select aria-label="Type d’emploi" value={filtres.type} onChange={(e) => filtrer('type', e.target.value)}>
              {TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            {poste.responsable && (
              <label className="selecteur-agent-case">
                <input type="checkbox" checked={dirigeants} onChange={(e) => { setDirigeants(e.target.checked); setActif(0); }} />
                Peut diriger
              </label>
            )}
            <span className="selecteur-agent-compte" aria-live="polite">
              {agents ? `${visibles.length} agent${visibles.length > 1 ? 's' : ''}` : 'Chargement…'}
            </span>
          </div>

          <ul id={liste} role="listbox" className="selecteur-agent-liste" aria-label="Agents">
            {agents && visibles.length === 0 && (
              <li className="selecteur-agent-vide" role="presentation">Aucun agent ne correspond à ces filtres.</li>
            )}
            {groupes.map((groupe) => (
              <li key={groupe.titre} role="presentation">
                <p className="selecteur-agent-groupe">{groupe.titre} <span>{groupe.membres.length}</span></p>
                <ul role="presentation">
                  {groupe.membres.map((agent) => {
                    position += 1;
                    const index = position;
                    const rang = rangSuggestion.get(agent.id);
                    return (
                      <li
                        key={agent.id}
                        id={`${liste}-${index}`}
                        role="option"
                        aria-selected={index === actifBorne}
                        className={`selecteur-agent-ligne${index === actifBorne ? ' is-actif' : ''}`}
                        onMouseEnter={() => setActif(index)}
                        onMouseDown={(event) => { event.preventDefault(); choisir(agent); }}
                      >
                        <span className="selecteur-agent-photo" aria-hidden="true">
                          <PersonPhoto src={getEmployeePhotoUrl(agent.photo)} alt="" initials={getEmployeeInitials(agent)} />
                        </span>
                        <span className="selecteur-agent-texte">
                          <strong>{agent.prenom} {agent.nom}</strong>
                          <small>{[agent.poste, agent.division || agent.service].filter(Boolean).join(' · ')}</small>
                        </span>
                        <span className="selecteur-agent-marques">
                          {rang && <span className="is-suggere">Suggéré n°{rang}</span>}
                          {agent.en_conge_jusquau && <span className="is-conge">En congé jusqu’au {formatJour(agent.en_conge_jusquau)}</span>}
                          {poste.responsable && agent.peut_diriger === false && <span className="is-alerte">Ne peut pas diriger</span>}
                        </span>
                        <span className="selecteur-agent-grade">
                          {agent.grade_code}{agent.indice ? ` · ${agent.indice}` : ''}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
