import { describe, expect, it } from 'vitest';
import { toUiMessages } from './assistant-history';

describe('toUiMessages', () => {
  it('keeps the readable conversation and omits internal tool payloads', () => {
    const messages = toUiMessages([
      { id: 1, role: 'USER', content: 'Qui est Hery ?' },
      { id: 2, role: 'TOOL', content: '{"agents":[{"nom":"RAKOTO"}]}', metadata: { name: 'outil_inconnu' } },
      { id: 3, role: 'ASSISTANT', content: 'Voici les candidats trouvés.' },
    ]);
    expect(messages.map(({ id, role, content }) => ({ id, role, content }))).toEqual([
      { id: 1, role: 'user', content: 'Qui est Hery ?' },
      { id: 3, role: 'assistant', content: 'Voici les candidats trouvés.' },
    ]);
  });

  it('remontre les liens proposés par une réponse rechargée', () => {
    const [, reponse] = toUiMessages([
      { id: 1, role: 'USER', content: 'Ouvre la fiche de Lova' },
      {
        id: 2,
        role: 'ASSISTANT',
        content: 'Voici sa fiche.',
        metadata: { actions: [{ type: 'NAVIGATE', tool: 'open_agent_record', route: '/agents/4' }] },
      },
    ]);
    expect(reponse.navigation.map((action) => action.route)).toEqual(['/agents/4']);
  });

  it('ne remontre pas une tâche à confirmer, propre au moment où elle a été proposée', () => {
    const [, reponse] = toUiMessages([
      { id: 1, role: 'USER', content: 'Crée la demande' },
      {
        id: 2,
        role: 'ASSISTANT',
        content: 'Confirmez la demande.',
        metadata: { actions: [{ type: 'CONFIRM', tool: 'create_document_draft', confirmationId: 'x', fields: {} }] },
      },
    ]);
    expect(reponse.confirmations).toEqual([]);
  });

  it('retrouve la trace des outils non sensibles du même tour', () => {
    const [, reponse] = toUiMessages([
      { id: 1, role: 'USER', content: 'Quelles directions ?' },
      { id: 2, role: 'TOOL', content: '[]', metadata: { name: 'get_organization_info', arguments: {} } },
      { id: 3, role: 'ASSISTANT', content: 'Quatre directions.', metadata: {} },
    ]);
    expect(reponse.trace).toEqual(['Organisation']);
  });
});
