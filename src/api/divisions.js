import { apiDelete, apiGet, apiPost, apiPut } from './client';

function lignes(reponse) {
  if (Array.isArray(reponse)) return reponse;
  return Array.isArray(reponse?.value) ? reponse.value : [];
}

/** Les divisions, toutes ou celles d'un service. */
export async function getDivisions(serviceId) {
  const filtre = serviceId ? `?serviceId=${encodeURIComponent(serviceId)}` : '';
  return lignes(await apiGet(`/api/divisions${filtre}`));
}

export async function createDivision(data) {
  return apiPost('/api/divisions', data);
}

export async function updateDivision(id, data) {
  return apiPut(`/api/divisions/${id}`, data);
}

export async function deleteDivision(id) {
  return apiDelete(`/api/divisions/${id}`);
}

/**
 * Désigne le poste du chef d'une structure (posteId vide : retire la désignation).
 * niveau : 'directions', 'services' ou 'divisions'.
 */
export async function designerResponsable(niveau, id, posteId) {
  return apiPut(`/api/${niveau}/${id}/responsable`, { posteId: posteId ? Number(posteId) : null });
}
