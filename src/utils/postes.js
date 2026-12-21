// État d'un poste tel que l'API le calcule : LIBRE (une place au moins),
// SE_LIBERE (complet, un départ annoncé : retraite, mutation ou départ) ou COMPLET.

import { formatJour } from './documentCycle';

const ORDRE = { LIBRE: 0, SE_LIBERE: 1, COMPLET: 2 };

/** Les postes libres d'abord, puis ceux qui se libèrent, puis les complets ; l'ordre alphabétique ensuite. */
export function trierPostes(postes) {
  return [...(postes || [])].sort((a, b) =>
    (ORDRE[a.statut] ?? 3) - (ORDRE[b.statut] ?? 3)
    || String(a.intitule || '').localeCompare(String(b.intitule || ''), 'fr'));
}

/** « Gestionnaire RH — 1 place libre », « — complet (2/2) », « — se libère le 21/09/2027 ». */
export function libellePoste(poste) {
  const nom = poste?.intitule || 'Poste sans intitulé';
  if (poste?.statut === 'LIBRE') {
    return `${nom} — ${poste.libres} place${poste.libres > 1 ? 's' : ''} libre${poste.libres > 1 ? 's' : ''}`;
  }
  if (poste?.statut === 'SE_LIBERE') return `${nom} — se libère le ${formatJour(poste.se_libere_le)}`;
  if (poste?.statut === 'COMPLET') return `${nom} — complet (${poste.occupes}/${poste.nombre_places})`;
  return nom;
}

const NATURES_DEPART = {
  DEMANDE_RETRAITE: 'retraite demandée',
  RETRAITE_PROGRAMMEE: 'retraite programmée',
  DROIT_RETRAITE: 'droit à la retraite',
  DEMANDE_MUTATION: 'mutation demandée',
  MUTATION_PROGRAMMEE: 'mutation programmée',
  DEPART_PROGRAMME: 'départ programmé',
};

/** Pourquoi un titulaire quitte son poste : « mutation demandée », « droit à la retraite »… ou ''. */
export function natureDepart(motif) {
  return NATURES_DEPART[motif] || '';
}

/** Totaux d'un ensemble de postes : places, occupées, libres, départs annoncés. */
export function totauxPostes(postes) {
  return (postes || []).reduce((total, poste) => ({
    postes: total.postes + 1,
    places: total.places + Number(poste.nombre_places || 0),
    occupees: total.occupees + Number(poste.occupes || 0),
    libres: total.libres + Number(poste.libres || 0),
    departs: total.departs + (poste.occupants || []).filter((agent) => agent.depart_prevu).length,
  }), { postes: 0, places: 0, occupees: 0, libres: 0, departs: 0 });
}

/** La division d'un poste pour les formulaires : son identifiant, ou « SERVICE » s'il est rattaché au service. */
export function cleDivision(poste) {
  return poste?.division_id ? String(poste.division_id) : 'SERVICE';
}

/**
 * Les divisions représentées par les postes d'un service, par ordre alphabétique,
 * puis « Rattachés au service » (chef de service, directeur…) s'il y en a.
 */
export function divisionsDesPostes(postes) {
  const vues = new Map();
  (postes || []).forEach((poste) => {
    const valeur = cleDivision(poste);
    if (!vues.has(valeur)) {
      vues.set(valeur, {
        valeur,
        nom: valeur === 'SERVICE' ? 'Rattaché directement au service' : poste.division || 'Division sans nom',
        libres: 0,
      });
    }
    vues.get(valeur).libres += Number(poste.libres || 0);
  });
  return [...vues.values()].sort((a, b) => (a.valeur === 'SERVICE') - (b.valeur === 'SERVICE')
    || a.nom.localeCompare(b.nom, 'fr'));
}

/** « Division Gestion des carrières — 2 places libres ». */
export function libelleDivision(option) {
  if (!option) return '';
  return option.libres > 0
    ? `${option.nom} — ${option.libres} place${option.libres > 1 ? 's' : ''} libre${option.libres > 1 ? 's' : ''}`
    : `${option.nom} — complet`;
}

/**
 * Un poste de chef (direction, service, division) qu'un agent de ce type d'emploi
 * ne peut pas occuper : la règle vient des données (type_emploi.peut_diriger), l'API reste juge.
 * peutDiriger inconnu (undefined) : rien n'est interdit d'avance.
 */
export function posteReserve(poste, peutDiriger) {
  return peutDiriger === false && Boolean(poste?.responsable);
}
