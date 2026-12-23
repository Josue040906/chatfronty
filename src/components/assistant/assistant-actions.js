// Actions de Bandy (champ `actions` de sa réponse). Une page est proposée par
// un bouton, ou ouverte aussitôt quand l'utilisateur l'a demandé (`ouvrir`) ;
// formulaires et tâches à confirmer attendent toujours l'utilisateur. Le garde
// de routes du front comme l'API restent juges des droits.

import { getNavigableAgents } from './assistant-agents';
import { formatJours } from '../../utils/documentCycle';

// Une route interne de l'application : un seul « / » initial, sans schéma,
// sans espace ni barre oblique inverse. Rien d'autre n'est jamais suivi.
const INTERNAL_ROUTE = /^\/(?!\/)[^\s\\]*$/;

const ROUTE_LABELS = [
  { pattern: /^\/agents\/\d+$/, label: 'Ouvrir la fiche de l’agent' },
  { pattern: /^\/agents$/, label: 'Ouvrir la liste des agents' },
  { pattern: /^\/documents$/, label: 'Ouvrir les documents' },
  { pattern: /^\/archives$/, label: 'Ouvrir les archives' },
  // Pour le chef, /activites montre les activités de tous les utilisateurs.
  { pattern: /^\/activites$/, label: 'Ouvrir les activités' },
  { pattern: /^\/activites\/\d+$/, label: 'Ouvrir les activités de cet utilisateur' },
  { pattern: /^\/postes$/, label: 'Ouvrir la Gestion des postes' },
  { pattern: /^\/pieces-manquantes$/, label: 'Ouvrir les pièces manquantes' },
  { pattern: /^\/administration\/demandes-inscription$/, label: 'Ouvrir les inscriptions' },
];

export function isInternalRoute(route) {
  return typeof route === 'string' && INTERNAL_ROUTE.test(route) && !route.includes('://');
}

const AGENT_RECORD = /^\/agents\/\d+$/;

/**
 * Le paramètre « nom » d'une navigation sert seulement au libellé du bouton
 * (« Ouvrir la fiche de Hery Randria ») : il est retiré de l'adresse ouverte.
 */
function navigationTarget(route, knownNames = new Map()) {
  const [path, query = ''] = route.split('?');
  const params = new URLSearchParams(query);
  // Sans « nom », le nom de l'agent trouvé par la recherche du même tour.
  const name = ((params.get('nom') || '').trim() || knownNames.get(path) || '').slice(0, 80);
  params.delete('nom');
  const rest = params.toString();
  const label = name && AGENT_RECORD.test(path)
    ? `Ouvrir la fiche de ${name}`
    : path === '/agents' && params.has('recherche')
      ? 'Voir ces agents dans la page Agents'
      : path === '/agents' && params.get('presence') === 'partis'
        ? 'Voir les anciens agents'
      : path === '/postes' && params.has('poste')
        ? 'Ouvrir ce poste dans la Gestion des postes'
      : (path === '/documents' || path === '/archives') && params.has('document')
        ? 'Ouvrir cette demande'
      : path === '/documents' && rest
        ? 'Voir ces demandes dans Documents'
      : path === '/archives' && rest
        ? 'Voir ces demandes dans les archives'
      : ROUTE_LABELS.find(({ pattern }) => pattern.test(path))?.label || 'Ouvrir la page';
  return { route: rest ? `${path}?${rest}` : path, label };
}

/**
 * Éléments « À faire » affichables : un libellé, un nombre positif et une
 * route interne. L'API décide de ce qui est listé ; le front ne fait que
 * l'afficher, sans rien suivre d'autre qu'une route de l'application.
 */
export function getTodoItems(elements) {
  if (!Array.isArray(elements)) {
    return [];
  }
  return elements
    .filter((element) => typeof element?.libelle === 'string' && element.libelle.trim()
      && Number.isSafeInteger(element.nombre) && element.nombre > 0
      && isInternalRoute(element.route))
    .map(({ code, libelle, nombre, route }) => ({ code, label: libelle.trim(), count: nombre, route }));
}

