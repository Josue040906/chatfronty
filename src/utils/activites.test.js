import { describe, expect, it } from 'vitest';
import { decouperDescription, nomDuCompte } from './activites';

describe('decouperDescription', () => {
  it('sépare le titre du détail au premier « : » ou « — », et lit les dates', () => {
    expect(decouperDescription('Avancement d\'échelon de l\'agent DEMO-009 : 2e classe, échelon 1 vers 2e classe, échelon 2 à compter du 2026-12-07'))
      .toEqual({ titre: 'Avancement d\'échelon de l\'agent DEMO-009', detail: '2e classe, échelon 1 vers 2e classe, échelon 2 à compter du 07/12/2026' });
  });

  it('garde une description courte entière', () => {
    expect(decouperDescription('Application de la demande DOC-2026-00004')).toEqual({ titre: 'Application de la demande DOC-2026-00004', detail: '' });
    expect(decouperDescription('')).toEqual({ titre: 'Aucune description disponible.', detail: '' });
  });
});

describe('nomDuCompte', () => {
  it("nomme un compte par son agent, sinon par son e-mail", () => {
    expect(nomDuCompte({ prenom: 'Faly', nom: 'RAKOTO', email: 'f@exemple.mg' })).toBe('Faly RAKOTO');
    expect(nomDuCompte({ email: 'f@exemple.mg' })).toBe('f@exemple.mg');
    expect(nomDuCompte(null)).toBe('Compte sans nom');
  });
});
