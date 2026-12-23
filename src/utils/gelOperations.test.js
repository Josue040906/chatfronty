import { describe, expect, it } from 'vitest';
import { detailGel, gelDe } from './gelOperations';

const etats = [
  { operation: 'AVANCEMENT', engagement: { nature: 'DEMANDE', reference: 'DOC-12' }, gel: null },
  { operation: 'RECLASSEMENT', engagement: null,
    gel: { operation: 'AVANCEMENT', nature: 'DEMANDE', reference: 'DOC-12', raison: 'La demande d’avancement DOC-12…' } },
  { operation: 'MUTATION', engagement: null,
    gel: { operation: 'RETRAITE', nature: 'DECISION', reference: 'Décision signée par X', dateEffet: '2027-03-01' } },
];

describe('gel des opérations, d’après l’API', () => {
  it('reprend ce que l’API dit, sans règle propre', () => {
    expect(gelDe(etats, 'RECLASSEMENT')?.raison).toBe('La demande d’avancement DOC-12…');
    expect(gelDe(etats, 'AVANCEMENT')).toBeNull();
    expect(gelDe(etats, 'CONGE')).toBeNull();
    expect(gelDe(undefined, 'CONGE')).toBeNull();
  });

  it('dit en une ligne ce qui gèle, demande ou décision programmée', () => {
    expect(detailGel(gelDe(etats, 'RECLASSEMENT'))).toBe('Gelée : demande DOC-12 (avancement) en cours');
    expect(detailGel(gelDe(etats, 'MUTATION'))).toBe('Gelée : retraite programmée au 01/03/2027');
    expect(detailGel(null)).toBe('');
  });
});
