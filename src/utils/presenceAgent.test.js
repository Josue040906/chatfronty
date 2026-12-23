import { describe, expect, it } from 'vitest';
import { comptesPresence, estParti, filtrerPresence } from './presenceAgent';

const actif = { id: 1 };
const retraite = { id: 2, date_retraite: '2026-01-01' };
const demission = { id: 3, date_depart: '2026-12-01', motif_depart: 'DEMISSION' };
const agents = [actif, retraite, demission];

describe('agents en activité et anciens agents', () => {
  it('reconnaît un agent parti, à la retraite ou pour un autre motif', () => {
    expect(estParti(actif)).toBe(false);
    expect(estParti(retraite)).toBe(true);
    expect(estParti(demission)).toBe(true);
  });

  it('filtre par présence, sans jamais perdre un dossier', () => {
    expect(filtrerPresence(agents, 'actifs')).toEqual([actif]);
    expect(filtrerPresence(agents, 'partis')).toEqual([retraite, demission]);
    expect(filtrerPresence(agents, 'tous')).toEqual(agents);
    expect(filtrerPresence(undefined, 'tous')).toEqual([]);
    expect(comptesPresence(agents)).toEqual({ actifs: 1, partis: 2, tous: 3 });
  });
});
