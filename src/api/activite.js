import { apiGet } from './client';

function normalizeResponse(response) {
  if (Array.isArray(response)) {
    return response;
  }

  if (Array.isArray(response?.value)) {
    return response.value;
  }

  return [];
}

export async function getActivites() {
  const response = await apiGet('/api/activites');

  return normalizeResponse(response);
}
/** Les comptes et leur activité (réservé au chef). */
export async function getUtilisateursEtActivite() {
  return normalizeResponse(await apiGet('/api/activites/utilisateurs'));
}

/** Le compte et les activités d'un utilisateur (réservé au chef). */
export function getActivitesUtilisateur(utilisateurId) {
  return apiGet(`/api/activites/utilisateurs/${encodeURIComponent(utilisateurId)}`);
}
