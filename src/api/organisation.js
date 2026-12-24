import { apiGet } from './client';

function normalizeArray(response) {
  if (Array.isArray(response)) {
    return response;
  }

  if (response?.value && Array.isArray(response.value)) {
    return response.value;
  }

  return [];
}

/** Ce qu'il faut à l'organigramme : la DGBF, l'arbre des structures et la liste des agents. */
export async function getOrganisationData() {
  const [directionGenerale, structure, agentsResponse] = await Promise.all([
    // Sans elle, l'organigramme s'affiche quand même, avec le nom du ministère en haut.
    getDirectionGenerale().catch(() => null),
    getStructure(),
    apiGet('/api/employes'),
  ]);

  return {
    directionGenerale,
    structure,
    // Les agents partis (retraite, démission…) ne font plus partie de l'organisation.
    agents: normalizeArray(agentsResponse).filter((agent) => !agent.date_depart),
  };
}

/** La DGBF et son Directeur Général (poste et titulaire, ou poste libre). */
export async function getDirectionGenerale() {
  const reponse = await apiGet('/api/organisation/direction-generale');
  return reponse?.nom ? reponse : null;
}

/**
 * L'organisation complète : directions > services > divisions, chacune avec son
 * chef (poste désigné et titulaire, ou poste libre), son effectif et ses places libres.
 */
export async function getStructure() {
  const reponse = await apiGet('/api/organisation/structure');
  return Array.isArray(reponse) ? reponse : [];
}
