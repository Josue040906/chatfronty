/** « Comptabilité » et « comptabilite » se trouvent l'un l'autre. */
export function normaliser(texte) {
  return String(texte || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLocaleLowerCase('fr')
    .trim();
}

/** Le texte cherché se trouve-t-il dans l'un de ces champs (sans tenir compte des accents) ? */
export function contientTexte(champs, recherche) {
  const cherche = normaliser(recherche);
  return !cherche || normaliser(champs.filter(Boolean).join(' ')).includes(cherche);
}
