/**
 * Le titre et le détail d'une activité, tirés de sa description (présentation seulement) :
 * le titre s'arrête au premier « : » ou « — », le reste devient le détail.
 * Les dates écrites 2026-12-07 se lisent 07/12/2026.
 */
export function decouperDescription(description) {
  const texte = String(description || '').trim()
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1');
  if (!texte) return { titre: 'Aucune description disponible.', detail: '' };
  const coupure = texte.search(/ : | — /);
  if (coupure < 12 || coupure > 90) return { titre: texte, detail: '' };
  return {
    titre: texte.slice(0, coupure).trim(),
    detail: texte.slice(coupure).replace(/^ (:|—) /, '').trim(),
  };
}
