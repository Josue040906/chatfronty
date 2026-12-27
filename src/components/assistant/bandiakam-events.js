/*
 * Band'IAkam s'ouvre depuis le menu : le menu et l'assistant communiquent
 * par deux évènements du navigateur, sans état partagé entre composants.
 *  - « bandiakam:basculer » : le menu demande d'ouvrir ou de fermer l'assistant ;
 *  - « bandiakam:etat » : l'assistant publie s'il est ouvert et ses points du jour non vus.
 */
const BASCULER = 'bandiakam:basculer';
const ETAT = 'bandiakam:etat';

// Le dernier état publié, pour un menu qui s'affiche après l'assistant.
let dernierEtat = { ouvert: false, points: 0 };

export function basculerBandiakam() {
  window.dispatchEvent(new CustomEvent(BASCULER));
}

/** Ouvre Band'IAkam sur une nouvelle conversation : son accueil montre le point du jour. */
export function ouvrirPointDuJour() {
  window.dispatchEvent(new CustomEvent(BASCULER, { detail: { nouvelle: true } }));
}

/** Ouvre Band'IAkam avec une question déjà écrite : l'utilisateur la relit puis l'envoie. */
export function demanderBandiakam(question) {
  window.dispatchEvent(new CustomEvent(BASCULER, { detail: { question } }));
}

export function ecouterBasculementBandiakam(action) {
  window.addEventListener(BASCULER, action);
  return () => window.removeEventListener(BASCULER, action);
}

export function publierEtatBandiakam(etat) {
  dernierEtat = etat;
  window.dispatchEvent(new CustomEvent(ETAT, { detail: etat }));
}

export function ecouterEtatBandiakam(surEtat) {
  surEtat(dernierEtat);
  const ecouteur = (event) => surEtat(event.detail);
  window.addEventListener(ETAT, ecouteur);
  return () => window.removeEventListener(ETAT, ecouteur);
}
