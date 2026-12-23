// Agents en activité et anciens agents. Un agent parti (retraite, démission,
// décès…) n'est jamais supprimé : son dossier, sa carrière et ses documents
// restent consultables. Les listes de gestion courante montrent par défaut les
// agents en activité ; les anciens agents se retrouvent par le filtre « Anciens agents ».

/** Les valeurs du filtre porté par l'adresse (?presence=…). */
export const PRESENCES = ['actifs', 'partis', 'tous'];

/** Vrai pour un agent parti : à la retraite ou sorti du service pour un autre motif. */
export function estParti(agent) {
  return Boolean(agent?.date_depart || agent?.date_retraite);
}

/** Les agents de cette présence : actifs (en activité), partis ou tous. */
export function filtrerPresence(agents, presence) {
  const liste = Array.isArray(agents) ? agents : [];
  if (presence === 'tous') return liste;
  return liste.filter((agent) => (presence === 'partis' ? estParti(agent) : !estParti(agent)));
}

/** Le nombre d'agents de chaque présence, pour les pastilles. */
export function comptesPresence(agents) {
  const liste = Array.isArray(agents) ? agents : [];
  const partis = liste.filter(estParti).length;
  return { actifs: liste.length - partis, partis, tous: liste.length };
}
