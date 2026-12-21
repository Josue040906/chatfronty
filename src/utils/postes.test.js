import { describe, expect, it } from 'vitest';
import { divisionsDesPostes, libelleDivision, libellePoste, natureDepart, placePourAgent, totauxPostes, trierPostes } from './postes';

const libre = { intitule: 'Testeur', statut: 'LIBRE', libres: 1, occupes: 0, nombre_places: 1, occupants: [] };
const complet = { intitule: 'Comptable', statut: 'COMPLET', libres: 0, occupes: 2, nombre_places: 2, occupants: [{}, {}] };
const seLibere = {
  intitule: 'Juriste', statut: 'SE_LIBERE', libres: 0, occupes: 1, nombre_places: 1,
  se_libere_le: '2027-09-21', occupants: [{ depart_prevu: '2027-09-21' }],
};

describe('postes', () => {
  it('puts free posts first, then those opening up, then full ones', () => {
    expect(trierPostes([complet, seLibere, libre]).map((p) => p.intitule)).toEqual(['Testeur', 'Juriste', 'Comptable']);
  });

  it('says plainly whether a post can be taken', () => {
    expect(libellePoste(libre)).toBe('Testeur — 1 place libre');
    expect(libellePoste(complet)).toBe('Comptable — complet (2/2)');
    expect(libellePoste(seLibere)).toBe('Juriste — se libère le 21/09/2027');
  });

  it('adds up places, occupied seats and announced departures', () => {
    expect(totauxPostes([libre, complet, seLibere]))
      .toEqual({ postes: 3, places: 4, occupees: 3, libres: 1, departs: 1 });
  });

  it("groups a service's posts by division, service-level posts last", () => {
    const options = divisionsDesPostes([
      { id: 1, division_id: null, libres: 0 },
      { id: 2, division_id: 7, division: 'Paie', libres: 1 },
      { id: 3, division_id: 5, division: 'Carrières', libres: 2 },
      { id: 4, division_id: 7, division: 'Paie', libres: 1 },
    ]);
    expect(options.map((o) => o.valeur)).toEqual(['5', '7', 'SERVICE']);
    expect(libelleDivision(options[1])).toBe('Paie — 2 places libres');
    expect(libelleDivision(options[2])).toBe('Rattaché directement au service — complet');
  });

  it('dit quand une division complète voit une place se libérer', () => {
    const [budget] = divisionsDesPostes([
      { id: 1, division_id: 3, division: 'Budget', libres: 0, statut: 'SE_LIBERE', se_libere_le: '2027-06-01' },
      { id: 2, division_id: 3, division: 'Budget', libres: 0, statut: 'SE_LIBERE', se_libere_le: '2027-03-18' },
      { id: 3, division_id: 3, division: 'Budget', libres: 0, statut: 'COMPLET' },
    ]);
    expect(libelleDivision(budget)).toBe('Budget — se libère le 18/03/2027');
  });
});

describe('natureDepart', () => {
  it('nomme la raison du départ', () => {
    expect(natureDepart('DEMANDE_MUTATION')).toBe('mutation demandée');
    expect(natureDepart('DROIT_RETRAITE')).toBe('droit à la retraite');
    expect(natureDepart(null)).toBe('');
  });
});

describe('placePourAgent', () => {
  const poste = (occupants, places = 1) => ({ nombre_places: places, occupants });
  it('libre s’il reste une place, ou si c’est déjà le poste de l’agent', () => {
    expect(placePourAgent(poste([]), 5)).toEqual({ libre: true });
    expect(placePourAgent(poste([{ id: 5 }]), 5)).toEqual({ libre: true });
  });
  it('libre le jour du départ annoncé du titulaire', () => {
    expect(placePourAgent(poste([{ id: 1, depart_prevu: '2027-03-01', motif_depart: 'DEMANDE_MUTATION' }]), 5))
      .toEqual({ le: '2027-03-01' });
  });
  it('complet si le titulaire n’a que son droit à la retraite', () => {
    expect(placePourAgent(poste([{ id: 1, depart_prevu: '2027-03-01', motif_depart: 'DROIT_RETRAITE' }]), 5))
      .toEqual({ complet: true });
  });
  it('attend autant de départs qu’il en faut pour libérer une place', () => {
    expect(placePourAgent(poste([
      { id: 1, depart_prevu: '2027-06-01', motif_depart: 'DEPART_PROGRAMME' },
      { id: 2, depart_prevu: '2027-03-01', motif_depart: 'DEMANDE_RETRAITE' },
      { id: 3 },
    ], 2), 5)).toEqual({ le: '2027-06-01' });
  });
});
