import { describe, expect, it } from 'vitest';
import { contientTexte } from './structure';

describe('recherche dans les listes', () => {
  it('cherche sans tenir compte des accents', () => {
    expect(contientTexte(['Division de la Comptabilité Générale'], 'comptabilite generale')).toBe(true);
    expect(contientTexte(['Service Juridique'], 'budget')).toBe(false);
  });
});
