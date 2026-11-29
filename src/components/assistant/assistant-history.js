import { buildBandyReply } from './assistant-actions';

function lireJson(texte) {
  try {
    return JSON.parse(texte);
  } catch {
    return null;
  }
}

/**
 * Les messages lisibles d'une conversation rechargée. Une réponse de Band'IAkam
 * retrouve ce qu'elle proposait sous son texte : les actions enregistrées avec
 * elle (ouvrir une page, formulaire préparé) et les résultats d'outils non
 * sensibles de son tour. Une tâche à confirmer appartient au moment où elle a
 * été proposée : l'historique ne la remontre pas.
 */
export function toUiMessages(messages) {
  const affiches = [];
  let resultatsDuTour = [];
  for (const message of messages) {
    const role = message.role?.toUpperCase();
    if (role === 'TOOL') {
      resultatsDuTour.push({
        name: message.metadata?.name,
        result: lireJson(message.content),
        arguments: message.metadata?.arguments || {},
      });
      continue;
    }
    if (role === 'USER') {
      resultatsDuTour = [];
      affiches.push({ id: message.id, role: 'user', content: message.content });
      continue;
    }
    if (role !== 'ASSISTANT') {
      continue;
    }
    const actions = Array.isArray(message.metadata?.actions) ? message.metadata.actions : [];
    const reponse = buildBandyReply({ message: message.content, actions, toolResults: resultatsDuTour });
    affiches.push({
      id: message.id,
      role: 'assistant',
      content: message.content,
      ...reponse,
      confirmations: [],
    });
    resultatsDuTour = [];
  }
  return affiches;
}
