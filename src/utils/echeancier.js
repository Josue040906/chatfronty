import { isoToday } from './documentCycle';

/**
 * Les prochaines dates d'effet des demandes en cours : acceptées, ou encore sans
 * réponse. Une demande que l'API dit impossible n'y figure pas.
 * Renvoie au plus `limite` lignes { id, date, acceptee, type, agent }, la plus proche d'abord.
 */
export function prochainesDates(demandes, types, agents, { today = isoToday(), limite = 4 } = {}) {
  const typeParId = new Map((types || []).map((type) => [String(type.id), type.libelle]));
  const agentParId = new Map((agents || []).map((agent) => [String(agent.id), agent]));
  return (demandes || [])
    .filter((demande) => ['CREE', 'ACCEPTE'].includes(demande.statut) && !demande.empechement && demande.dateEffet)
    .map((demande) => {
      const agent = agentParId.get(String(demande.employeId));
      return {
        id: demande.id,
        date: String(demande.dateEffet).slice(0, 10),
        acceptee: demande.statut === 'ACCEPTE',
        type: typeParId.get(String(demande.typeDocumentId)) || 'Demande',
        agent: [agent?.prenom, agent?.nom].filter(Boolean).join(' ') || agent?.matricule
          || demande.referenceDocument || 'Agent',
      };
    })
    .filter((demande) => demande.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limite);
}
