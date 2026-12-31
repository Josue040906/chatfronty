/*
 * Le point du jour, rangé pour être lu d'un coup d'œil : trois groupes
 * (à traiter, à surveiller, à venir) et un libellé court par sujet.
 * L'API RH décide quels sujets existent et les compte ; ce module ne fait
 * que les ranger. L'API garde les phrases complètes : Band'IAkam s'en sert
 * pour répondre. Un sujet inconnu d'ici reste affiché, dans « À traiter »,
 * avec la phrase de l'API.
 */

const pluriel = (nombre, singulier, plurielForme) => (nombre > 1 ? plurielForme : singulier);

// Le libellé court de chaque sujet, accordé au nombre.
const LIBELLES = {
  comptes_en_attente: (n) => pluriel(n, 'compte à valider', 'comptes à valider'),
  demandes_sans_reponse: (n) => pluriel(n, 'réponse signée à saisir', 'réponses signées à saisir'),
  demandes_applicables: (n) => pluriel(n, 'demande à appliquer', 'demandes à appliquer'),
  pieces_manquantes: (n) => pluriel(n, 'opération sans toutes ses pièces', 'opérations sans toutes leurs pièces'),
  demandes_impossibles: (n) => pluriel(n, 'demande impossible', 'demandes impossibles'),
  avancements_a_faire: (n) => pluriel(n, 'avancement à faire', 'avancements à faire'),
  reclassements_a_faire: (n) => pluriel(n, 'reclassement à faire', 'reclassements à faire'),
  releve_a_organiser: (n) => pluriel(n, 'poste sans successeur', 'postes sans successeur'),
  anciennetes_30_jours: (n) => pluriel(n, 'ancienneté sous 30 jours', 'anciennetés sous 30 jours'),
  retraites_de_l_annee: (n) => pluriel(n, 'retraite possible sous 12 mois', 'retraites possibles sous 12 mois'),
  postes_se_liberent: (n) => pluriel(n, 'poste libéré dans l’année', 'postes libérés dans l’année'),
};

// Ce que le sujet demande, en une phrase.
const DETAILS = {
  comptes_en_attente: 'Inscriptions à relier à un agent du ministère.',
  demandes_sans_reponse: 'Demandes revenues signées sur papier : enregistrez la décision reçue.',
  demandes_applicables: 'Demandes acceptées dont la date d’effet est atteinte.',
  pieces_manquantes: 'Une pièce justificative obligatoire manque : à joindre ou à indiquer au dossier papier.',
  demandes_impossibles: 'Ne peut plus produire son effet : à annuler ou corriger.',
  avancements_a_faire: 'Ancienneté d’échelon atteinte, sans demande ni décision en cours.',
  reclassements_a_faire: 'Catégorie au-dessous de celle du diplôme, sans demande ni décision en cours.',
  releve_a_organiser: 'Titulaires qui partent bientôt, sans successeur choisi.',
  anciennetes_30_jours: 'Agents qui atteignent la durée exigée dans leur échelon d’ici 30 jours.',
  retraites_de_l_annee: 'Agents qui atteignent la durée de service exigée.',
  postes_se_liberent: 'Places libérées par un départ à la retraite.',
};

export const GROUPES = [
  { id: 'traiter', titre: 'À traiter', codes: ['comptes_en_attente', 'demandes_sans_reponse', 'demandes_applicables', 'pieces_manquantes', 'avancements_a_faire', 'reclassements_a_faire'] },
  { id: 'surveiller', titre: 'À surveiller', codes: ['demandes_impossibles', 'releve_a_organiser'] },
  { id: 'venir', titre: 'À venir', codes: ['anciennetes_30_jours', 'retraites_de_l_annee', 'postes_se_liberent'] },
];

// Un rappel qui concerne presque tout le monde : une ligne discrète, à part.
const RAPPELS = ['conges_a_poser'];

/** Le libellé court d'un sujet, ou la phrase de l'API pour un sujet inconnu. */
export function libelleCourt(item) {
  return LIBELLES[item.code]?.(item.count) || item.label;
}

/** La phrase d'explication d'un sujet (vide pour un sujet inconnu). */
export function detailCourt(item) {
  return DETAILS[item.code] || '';
}

/**
 * Range les sujets : { groupes: [{ id, titre, items }], rappels: [items] }.
 * Un groupe vide n'est pas renvoyé ; l'ordre de l'API est gardé dans chaque groupe.
 */
export function rangerPointDuJour(items) {
  const connus = new Set(GROUPES.flatMap((groupe) => groupe.codes).concat(RAPPELS));
  const groupes = GROUPES
    .map((groupe) => ({
      id: groupe.id,
      titre: groupe.titre,
      items: items.filter((item) => groupe.codes.includes(item.code)
        || (groupe.id === 'traiter' && !connus.has(item.code))),
    }))
    .filter((groupe) => groupe.items.length > 0);
  return { groupes, rappels: items.filter((item) => RAPPELS.includes(item.code)) };
}
