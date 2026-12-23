import { describe, expect, it } from 'vitest';
import {
  APPLICABLE, delaiLabel, documentActions, documentEffect, documentPhase, formatJours, joursConge, joursJusqua,
  messageAccord,
} from './documentCycle';

const today = '2026-11-10';
const auteur = { userId: 5, role: 'SPERS_AGENT' };
const autreAgent = { userId: 8, role: 'SPERS_AGENT' };
const chef = { userId: 7, role: 'SPERS_CHEF' };

describe('documentPhase', () => {
  it('an accepted request waits for its granted date, then becomes applicable and stays so', () => {
    expect(documentPhase({ statut: 'ACCEPTE', dateEffet: '2026-11-22' }, today))
      .toEqual({ code: 'EN_ATTENTE', label: 'Accepté', jours: 12 });
    expect(documentPhase({ statut: 'ACCEPTE', dateEffet: '2026-11-10' }, today).code).toBe(APPLICABLE);
    expect(documentPhase({ statut: 'ACCEPTE', dateEffet: '2025-01-01' }, today).code).toBe(APPLICABLE);
    expect(documentPhase({ statut: 'CREE', dateEffet: '2025-01-01' }, today).label).toBe('Sans réponse');
    expect(documentPhase({ statut: 'APPLIQUE' }, today).label).toBe('Appliqué');
  });

  it('an archived document keeps its outcome', () => {
    expect(documentPhase({ statut: 'ANNULE', archivage: { le: '2026-11-09T10:00:00Z' } }, today))
      .toEqual({ code: 'ANNULE', label: 'Annulé · archivé', jours: null });
    expect(documentPhase({ statut: 'APPLIQUE', archive_le: '2026-11-09' }, today).label).toBe('Appliqué · archivé');
  });
});

describe('documentActions', () => {
  it('lets any staff member record the paper answer of a created request', () => {
    const creee = { statut: 'CREE', auteurId: 5, dateEffet: '2026-12-01' };
    expect(documentActions(creee, autreAgent, today))
      .toEqual({ repondre: true, appliquer: false, appliquerPlusTard: false, annuler: false, archiver: false, desarchiver: false });
    expect(documentActions(creee, auteur, today).annuler).toBe(true);
    expect(documentActions(creee, chef, today).annuler).toBe(true);
    expect(documentActions(creee, { userId: 9, role: 'AGENT' }, today).repondre).toBe(false);
  });

  it('lets any staff member apply an accepted request once its granted date is reached', () => {
    const attente = { statut: 'ACCEPTE', auteurId: 5, dateEffet: '2026-12-01' };
    expect(documentActions(attente, autreAgent, today))
      .toEqual({ repondre: false, appliquer: false, appliquerPlusTard: true, annuler: false, archiver: false, desarchiver: false });
    expect(documentActions({ ...attente, dateEffet: '2026-11-01' }, autreAgent, today).appliquer).toBe(true);
  });

  it('archives only an applied, refused or cancelled request', () => {
    expect(documentActions({ statut: 'APPLIQUE', auteurId: 5 }, autreAgent, today).archiver).toBe(true);
    expect(documentActions({ statut: 'REFUSE', auteurId: 5 }, autreAgent, today).archiver).toBe(true);
    expect(documentActions({ statut: 'ANNULE', auteurId: 5 }, autreAgent, today).archiver).toBe(true);
    expect(documentActions({ statut: 'CREE', auteurId: 5 }, auteur, today).archiver).toBe(false);
  });

  it('brings an archived document back out, and never archives it twice', () => {
    const archive = { statut: 'APPLIQUE', auteurId: 5, archivage: { le: '2026-11-09T10:00:00Z' } };
    expect(documentActions(archive, autreAgent, today)).toMatchObject({ archiver: false, desarchiver: true });
    expect(documentActions({ statut: 'ANNULE', archive_le: '2026-11-09' }, autreAgent, today).desarchiver).toBe(true);
    expect(documentActions({ statut: 'ANNULE' }, autreAgent, today).desarchiver).toBe(false);
  });
});

