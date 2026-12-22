import { describe, expect, it } from 'vitest';
import { gelPar, gelentAussi } from './gelOperations';

const demande = (type_document_code, reference_document) => ({ type_document_code, reference_document });

describe('gel des opérations directes', () => {
  it('gèle entre elles les opérations qui changent le grade', () => {
    const ouvertes = [demande('RECLASSEMENT', 'DEM-12')];
    expect(gelPar('AVANCEMENT', ouvertes)?.detail).toBe('Gelée : demande de reclassement DEM-12 en cours');
    expect(gelPar('TITULARISATION', ouvertes)).not.toBeNull();
    expect(gelPar('MUTATION', ouvertes)).toBeNull();
    expect(gelPar('RECLASSEMENT', ouvertes)).toBeNull();
  });

  it('une retraite en cours gèle tout le reste, une mutation ou un congé rien d’autre', () => {
    expect(['AVANCEMENT', 'RECLASSEMENT', 'TITULARISATION', 'MUTATION']
      .every((code) => gelPar(code, [demande('RETRAITE', 'DEM-20')]))).toBe(true);
    expect(gelPar('AVANCEMENT', [demande('MUTATION', 'DEM-30'), demande('CONGE', 'DEM-31')])).toBeNull();
    expect(gelentAussi('RETRAITE')).toEqual([]);
  });
});
