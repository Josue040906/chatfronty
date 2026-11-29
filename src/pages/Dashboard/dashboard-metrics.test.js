import { describe, expect, it } from 'vitest';
import {
  getEmployeeDistribution,
  getMouvementsParAnnee,
  getPieSlices,
  getPieSlicePath,
} from './dashboard-metrics';

describe('dashboard chart metrics', () => {
  it('groups employee counts by service and includes missing assignments', () => {
    const employees = [
      { service: 'Budget' },
      { service: 'Budget' },
      { code_service: 'RH' },
      {},
    ];

    expect(getEmployeeDistribution(employees, 'service')).toEqual([
      { label: 'Budget', value: 2 },
      { label: 'Non renseigné', value: 1 },
      { label: 'RH', value: 1 },
    ]);
  });

  it('groups employee counts by direction', () => {
    expect(getEmployeeDistribution([
      { direction: 'Finances' },
      { direction: 'Finances' },
      { direction: 'Budget' },
    ], 'direction')).toEqual([
      { label: 'Finances', value: 2 },
      { label: 'Budget', value: 1 },
    ]);
  });

  it('builds a valid pie-slice path for the full circle', () => {
    expect(getPieSlicePath(0, 360, 100)).toContain('A 100 100 0 1 1');
  });

  it('computes contiguous pie slice angles that cover the full circle', () => {
    expect(getPieSlices([
      { label: 'Services', value: 1 },
      { label: 'Directions', value: 3 },
    ], 4)).toEqual([
      { label: 'Services', value: 1, startAngle: 0, endAngle: 90 },
      { label: 'Directions', value: 3, startAngle: 90, endAngle: 360 },
    ]);
  });
});

describe('getEmployeeDistribution par division', () => {
  it('range chaque agent dans sa division, et un chef de service hors division sous son service', () => {
    const items = getEmployeeDistribution([
      { division: 'Division du Contentieux', service: 'Service Juridique' },
      { division: 'Division du Contentieux', service: 'Service Juridique' },
      { division: null, service: 'Service Juridique' },
    ], 'division');

    expect(items).toEqual([
      { label: 'Division du Contentieux', value: 2 },
      { label: 'Service Juridique (hors divisions)', value: 1 },
    ]);
  });
});

describe('getMouvementsParAnnee', () => {
  it('compte les recrutés (avec leur liste) et les départs de chaque année, années vides comprises', () => {
    const serie = getMouvementsParAnnee([
      { id: 1, date_embauche: '2019-05-02' },
      { id: 2, date_embauche: '2019-01-10', date_depart: '2021-03-01' },
      { id: 3, date_embauche: '2021-07-01' },
    ]);
    expect(serie.map(({ year, value, departs }) => [year, value, departs]))
      .toEqual([['2019', 2, 0], ['2020', 0, 0], ['2021', 1, 1]]);
    expect(serie[0].agents.map((agent) => agent.id)).toEqual([2, 1]);
  });
});
