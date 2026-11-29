// Thème de l'interface : « clair », « sombre » ou « systeme » (celui de l'appareil).
// Le choix est gardé dans ce navigateur ; le thème effectif est posé sur
// <html data-theme="light|dark">, que lisent les jetons de tokens.css.
// Un seul état partagé : tous les sélecteurs (barre du haut, Band'IAkam) restent d'accord.

import { useSyncExternalStore } from 'react';

const CLE = 'sygpers-theme';
export const CHOIX_THEME = ['clair', 'sombre', 'systeme'];
const SOMBRE_SYSTEME = '(prefers-color-scheme: dark)';

const abonnes = new Set();

export function lireChoixTheme() {
  try {
    const choix = window.localStorage.getItem(CLE);
    return CHOIX_THEME.includes(choix) ? choix : 'systeme';
  } catch {
    return 'systeme';
  }
}

/** Le thème effectif d'un choix : « systeme » suit le réglage de l'appareil. */
export function themeEffectif(choix, systemeSombre) {
  if (choix === 'sombre') return 'dark';
  if (choix === 'clair') return 'light';
  return systemeSombre ? 'dark' : 'light';
}

function systemeSombre() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.(SOMBRE_SYSTEME).matches);
}

export function appliquerTheme(choix = lireChoixTheme()) {
  document.documentElement.dataset.theme = themeEffectif(choix, systemeSombre());
}

export function choisirTheme(choix) {
  if (!CHOIX_THEME.includes(choix)) return;
  try { window.localStorage.setItem(CLE, choix); } catch { /* navigation privée : le choix vaut pour la page */ }
  appliquerTheme(choix);
  abonnes.forEach((prevenir) => prevenir());
}

// L'appareil change de thème : seul le choix « systeme » le suit.
if (typeof window !== 'undefined' && window.matchMedia) {
  window.matchMedia(SOMBRE_SYSTEME).addEventListener?.('change', () => {
    if (lireChoixTheme() === 'systeme') appliquerTheme('systeme');
  });
}

function sAbonner(prevenir) {
  abonnes.add(prevenir);
  return () => abonnes.delete(prevenir);
}

/** Le choix courant et de quoi le changer, partagé par tous les composants. */
export function useTheme() {
  const choix = useSyncExternalStore(sAbonner, lireChoixTheme, () => 'systeme');
  return [choix, choisirTheme];
}
