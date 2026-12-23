/*
 * Le fil d'Ariane de la barre du haut : la section, puis la page.
 * Chaque maillon est { label, to? } ; le dernier est la page affichée.
 */
const PERSONNEL = { label: 'Personnel' };
const AGENTS = { label: 'Agents', to: '/agents' };
const CARRIERES = { label: 'Carrières', to: '/carrieres' };
const DOCUMENTS = { label: 'Documents', to: '/documents' };
const PARAMETRAGE = { label: 'Paramétrage', to: '/administration' };

const ADMINISTRATION = { label: 'Administration' };
const ESPACE = { label: 'Votre espace' };

const PAGES = [
  [/^\/dashboard$/, [{ label: 'Accueil' }]],
  [/^\/organisation$/, [{ label: 'Organisation' }]],
  [/^\/agents$/, [PERSONNEL, { label: 'Agents' }]],
  [/^\/agents\/[^/]+$/, [PERSONNEL, AGENTS, { label: 'Fiche agent' }]],
  [/^\/carrieres$/, [PERSONNEL, { label: 'Carrières' }]],
  [/^\/carrieres\/[^/]+\/analyse$/, [PERSONNEL, CARRIERES, { label: 'Analyse de carrière' }]],
  [/^\/postes$/, [PERSONNEL, { label: 'Gestion des postes' }]],
  [/^\/pieces-manquantes$/, [PERSONNEL, { label: 'Pièces manquantes' }]],
  [/^\/documents$/, [{ label: 'Documents' }]],
  [/^\/documents\/nouveau$/, [DOCUMENTS, { label: 'Nouveau document' }]],
  [/^\/archives$/, [DOCUMENTS, { label: 'Archives' }]],
  [/^\/administration$/, [{ label: 'Administration' }, { label: 'Paramétrage' }]],
  [/^\/administration\/demandes-inscription$/, [{ label: 'Administration' }, { label: 'Demandes d’inscription' }]],
  [/^\/administration\/directions$/, [ADMINISTRATION, PARAMETRAGE, { label: 'Directions' }]],
  [/^\/administration\/services$/, [ADMINISTRATION, PARAMETRAGE, { label: 'Services' }]],
  [/^\/administration\/divisions$/, [ADMINISTRATION, PARAMETRAGE, { label: 'Divisions' }]],
  [/^\/administration\/postes$/, [ADMINISTRATION, PARAMETRAGE, { label: 'Postes' }]],
  [/^\/administration\/parcours$/, [ADMINISTRATION, PARAMETRAGE, { label: 'Parcours' }]],
  [/^\/administration\/destinataires$/, [ADMINISTRATION, PARAMETRAGE, { label: 'Destinataires' }]],
  [/^\/administration\/pieces$/, [ADMINISTRATION, PARAMETRAGE, { label: 'Pièces justificatives' }]],
  [/^\/activites$/, [ESPACE, { label: 'Mes activités' }]],
  [/^\/activites\/\d+$/, [ADMINISTRATION, { label: 'Activités des agents', to: '/activites' }, { label: 'Activités du compte' }]],
  [/^\/profil$/, [ESPACE, { label: 'Mon profil' }]],
  [/^\/assistant$/, [{ label: 'Band’IAkam' }]],
];

/** Les maillons de l'adresse ; liste vide pour une page inconnue. */
export function filAriane(chemin, role) {
  const adresse = String(chemin || '').replace(/(.)\/+$/, '$1');
  // Le chef voit, sous /activites, les activités de tous les comptes.
  if (adresse === '/activites' && role === 'SPERS_CHEF') return [ADMINISTRATION, { label: 'Activités des agents' }];
  return PAGES.find(([motif]) => motif.test(adresse))?.[1] || [];
}

/* Le nom de la personne affichée, une fois son dossier chargé, pour le dernier maillon. */
let nomme = { chemin: '', label: '' };
const abonnes = new Set();

export function nommerPage(chemin, label) {
  nomme = { chemin, label };
  abonnes.forEach((prevenir) => prevenir());
}

export function suivreNomPage(prevenir) {
  abonnes.add(prevenir);
  return () => abonnes.delete(prevenir);
}

export const nomPage = () => nomme;
