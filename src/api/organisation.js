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

/** Ce qu'il faut à l'organigramme : l'arbre des structures et la liste des agents. */
export async function getOrganisationData() {
  const [structure, agentsResponse] = await Promise.all([
    getStructure(),
    apiGet('/api/employes'),
  ]);

  return {
    structure,
    // Les agents partis (retraite, démission…) ne font plus partie de l'organisation.
    agents: normalizeArray(agentsResponse).filter((agent) => !agent.date_depart),
  };
}

/**
 * L'organisation complète : directions > services > divisions, chacune avec son
 * chef (poste désigné et titulaire, ou poste libre), son effectif et ses places libres.
 */
export async function getStructure() {
  const reponse = await apiGet('/api/organisation/structure');
  return Array.isArray(reponse) ? reponse : [];
}
