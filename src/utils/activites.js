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

/** Le nom à afficher pour un compte : l'agent qui le porte, sinon l'e-mail. */
export function nomDuCompte(compte) {
  const nom = [compte?.prenom, compte?.nom].filter(Boolean).join(' ');
  return nom || compte?.email || 'Compte sans nom';
}

const JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const JOUR_ANNEE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** « Aujourd’hui », « Hier », sinon le jour écrit en toutes lettres. */
function nommerJour(date) {
  const maintenant = new Date();
  const hier = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() - 1);
  if (date.toDateString() === maintenant.toDateString()) return 'Aujourd’hui';
  if (date.toDateString() === hier.toDateString()) return 'Hier';
  return (date.getFullYear() === maintenant.getFullYear() ? JOUR : JOUR_ANNEE).format(date);
}

export function formaterDateHeure(valeur) {
  const date = new Date(valeur || NaN);
  if (Number.isNaN(date.getTime())) return { date: 'Date inconnue', heure: '—' };
  return {
    date: nommerJour(date),
    heure: date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
  };
}
