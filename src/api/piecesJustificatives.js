import { apiDelete, apiGet, apiPost, apiPostFormData, apiPut } from './client';

// Pièces justificatives des opérations de carrière (avancement, reclassement,
// titularisation, mutation, retraite, congé, départ). Une opération d'un agent
// se reconnaît à l'agent, à sa nature et à sa date d'effet. L'API décide des droits.

const BASE = '/api/pieces-justificatives';

/** Les pièces actives d'une opération : [{ id, libelle, obligatoire, ordre }]. */
export async function getPiecesRequises(operation, { signal } = {}) {
  const reponse = await apiGet(`${BASE}?operation=${encodeURIComponent(operation)}`, { signal });
  return Array.isArray(reponse) ? reponse : [];
}

/** Toutes les listes, pour le Paramétrage : [{ operation, nom, pieces: [{ id, libelle, obligatoire, ordre, active }] }]. */
export async function getListesPieces({ signal } = {}) {
  const reponse = await apiGet(BASE, { signal });
  return Array.isArray(reponse) ? reponse : [];
}

/** Remplace la liste d'une opération (chef du Service du Personnel) : pieces = [{ id?, libelle, obligatoire }]. */
export async function enregistrerListePieces(operation, pieces) {
  return apiPut(`${BASE}/${encodeURIComponent(operation)}`, { pieces });
}

/** Le dossier d'une opération : { pieces: [{ pieceRequiseId, libelle, obligatoire, etat… }], complet }. */
export async function getDossierPieces(employeId, operation, dateEffet, { signal } = {}) {
  const query = new URLSearchParams({ employeId: String(employeId), operation, dateEffet });
  return apiGet(`${BASE}/dossier?${query}`, { signal });
}

/**
 * Indique une pièce reçue : choix = { fichier: File } ou { papier: true }.
 * origine = { documentId?, decisionId? } : la demande ou la décision d'où vient l'opération.
 */
export async function indiquerPiece({ employeId, operation, dateEffet, pieceRequiseId, choix, origine = {} }) {
  const formData = new FormData();
  formData.append('employeId', String(employeId));
  formData.append('operation', operation);
  formData.append('dateEffet', dateEffet);
  formData.append('pieceRequiseId', String(pieceRequiseId));
  if (origine.documentId) formData.append('documentId', String(origine.documentId));
  if (origine.decisionId) formData.append('decisionId', String(origine.decisionId));
  if (choix?.fichier) formData.append('file', choix.fichier, choix.fichier.name);
  else formData.append('papier', 'true');
  return apiPostFormData(`${BASE}/dossier`, formData);
}

/** Retire une pièce indiquée par erreur : elle redevient manquante. */
export async function retirerPiece(operationPieceId) {
  return apiDelete(`${BASE}/dossier/${encodeURIComponent(operationPieceId)}`);
}

/** Les opérations auxquelles il manque une pièce obligatoire : { total, operations }. */
export async function getOperationsIncompletes({ employeId, signal } = {}) {
  const query = employeId ? `?employeId=${encodeURIComponent(employeId)}` : '';
  return apiGet(`${BASE}/incompletes${query}`, { signal });
}

/** Note une opération qui vient d'être enregistrée, même sans pièce : elle sera suivie si une pièce manque. */
export async function noterOperation({ employeId, operation, dateEffet, origine = {} }) {
  return apiPost(`${BASE}/operation`, {
    employeId, operation, dateEffet, documentId: origine.documentId ?? null, decisionId: origine.decisionId ?? null,
  });
}

/**
 * Envoie les pièces choisies dans une fenêtre, une fois l'opération enregistrée.
 * choix : { [pieceRequiseId]: { fichier } | { papier: true } }.
 * Rend les libellés des pièces qui n'ont pas pu être envoyées (l'opération, elle, est faite).
 */
export async function envoyerPiecesChoisies({ employeId, operation, dateEffet, pieces, choix, origine }) {
  const echecs = [];
  // L'opération d'abord : sans pièce, elle reste suivie comme dossier incomplet.
  try {
    await noterOperation({ employeId, operation, dateEffet, origine });
  } catch {
    return pieces.filter((piece) => choix?.[piece.id]).map((piece) => piece.libelle);
  }
  for (const piece of pieces) {
    const choisi = choix?.[piece.id];
    if (!choisi) continue;
    try {
      await indiquerPiece({ employeId, operation, dateEffet, pieceRequiseId: piece.id, choix: choisi, origine });
    } catch {
      echecs.push(piece.libelle);
    }
  }
  return echecs;
}
