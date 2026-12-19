import { describe, expect, it } from 'vitest';
import { prochainesDates } from './echeancier';

const types = [{ id: 1, libelle: 'Mutation' }];
const agents = [{ id: 7, prenom: 'Micka', nom: 'RAZAFINDRAKOTO' }];
const demande = (id, dateEffet, statut = 'ACCEPTE', reste = {}) => ({ id, dateEffet, statut, typeDocumentId: 1, employeId: 7, ...reste });
const lire = (demandes, options) => prochainesDates(demandes, types, agents, { today: '2026-12-19', ...options });

describe('prochainesDates', () => {
  it('trie par date et nomme l’agent et le type', () => {
    expect(lire([demande(1, '2027-01-10', 'CREE'), demande(2, '2026-12-21')])).toEqual([
      { id: 2, date: '2026-12-21', acceptee: true, type: 'Mutation', agent: 'Micka RAZAFINDRAKOTO' },
      { id: 1, date: '2027-01-10', acceptee: false, type: 'Mutation', agent: 'Micka RAZAFINDRAKOTO' },
    ]);
  });

  it('écarte les dates passées, les demandes closes ou impossibles', () => {
    expect(lire([
      demande(1, '2026-12-18'), demande(2, '2027-01-01', 'APPLIQUE'),
      demande(3, '2027-01-01', 'CREE', { empechement: 'Poste pris' }), demande(4, null),
    ])).toEqual([]);
  });

  it('se limite aux plus proches', () => {
    expect(lire([demande(1, '2027-03-01'), demande(2, '2027-01-01')], { limite: 1 }).map((d) => d.id)).toEqual([2]);
  });
});