describe('documentEffect', () => {
  it('shows the grade before and after an advancement', () => {
    const effet = documentEffect({ donnees: {
      situationActuelle: { classeLibelle: '2e classe', echelonOrdre: 1 },
      situationDemandee: { classeLibelle: '2e classe', echelonOrdre: 2 },
    } }, 'AVANCEMENT');
    expect(effet).toEqual({ titre: 'Avancement', avant: ['2e classe · échelon 1'], apres: ['2e classe · échelon 2'] });
  });

  it('shows only what a transfer changes', () => {
    const effet = documentEffect({ donnees: {
      situationActuelle: { service: 'Paie', poste: 'Agent' },
      situationDemandee: { poste: 'Chef' },
    } }, 'MUTATION');
    expect(effet.avant).toEqual(['Poste : Agent']);
    expect(effet.apres).toEqual(['Poste : Chef']);
  });
});

describe('delays', () => {
  it('counts days and says them plainly', () => {
    expect(joursJusqua('2026-11-13', today)).toBe(3);
    expect(delaiLabel(1)).toBe('demain');
    expect(delaiLabel(12)).toBe('dans 12 jours');
  });
});

describe('leave', () => {
  it('counts calendar days, first and last included', () => {
    expect(joursConge('2026-12-10', '2026-12-12')).toBe(3);
    expect(joursConge('2026-12-12', '2026-12-10')).toBe(0);
    expect(formatJours(17.5)).toBe('17,5');
  });

  it('shows the absence and the days taken from the balance', () => {
    expect(documentEffect({ donnees: { dateDebut: '2026-12-10', dateFin: '2026-12-12' } }, 'CONGE').apres)
      .toEqual(['Absent du 10/12/2026 au 12/12/2026', '3 jours déduits du solde']);
  });
});

describe('titularisation', () => {
  it('shows the employment type, grade and indice before and after', () => {
    expect(documentEffect({ donnees: {
      situationActuelle: { typeEmploi: 'Agent contractuel', gradeCode: 'A19E', indice: 520 },
      situationDemandee: { typeEmploi: 'Fonctionnaire', gradeCode: '2C2E', indice: 530 },
    } }, 'TITULARISATION')).toEqual({
      titre: 'Titularisation',
      avant: ['Agent contractuel · A19E', 'Indice 520'],
      apres: ['Fonctionnaire · 2C2E', 'Indice 530'],
    });
  });

  it('décrit un reclassement par la catégorie et le grade', () => {
    expect(documentEffect({ donnees: {
      situationActuelle: { categorieCode: 'III', gradeCode: '2C1E', indice: 540 },
      situationDemandee: { categorieCode: 'V', gradeCode: 'A2C1E', indice: 560 },
    } }, 'RECLASSEMENT')).toEqual({
      titre: 'Reclassement',
      avant: ['Catégorie III', '2C1E · indice 540'],
      apres: ['Catégorie V', 'A2C1E · indice 560'],
    });
  });
});

describe('messageAccord', () => {
  it("dit si la demande est appliquée, le sera seule plus tard, ou attend encore", () => {
    expect(messageAccord('DOC-1', '2026-12-22', { applique: true }, '2026-12-22'))
      .toBe('Accord enregistré : la demande DOC-1 est appliquée, son effet est produit.');
    expect(messageAccord('DOC-1', '2027-01-15', { applique: false, date_effet: '2027-01-15' }, '2026-12-22'))
      .toBe('Accord enregistré : la demande DOC-1 s’appliquera automatiquement le 15/01/2027.');
    expect(messageAccord('DOC-1', '2026-12-22', { applique: false, raison: 'Le poste est complet.' }, '2026-12-22'))
      .toBe('Accord enregistré : la demande DOC-1 n’a pas encore pu s’appliquer : Le poste est complet. SYGPERS réessaiera seul chaque heure.');
  });

  it("parle de l'échange de postes pour une demande d'échange", () => {
    expect(messageAccord('DOC-1', '2026-12-22', { applique: true, echange: true }, '2026-12-22'))
      .toBe('Accord enregistré : la demande DOC-1 est appliquée avec l’autre demande de l’échange de postes, les deux agents ont changé de poste.');
    expect(messageAccord('DOC-1', '2026-12-22', { applique: false, echange: true, raison: 'Le poste est complet.' }, '2026-12-22'))
      .toBe('Accord enregistré : la demande DOC-1 s’appliquera avec l’autre demande de l’échange de postes, automatiquement, dès que celle-ci sera acceptée.');
  });
});
