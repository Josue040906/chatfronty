// Le gel d'une opération de carrière, tel que l'API le décide
// (GET /api/carrieres/employes/{id}/operations, service ConcurrenceOperations) :
// une opération engagée (demande ouverte ou décision programmée) gèle les
// opérations incompatibles. Le front ne connaît pas la règle : il montre
// seulement ce que l'API lui dit, avec la raison qu'elle donne.

const NOMS = {
  AVANCEMENT: 'avancement',
  RECLASSEMENT: 'reclassement',
  RETROGRADATION: 'rétrogradation',
  TITULARISATION: 'titularisation',
  MUTATION: 'mutation',
  RETRAITE: 'retraite',
  DEPART: 'départ',
  CONGE: 'congé',
};

const FEMININS = ['MUTATION', 'TITULARISATION', 'RETRAITE', 'RETROGRADATION'];

const JOUR = /^(\d{4})-(\d{2})-(\d{2})/;
function jour(date) {
  const m = JOUR.exec(String(date || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Ce qui gèle l'opération `code` d'après l'état renvoyé par l'API, ou null. */
export function gelDe(etats, code) {
  return (Array.isArray(etats) ? etats : []).find((etat) => etat?.operation === code)?.gel || null;
}

/** La ligne courte sous le titre : « Gelée : demande DOC-12 (avancement) en cours ». */
export function detailGel(gel) {
  if (!gel) return '';
  const nom = NOMS[gel.operation] || String(gel.operation || '').toLowerCase();
  return gel.nature === 'DEMANDE'
    ? `Gelée : demande ${gel.reference} (${nom}) en cours`
    : `Gelée : ${nom} programmé${FEMININS.includes(gel.operation) ? 'e' : ''}${gel.dateEffet ? ` au ${jour(gel.dateEffet)}` : ''}`;
}
