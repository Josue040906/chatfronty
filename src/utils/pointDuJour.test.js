import { describe, expect, it } from 'vitest';
import { libelleCourt, rangerPointDuJour } from './pointDuJour';

const item = (code, count, label = 'Phrase de l’API') => ({ code, count, label, route: '/documents' });

describe('rangerPointDuJour', () => {
  it('range les sujets en trois groupes et met les congés à part', () => {
    const { groupes, rappels } = rangerPointDuJour([
      item('demandes_sans_reponse', 3),
      item('avancements_a_faire', 4),
      item('reclassements_a_faire', 2),
      item('releve_a_organiser', 5),
      item('anciennetes_30_jours', 6),
      item('conges_a_poser', 133),
    ]);
    expect(groupes.map((groupe) => [groupe.titre, groupe.items.map((i) => i.code)])).toEqual([
      ['À traiter', ['demandes_sans_reponse', 'avancements_a_faire', 'reclassements_a_faire']],
      ['À surveiller', ['releve_a_organiser']],
      ['À venir', ['anciennetes_30_jours']],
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
    expect(libelleCourt(item('reclassements_a_faire', 1))).toBe('reclassement à faire');
    expect(libelleCourt(item('avancements_a_faire', 8))).toBe('avancements à faire');
    expect(libelleCourt(item('anciennetes_30_jours', 2))).toBe('anciennetés sous 30 jours');
  });
});
