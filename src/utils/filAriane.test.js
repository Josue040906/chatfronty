import { describe, expect, it } from 'vitest';
import { filAriane } from './filAriane';

const noms = (chemin) => filAriane(chemin).map((maillon) => maillon.label);

describe('filAriane', () => {
  it('donne la section puis la page', () => {
    expect(noms('/agents')).toEqual(['Personnel', 'Agents']);
    expect(noms('/administration/services/')).toEqual(['Administration', 'Paramétrage', 'Services']);
  });

  it('ramène une fiche à sa liste', () => {
    expect(filAriane('/agents/12')[1]).toEqual({ label: 'Agents', to: '/agents' });
    expect(noms('/carrieres/12/analyse')).toEqual(['Personnel', 'Agents', 'Analyse de carrière']);
    expect(noms('/messages')).toEqual(['Personnel', 'E-mails aux agents']);
  });

  it('montre au chef les activités des agents', () => {
    expect(noms('/activites')).toEqual(['Votre espace', 'Mes activités']);
    expect(filAriane('/activites', 'SPERS_CHEF').map((m) => m.label)).toEqual(['Administration', 'Activités des agents']);
    expect(filAriane('/activites/7')[1]).toEqual({ label: 'Activités des agents', to: '/activites' });
  });

  it('reste vide pour une adresse inconnue', () => {
    expect(filAriane('/ailleurs')).toEqual([]);
    expect(filAriane(undefined)).toEqual([]);
  });
});
