// Le gel des opérations directes par une demande ouverte d'un autre type,
// même règle que l'API (DemandesOuvertes) :
// avancement, reclassement et titularisation changent tous le grade et se
// gèlent entre eux ; une demande de retraite gèle toute autre opération ;
// une mutation ne gèle que les mutations (par sa propre demande), un congé rien.
const GRADE = ['AVANCEMENT', 'RECLASSEMENT', 'TITULARISATION'];

const NOMS = {
  AVANCEMENT: 'd’avancement',
  RECLASSEMENT: 'de reclassement',
  TITULARISATION: 'de titularisation',
  RETRAITE: 'de retraite',
};

/** Les types de demande, autres que le sien, qui gèlent l'opération directe. */
export function gelentAussi(code) {
  if (GRADE.includes(code)) return [...GRADE.filter((autre) => autre !== code), 'RETRAITE'];
  return code === 'RETRAITE' ? [] : ['RETRAITE'];
}

/**
 * La demande ouverte qui gèle l'opération directe `code`, avec la raison :
 * { demande, detail, aide }, ou null.
 */
export function gelPar(code, ouvertes) {
  for (const autre of gelentAussi(code)) {
    const demande = (ouvertes || []).find((item) => item.type_document_code === autre);
    if (demande) {
      return {
        demande,
        detail: `Gelée : demande ${NOMS[autre]} ${demande.reference_document} en cours`,
        aide: autre === 'RETRAITE'
          ? 'Une demande de retraite en cours gèle toute autre opération : traitez-la ou annulez-la d’abord.'
          : 'Cette demande change aussi le grade : traitez-la ou annulez-la d’abord.',
      };
    }
  }
  return null;
}