const UUID = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** « dateEffetSouhaitee » → « Date effet souhaitee » : libellé lisible d'un champ. */
function fieldLabel(name) {
  const words = name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

// Ce que fait le bouton de confirmation, dit en clair selon l'outil.
const CONFIRM_LABELS = { create_document_draft: 'Créer le brouillon' };

/**
 * Tâches confirmées : rien n'est exécuté tant que l'utilisateur n'a pas
 * cliqué « Confirmer ». La carte récapitule ce qui sera envoyé.
 */
export function getConfirmationActions(actions) {
  if (!Array.isArray(actions)) {
    return [];
  }
  return actions
    .filter((action) => action?.type === 'CONFIRM' && UUID.test(action.confirmationId || ''))
    .map((action) => {
      // Le résumé vérifié par l'API (aperçu) dit en clair ce qui sera créé ;
      // sans lui, la carte montre les champs envoyés.
      const verified = isPlainObject(action.summary) && Object.keys(action.summary).length > 0;
      const details = Object.entries(verified ? action.summary : (isPlainObject(action.fields) ? action.fields : {}))
        .filter(([, value]) => ['string', 'number', 'boolean'].includes(typeof value))
        .map(([name, value]) => ({ label: verified ? name : fieldLabel(name), value: String(value) }));
      // Le type de document sert de titre à la carte ; il n'est pas répété dans les détails.
      const titre = details.find(({ label }) => label === 'Document');
      return {
        confirmationId: action.confirmationId,
        status: 'pending',
        outcome: '',
        verified,
        title: titre?.value || 'Action à confirmer',
        confirmLabel: CONFIRM_LABELS[action.tool] || 'Confirmer',
        details: titre ? details.filter((detail) => detail !== titre) : details,
      };
    });
}

/** Message affiché après le clic « Confirmer », d'après la réponse de Bandy. */
export function confirmationOutcomeMessage(outcome) {
  if (outcome?.status === 'CONFIRMED') {
    return 'Action confirmée et exécutée.';
  }
  const refusal = outcome?.result?.message;
  const detail = typeof refusal === 'string'
    ? refusal
    : typeof refusal?.message === 'string' ? refusal.message : '';
  return detail ? `Action refusée : ${detail}` : 'Action refusée par l’application.';
}

const PREPARED_LABELS = [
  { pattern: /^\/agents\/\d+$/, label: 'Ouvrir la modification préremplie' },
  { pattern: /^\/agents$/, label: 'Ouvrir la création d’agent préremplie' },
  { pattern: /^\/documents\/nouveau$/, label: 'Ouvrir le nouveau document prérempli' },
  { pattern: /^\/carrieres\/\d+\/analyse$/, label: 'Ouvrir le diplôme prérempli' },
];

/**
 * Tâches préparées : un formulaire à ouvrir, prérempli avec les seuls champs
 * proposés. Rien n'est enregistré avant la validation de l'utilisateur.
 */
export function getPreparedActions(actions) {
  if (!Array.isArray(actions)) {
    return [];
  }
  return actions
    .filter((action) => action?.type === 'PREPARE'
      && isInternalRoute(action.route)
      && action.fields
      && typeof action.fields === 'object'
      && !Array.isArray(action.fields)
      && Object.keys(action.fields).length > 0)
    .map((action) => ({
      route: action.route,
      fields: action.fields,
      label: PREPARED_LABELS.find(({ pattern }) => pattern.test(action.route.split('?')[0]))
        ?.label || 'Ouvrir le formulaire prérempli',
    }));
}

/**
 * Pages affichables, une seule par route : les navigations (NAVIGATE) et les
 * vues des consultations (VIEW : la page qui montre le résultat, avec les
 * mêmes filtres). types choisit lesquelles. knownAgents (les agents de la
 * recherche du même tour) donne le nom d'un agent dont Bandy n'a pas transmis
 * le nom. `open` : l'utilisateur a demandé d'y aller.
 */
export function getNavigationActions(actions, knownAgents = [], types = ['NAVIGATE']) {
  if (!Array.isArray(actions)) {
    return [];
  }
  const knownNames = new Map(knownAgents.map((agent) => [`/agents/${agent.id}`, agent.name]));
  const routes = new Map();
  for (const action of actions) {
    if (!types.includes(action?.type) || !isInternalRoute(action.route)) {
      continue;
    }
    const target = { ...navigationTarget(action.route, knownNames), ...(action.ouvrir === true ? { open: true } : {}) };
    const existing = routes.get(target.route);
    if (!existing) {
      routes.set(target.route, target);
    } else if (target.open) {
      existing.open = true;
    }
  }
  return [...routes.values()];
}

/**
 * La page que Band'IAkam ouvre aussitôt avec sa réponse : la première que
 * l'utilisateur a demandé d'ouvrir. Seulement à la réception de la réponse,
 * jamais en relisant une conversation.
 */
export function getPageToOpen(reply) {
  return reply?.navigation?.find((action) => action.open)?.route || null;
}

// Au-delà de ce nombre d'agents trouvés par un filtrage, la bulle ne montre
// plus de cartes : elle propose la liste complète sur la page Agents.
export const MAX_AGENT_CARDS = 4;
// Ce qui ne filtre pas : pagination, tri et répartition (statistiques).
const NON_FILTER_KEYS = ['limit', 'offset', 'sortBy', 'sortDirection', 'groupBy', 'measures'];

/**
 * Lien vers la page Agents restreinte au résultat du dernier filtrage
 * (critères sans similarité de nom), quand il dépasse MAX_AGENT_CARDS.
 * La page relance elle-même les mêmes critères auprès de l'API : la liste
 * affichée est toujours celle que l'API calcule, jamais une copie.
 */
export function getFilteredListAction(toolResults) {
  const search = Array.isArray(toolResults)
    ? toolResults.filter((toolResult) => toolResult?.name === 'search_agents').at(-1)
    : null;
  const total = search?.result?.total;
  const agents = Array.isArray(search?.result?.agents) ? search.result.agents : [];
  const isFilter = agents.every((agent) => !Number.isFinite(agent?.score_correspondance));
  if (!Number.isSafeInteger(total) || total <= MAX_AGENT_CARDS || !isFilter) {
    return null;
  }
  let criteria;
  try {
    criteria = JSON.parse(search.arguments?.criteriaJson);
  } catch {
    return null;
  }
  // Sans critère positif (une statistique sur tous les agents), la liste
  // complète est déjà la page Agents : aucun lien restreint à proposer.
  const hasCriterion = ['must', 'should']
    .some((key) => Array.isArray(criteria?.[key]) && criteria[key].length > 0);
  if (!hasCriterion || Array.isArray(criteria)) {
    return null;
  }
  NON_FILTER_KEYS.forEach((key) => delete criteria[key]);
  return {
    route: `/agents?recherche=${encodeURIComponent(JSON.stringify(criteria))}`,
    label: `Voir les ${total} agents dans la liste`,
  };
}

const MAX_STATISTIC_ROWS = 20;
const COLUMN_PREFIXES = { moyenne: 'Moyenne', minimum: 'Minimum', maximum: 'Maximum', somme: 'Somme' };

/** « diplomes.niveau » → « Niveau (diplomes) », « moyenne_age » → « Moyenne age », « nombre » → « Agents ». */
function columnLabel(key) {
  if (key === 'nombre') {
    return 'Agents';
  }
  const [list, field] = key.includes('.') ? key.split('.') : [null, key];
  const [first, ...rest] = field.split('_');
  const words = [COLUMN_PREFIXES[first] || first, ...rest].join(' ');
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  return list ? `${label} (${list})` : label;
}

/**
 * Tableau d'une répartition (search_agents en mode GROUP) : les chiffres
 * viennent tels quels de l'API ; un groupe sans valeur est « Non renseigné ».
 */
export function getStatistics(toolResults) {
  const grouped = Array.isArray(toolResults)
    ? toolResults.filter((toolResult) => toolResult?.name === 'search_agents'
      && Array.isArray(toolResult.result?.groupes) && toolResult.result.groupes.length > 0).at(-1)
    : null;
  if (!grouped) {
    return null;
  }
  const groups = grouped.result.groupes.filter((group) => group && typeof group === 'object');
  const keys = Object.keys(groups[0] || {});
  if (keys.length === 0) {
    return null;
  }
  const cell = (value) => (value === null || value === undefined || value === ''
    ? 'Non renseigné'
    : String(value));
  return {
    columns: keys.map(columnLabel),
    rows: groups.slice(0, MAX_STATISTIC_ROWS).map((group) => keys.map((key) => cell(group[key]))),
    hiddenRows: Math.max(0, groups.length - MAX_STATISTIC_ROWS),
    total: Number.isSafeInteger(grouped.result.total) ? grouped.result.total : null,
  };
}

const plural = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// Ce que Bandy a consulté, en mots de l'utilisateur ; un outil absent de cette liste n'est pas cité.
const TOOL_TRACES = {
  search_agents: (result) => (Number.isSafeInteger(result?.total)
    ? `Recherche d’agents · ${plural(result.total, 'résultat')}` : 'Recherche d’agents'),
  get_agent_profile: () => 'Fiche d’agent',
  get_my_profile: () => 'Ton profil',
  get_my_activities: () => 'Tes activités',
  get_users_activity: (result) => (Array.isArray(result)
    ? `Activité des utilisateurs · ${plural(result.length, 'compte')}` : 'Activité des utilisateurs'),
  get_user_activities: (result) => (result?.prenom || result?.nom
    ? `Activités de ${[result.prenom, result.nom].filter(Boolean).join(' ')}` : 'Activités d’un utilisateur'),
  get_my_tasks: () => 'Le point du jour',
  get_organization_info: () => 'Organisation',
  list_documents: (result) => {
    const total = Array.isArray(result) ? result.length : result?.Count ?? result?.value?.length;
    return Number.isSafeInteger(total) ? `Demandes · ${total}` : 'Demandes';
  },
  list_document_types: () => 'Types de demande',
  list_diploma_options: () => 'Référentiel des diplômes',
  simulate_career: () => 'Simulation de carrière',
  check_titularisation: () => 'Conditions de titularisation',
  get_pending_registrations: (result) => (Array.isArray(result)
    ? `Inscriptions en attente · ${result.length}` : 'Inscriptions en attente'),
  get_agent_leaves: (result) => (Number.isFinite(Number(result?.solde)) && result?.solde !== null
    ? `Congés · solde ${formatJours(result.solde)} j` : 'Congés'),
  list_scheduled_decisions: (result) => {
    const total = Array.isArray(result) ? result.length : result?.Count ?? result?.value?.length;
    return Number.isSafeInteger(total) ? `Décisions programmées · ${total}` : 'Décisions programmées';
  },
  get_career_operations: (result) => {
    const gelees = Array.isArray(result?.operations) ? result.operations.filter((etat) => etat?.gel).length : 0;
    return gelees > 0 ? `Opérations de carrière · ${plural(gelees, 'gelée')}` : 'Opérations de carrière';
  },
  search_documentation: (result) => (Array.isArray(result?.passages) && result.passages.length === 0
    ? 'Documentation · rien de documenté' : 'Documentation'),
};

/** « Recherche d’agents · 2 résultats · Fiche d’agent » : les sources de la réponse, sans doublon. */
export function getToolTrace(toolResults) {
  if (!Array.isArray(toolResults)) {
    return [];
  }
  const traces = [];
  for (const toolResult of toolResults) {
    const trace = TOOL_TRACES[toolResult?.name]?.(toolResult.result);
    const base = trace?.split(' · ')[0];
    const index = traces.findIndex((existing) => existing.split(' · ')[0] === base);
    if (!trace) {
      continue;
    }
    if (index === -1) {
      traces.push(trace);
    } else {
      traces[index] = trace; // le dernier appel du même outil fait foi
    }
  }
  return traces;
}

/**
 * Les passages de documentation trouvés pour cette réponse, sans doublon :
 * le document, la section et, pour un texte officiel, sa référence.
 */
export function getDocumentationSources(toolResults) {
  if (!Array.isArray(toolResults)) {
    return [];
  }
  const sources = [];
  for (const toolResult of toolResults) {
    if (toolResult?.name !== 'search_documentation' || !Array.isArray(toolResult.result?.passages)) {
      continue;
    }
    for (const passage of toolResult.result.passages) {
      if (typeof passage?.document !== 'string' || !passage.document.trim()) {
        continue;
      }
      const cle = `${passage.document}|${passage.section || ''}`;
      if (sources.some((source) => source.cle === cle)) {
        continue;
      }
      sources.push({
        cle,
        document: passage.document.trim(),
        section: typeof passage.section === 'string' ? passage.section.trim() : '',
        reference: typeof passage.reference === 'string' ? passage.reference.trim() : '',
        officiel: passage.nature === 'TEXTE_OFFICIEL',
      });
    }
  }
  return sources.slice(0, 6);
}

/**
 * Une sélection demandée : la dernière recherche d'agents a été limitée à
 * MAX_AGENT_CARDS agents ou moins (« donne-m'en 3 ») et en a renvoyé. Ses
 * cartes s'affichent alors même si le total dépasse ce seuil ; le bouton de
 * la liste complète reste proposé à côté.
 */
function isRequestedSelection(toolResults) {
  const search = Array.isArray(toolResults)
    ? toolResults.filter((toolResult) => toolResult?.name === 'search_agents').at(-1)
    : null;
  const agents = search?.result?.agents;
  if (!Array.isArray(agents) || agents.length === 0 || agents.length > MAX_AGENT_CARDS) {
    return false;
  }
  try {
    const limit = JSON.parse(search.arguments?.criteriaJson)?.limit;
    return Number.isSafeInteger(limit) && limit > 0 && limit <= MAX_AGENT_CARDS;
  } catch {
    return false;
  }
}

/**
 * Ce que la bulle de Bandy affiche sous son texte. Quand Bandy propose une
 * action (ouvrir une page, une tâche préparée ou à confirmer), la recherche
 * qui a servi à trouver les agents n'est qu'une étape intermédiaire : ses
 * cartes ne sont pas montrées, pour que les boutons proposés soient les seuls
 * à suivre. De même quand un filtrage trouve trop d'agents pour des cartes :
 * le bouton de la liste complète les remplace.
 */
export function buildBandyReply(response) {
  const prepared = getPreparedActions(response?.actions);
  const confirmations = getConfirmationActions(response?.actions);
  const found = getNavigableAgents(response?.toolResults, response?.message);
  const proposed = getNavigationActions(response?.actions, found);
  // Les vues accompagnent un résultat : elles ne remplacent pas les cartes d'agents.
  const views = getNavigationActions(response?.actions, found, ['VIEW'])
    .filter((view) => !proposed.some(({ route }) => route === view.route));
  // Bandy a déjà proposé la page Agents restreinte à une recherche : pas de second bouton.
  const listProposed = proposed.some(({ route }) => /^\/agents\?(.*&)?recherche=/.test(route));
  const filteredList = listProposed ? null : getFilteredListAction(response?.toolResults);
  const navigation = [...(filteredList ? [filteredList] : []), ...proposed, ...views];
  const proposesAction = proposed.length > 0 || filteredList !== null
    || prepared.length > 0 || confirmations.length > 0;
  // Seul le bouton de la liste complète est proposé, et l'utilisateur a demandé quelques agents : on les montre.
  const selection = proposed.length === 0 && prepared.length === 0 && confirmations.length === 0
    && isRequestedSelection(response?.toolResults);
  return {
    statistics: getStatistics(response?.toolResults),
    trace: getToolTrace(response?.toolResults),
    sources: getDocumentationSources(response?.toolResults),
    agents: proposesAction && !selection ? [] : found,
    navigation,
    prepared,
    confirmations,
  };
}
