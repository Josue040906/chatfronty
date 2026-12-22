/**
 * Les comptes SYGPERS sont réservés au Service du Personnel : l'API ferme
 * automatiquement le compte d'un agent qui le quitte (mutation vers un autre
 * service, retraite, départ), au jour où l'opération s'applique.
 *
 * Un agent qui a un compte actif est forcément au Service du Personnel : le
 * quitter, c'est donc changer de service.
 */

function nomDe(agent) {
  return [agent?.prenom, agent?.nom].filter(Boolean).join(' ') || 'Cet agent';
}

/** L'avertissement à montrer avant une mutation vers ce service ('' s'il n'y a rien à dire). */
export function avertissementCompteMutation(agent, serviceCibleId) {
  if (!agent?.compte_utilisateur || !serviceCibleId) return '';
  if (String(serviceCibleId) === String(agent.service_id ?? '')) return '';
  return `${nomDe(agent)} a un compte SYGPERS, réservé au Service du Personnel : `
    + 'dès que cette mutation s’appliquera, son compte sera fermé automatiquement '
    + 'et il ne pourra plus se connecter.';
}

/** L'avertissement à montrer avant une retraite ou un départ ('' si l'agent n'a pas de compte). */
export function avertissementCompteDepart(agent) {
  if (!agent?.compte_utilisateur) return '';
  return `${nomDe(agent)} a un compte SYGPERS : dès que ce départ s’appliquera, `
    + 'son compte sera fermé automatiquement et il ne pourra plus se connecter.';
}
