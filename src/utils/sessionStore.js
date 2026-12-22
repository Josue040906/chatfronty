/**
 * La session de connexion, propre à chaque onglet.
 *
 * Chaque onglet garde sa session dans sessionStorage : se connecter avec un
 * autre compte dans un deuxième onglet ne change plus le jeton envoyé par le
 * premier (sinon l'onglet affichait un compte et parlait à l'API avec un autre :
 * conversations Band'IAkam mélangées, notifications lues pour le mauvais compte,
 * « conversation introuvable »).
 *
 * localStorage garde seulement la dernière connexion, pour qu'un nouvel onglet
 * s'ouvre déjà connecté ; il l'adopte alors comme sa propre session.
 */
const CLE = 'user';

// Lus par leur nom : un environnement sans l'un des deux stockages (tests, navigation privée) n'échoue pas.
const ONGLET = 'sessionStorage';
const NAVIGATEUR = 'localStorage';

function lire(nom) {
  try {
    return globalThis[nom]?.getItem(CLE) ?? null;
  } catch {
    return null;
  }
}

function ecrire(nom, valeur) {
  try {
    if (valeur == null) globalThis[nom]?.removeItem(CLE);
    else globalThis[nom]?.setItem(CLE, valeur);
  } catch { /* stockage indisponible */ }
}

function idDe(brut) {
  try {
    return JSON.parse(brut || 'null')?.userId ?? null;
  } catch {
    return null;
  }
}

/** La session brute (JSON) de cet onglet ; à défaut, la dernière connexion du navigateur. */
export function lireSessionBrute() {
  return lire(ONGLET) ?? lire(NAVIGATEUR);
}

/** La session de cet onglet, objet ou null. */
export function lireSession() {
  try {
    return JSON.parse(lireSessionBrute() || 'null');
  } catch {
    return null;
  }
}

/** Au démarrage d'un onglet sans session : il adopte la dernière connexion. */
export function adopterSession() {
  const brut = lireSessionBrute();
  if (brut && lire(ONGLET) == null) {
    ecrire(ONGLET, brut);
  }
  return brut;
}

/**
 * Enregistre la session de cet onglet. À la connexion, elle devient aussi la
 * dernière connexion du navigateur ; une simple mise à jour (photo…) ne la
 * remplace que si c'est le même compte.
 */
export function ecrireSession(utilisateur, { connexion = false } = {}) {
  const brut = JSON.stringify(utilisateur);
  ecrire(ONGLET, brut);
  const dernier = lire(NAVIGATEUR);
  if (connexion || dernier == null || idDe(dernier) === utilisateur?.userId) {
    ecrire(NAVIGATEUR, brut);
  }
}

/** Déconnecte cet onglet ; la dernière connexion n'est oubliée que si c'était ce compte. */
export function effacerSession() {
  const id = idDe(lire(ONGLET));
  ecrire(ONGLET, null);
  const dernier = lire(NAVIGATEUR);
  if (dernier != null && (id == null || idDe(dernier) === id)) {
    ecrire(NAVIGATEUR, null);
  }
}
