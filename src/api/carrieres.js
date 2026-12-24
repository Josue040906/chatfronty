import { apiGet, apiPost } from './client';

function normalizeResponse(response) {
  if (Array.isArray(response)) {
    return response;
  }

  if (response?.value && Array.isArray(response.value)) {
    return response.value;
  }

  return response;
}

export async function analyserCarriere(employeId) {
  const response = await apiGet(
    `/api/carrieres/employes/${employeId}/analyse`
  );

  return normalizeResponse(response);
}

export async function getCareerAnalysis(employeId) {
  return analyserCarriere(employeId);
}

export async function getCurrentCareerSituation(employeId) {
  const response = await apiGet(
    `/api/carriere/situation-actuelle?employeId=${employeId}`
  );

  return normalizeResponse(response);
}

export async function getCareerHistory(employeId) {
  const response = await apiGet(
    `/api/carriere/historique?employeId=${employeId}`
  );

  return normalizeResponse(response);
}

export async function getEmployeeDiplomas(employeId) {
  const response = await apiGet(`/api/employes/${employeId}/diplomes`);
  return Array.isArray(response) ? response : response?.value || [];
}

export async function getDiplomaOptions(filters = {}) {
  const query = new URLSearchParams();
  if (filters.niveauId) query.set('niveauId', filters.niveauId);
  if (filters.domaineId) query.set('domaineId', filters.domaineId);
  const queryString = query.toString();
  const response = await apiGet(
    `/api/referentiels/diplomes/options${queryString ? `?${queryString}` : ''}`
  );

  return response?.value && !Array.isArray(response.value)
    ? response.value
    : response;
}

export async function addEmployeeDiploma(employeId, data) {
  return apiPost(`/api/employes/${employeId}/diplomes`, data);
}

export async function proposeEstablishment(data) {
  return apiPost('/api/referentiels/etablissements/demandes', data);
}

export async function getReclassementHistory(employeId) {
  const response = await apiGet(
    `/api/carrieres/employes/${employeId}/historique-reclassements`
  );
  return normalizeResponse(response);
}

export async function getReclassementProposal(employeId) {
  return apiGet(`/api/carrieres/employes/${employeId}/reclassement`);
}

export async function confirmReclassement(employeId, dateEffet, acte) {
  return apiPost(`/api/employes/${employeId}/reclassement`, { dateEffet, ...acte });
}

export async function getAvancementProposal(employeId) {
  return apiGet(`/api/carrieres/employes/${employeId}/avancement`);
}

export async function confirmAvancement(employeId, dateEffet, acte) {
  return apiPost(`/api/carrieres/employes/${employeId}/avancement`, {
    dateEffet,
    ...acte,
  });
}

/** Années de service exigées pour la retraite, jour où l'agent les atteint, départ déjà pris. */
export async function getRetraiteAnalyse(employeId) {
  return apiGet(`/api/carrieres/employes/${encodeURIComponent(employeId)}/retraite`);
}

/** Décisions de carrière de l'agent : programmées (à venir) d'abord, puis appliquées, annulées ou en échec. */
/**
 * L'état des opérations de carrière de l'agent, décidé par l'API : pour chaque opération,
 * ce qui est engagé (engagement) et ce qui la gèle (gel, avec sa raison), ou null.
 */
export async function getOperationsCarriere(employeId) {
  const reponse = await apiGet(`/api/carrieres/employes/${encodeURIComponent(employeId)}/operations`);
  return Array.isArray(reponse?.operations) ? reponse.operations : [];
}

export async function getDecisionsProgrammees(employeId) {
  const lignes = await apiGet(`/api/carrieres/employes/${encodeURIComponent(employeId)}/decisions-programmees`);
  return Array.isArray(lignes) ? lignes : [];
}

/** Annule une décision programmée : elle ne s'appliquera pas. */
export async function annulerDecisionProgrammee(id, motif) {
  return apiPost(`/api/decisions-programmees/${encodeURIComponent(id)}/annulation`, { motif: motif || null });
}

/** Départ à la retraite : appliqué aujourd'hui, ou programmé à sa date d'effet. */
export async function prendreRetraite(employeId, dateEffet, acte) {
  return apiPost(`/api/carrieres/employes/${encodeURIComponent(employeId)}/retraite`, { dateEffet, ...acte });
}

/** Congés : acquis, pris et solde au jour donné (aujourd'hui par défaut), congé en cours, congés de l'année. */
export async function getConges(employeId, date) {
  const suffixe = date ? `?date=${encodeURIComponent(date)}` : '';
  return apiGet(`/api/carrieres/employes/${encodeURIComponent(employeId)}/conges${suffixe}`);
}

/** Titularisation : situation actuelle, grades de fonctionnaire avec leur indice, grade proposé. */
export async function getTitularisation(employeId) {
  return apiGet(`/api/carrieres/employes/${encodeURIComponent(employeId)}/titularisation`);
}

/** Titularisation : appliquée aujourd'hui, ou programmée à sa date d'effet. */
export async function titulariser(employeId, dateEffet, acte) {
  return apiPost(`/api/carrieres/employes/${encodeURIComponent(employeId)}/titularisation`, { dateEffet, ...acte });
}

/** Rétrogradation : l'échelon actuel et les échelons plus bas possibles, chacun avec son avertissement. */
export async function getRetrogradation(employeId) {
  return apiGet(`/api/carrieres/employes/${encodeURIComponent(employeId)}/retrogradation`);
}

/** Rétrogradation : appliquée aujourd'hui, ou programmée à sa date d'effet. Le motif est obligatoire. */
export async function retrograder(employeId, { echelonId, dateEffet, signataire, motif }) {
  return apiPost(`/api/carrieres/employes/${encodeURIComponent(employeId)}/retrogradation`, {
    echelonId: Number(echelonId), dateEffet, signataire: signataire?.trim() || null, motif: motif?.trim() || null,
  });
}

/** Simulation indicative de la carrière, jusqu'à la retraite. */
export async function getSimulation(employeId) {
  return apiGet(`/api/carrieres/employes/${encodeURIComponent(employeId)}/simulation`);
}

/** Les affectations de l'agent, la plus récente d'abord (poste, service, dates, acte). */
export async function getAffectationsHistory(employeId) {
  const response = await apiGet(`/api/employes/${encodeURIComponent(employeId)}/affectations`);
  return Array.isArray(response) ? response : response?.value || [];
}

/** Tous les congés pris par l'agent (commencés ou passés), le plus récent d'abord. */
export async function getCongesHistory(employeId) {
  const response = await apiGet(`/api/carrieres/employes/${encodeURIComponent(employeId)}/conges/historique`);
  return Array.isArray(response) ? response : [];
}

/** Le premier jour où un congé de cette durée peut commencer (null s'il n'y en a pas d'ici la fin de l'année prochaine). */
export async function getPremierJourConge(employeId, jours) {
  const reponse = await apiGet(`/api/carrieres/employes/${employeId}/conges/premier-jour?jours=${jours}`);
  return reponse?.jour || null;
}
