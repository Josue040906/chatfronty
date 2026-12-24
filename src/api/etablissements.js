import { apiDelete, apiGet, apiPost } from './client';

// Les établissements proposés depuis le formulaire des diplômes, en attente de
// validation. Seul le chef du Service du Personnel valide ou refuse : l'API le vérifie.

const BASE = '/api/referentiels/etablissements';

/** { etablissements: [{ id, nom, ville }], niveaux: [{ id, libelle }], domaines: [{ id, libelle }] } */
export async function getEtablissementsAValider({ signal } = {}) {
  const reponse = await apiGet(`${BASE}/a-valider`, { signal });
  return {
    etablissements: Array.isArray(reponse?.etablissements) ? reponse.etablissements : [],
    niveaux: Array.isArray(reponse?.niveaux) ? reponse.niveaux : [],
    domaines: Array.isArray(reponse?.domaines) ? reponse.domaines : [],
  };
}

/** Valide une proposition : nom et ville (corrigés si besoin), niveau et domaine du diplôme. */
export async function validerEtablissement(id, { nom, ville, niveauId, domaineId }) {
  return apiPost(`${BASE}/${id}/validation`, {
    nom,
    ville: ville || null,
    niveauId: Number(niveauId),
    domaineId: Number(domaineId),
  });
}

/** Refuse une proposition : elle est retirée. */
export async function refuserEtablissement(id) {
  return apiDelete(`${BASE}/${id}/proposition`);
}
