import { describe, expect, it } from 'vitest';
import { libelleCourt, rangerPointDuJour } from './pointDuJour';

const item = (code, count, label = 'Phrase de l’API') => ({ code, count, label, route: '/documents' });

describe('rangerPointDuJour', () => {
  it('range les sujets en trois groupes et met les congés à part', () => {
    const { groupes, rappels } = rangerPointDuJour([
      item('demandes_sans_reponse', 3),
      item('releve_a_organiser', 5),
      item('anciennetes_du_mois', 6),
      item('conges_a_poser', 133),
    ]);
    expect(groupes.map((groupe) => [groupe.titre, groupe.items.map((i) => i.code)])).toEqual([
      ['À traiter', ['demandes_sans_reponse']],
      ['À surveiller', ['releve_a_organiser']],
      ['À venir', ['anciennetes_du_mois']],
    ]);
    expect(rappels.map((i) => i.code)).toEqual(['conges_a_poser']);
  });

  it('n’affiche pas un groupe vide et garde un sujet inconnu dans « À traiter »', () => {
    const { groupes } = rangerPointDuJour([item('nouveau_sujet', 2, 'Nouveau sujet de l’API')]);
    expect(groupes).toHaveLength(1);
    expect(groupes[0].titre).toBe('À traiter');
    expect(libelleCourt(groupes[0].items[0])).toBe('Nouveau sujet de l’API');
  });
});

describe('libelleCourt', () => {
  it('accorde le libellé au nombre', () => {
    expect(libelleCourt(item('dossiers_incomplets', 1))).toBe('dossier incomplet');
    expect(libelleCourt(item('dossiers_incomplets', 8))).toBe('dossiers incomplets');
  });
});
