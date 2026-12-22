import { describe, expect, it } from 'vitest';
import { avertissementCompteDepart, avertissementCompteMutation } from './compteAgent';

const andry = { prenom: 'Andry', nom: 'RAKOTONDRABE', compte_utilisateur: true, service_id: 2 };
const hery = { prenom: 'Hery', nom: 'RANDRIAMAMPIONONA', compte_utilisateur: false, service_id: 4 };

describe('avertissement sur le compte SYGPERS', () => {
  it('prévient quand un agent avec un compte quitte le Service du Personnel', () => {
    expect(avertissementCompteMutation(andry, '4')).toContain('son compte sera fermé automatiquement');
  });

  it('ne dit rien pour une mutation dans le même service', () => {
    expect(avertissementCompteMutation(andry, 2)).toBe('');
  });

  it('ne dit rien pour un agent sans compte, ni sans service choisi', () => {
    expect(avertissementCompteMutation(hery, 2)).toBe('');
    expect(avertissementCompteMutation(andry, '')).toBe('');
  });

  it('prévient pour une retraite ou un départ seulement si l’agent a un compte', () => {
    expect(avertissementCompteDepart(andry)).toContain('Andry RAKOTONDRABE a un compte SYGPERS');
    expect(avertissementCompteDepart(hery)).toBe('');
  });
});
