import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map();

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: (key) => storage.get(key) ?? null });
  storage.set('user', JSON.stringify({ accessToken: 'test-session-token' }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  storage.clear();
});

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
});

const pieces = [
  { id: 1, libelle: 'Décision signée', obligatoire: true },
  { id: 2, libelle: 'Fiche de notation', obligatoire: false },
  { id: 3, libelle: 'Avis du chef', obligatoire: false },
];

describe('pièces justificatives API', () => {
  it('notes the operation first, then sends each chosen piece', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(json({ complet: true })));
    vi.stubGlobal('fetch', fetchMock);
    const { envoyerPiecesChoisies } = await import('./piecesJustificatives');
    const fichier = new File(['%PDF-1.7'], 'decision.pdf', { type: 'application/pdf' });

    const echecs = await envoyerPiecesChoisies({
      employeId: 7, operation: 'AVANCEMENT', dateEffet: '2027-01-12', pieces,
      choix: { 1: { fichier }, 2: { papier: true } }, origine: { decisionId: 12 },
    });

    expect(echecs).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [urlOperation, initOperation] = fetchMock.mock.calls[0];
    expect(urlOperation).toContain('/api/pieces-justificatives/operation');
    expect(JSON.parse(initOperation.body)).toEqual({
      employeId: 7, operation: 'AVANCEMENT', dateEffet: '2027-01-12', documentId: null, decisionId: 12,
    });
    const fichierEnvoye = fetchMock.mock.calls[1][1].body;
    expect(fichierEnvoye.get('pieceRequiseId')).toBe('1');
    expect(fichierEnvoye.get('file').name).toBe('decision.pdf');
    expect(fichierEnvoye.get('papier')).toBeNull();
    const papier = fetchMock.mock.calls[2][1].body;
    expect(papier.get('pieceRequiseId')).toBe('2');
    expect(papier.get('papier')).toBe('true');
  });

  it('names the pieces that could not be sent, without stopping the others', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ complet: false }))
      .mockResolvedValueOnce(json({ message: 'Une pièce fait 4 Mo au plus.' }, 400))
      .mockResolvedValueOnce(json({ complet: false }));
    vi.stubGlobal('fetch', fetchMock);
    const { envoyerPiecesChoisies } = await import('./piecesJustificatives');

    const echecs = await envoyerPiecesChoisies({
      employeId: 7, operation: 'MUTATION', dateEffet: '2027-01-12', pieces,
      choix: { 1: { papier: true }, 3: { papier: true } },
    });

    expect(echecs).toEqual(['Décision signée']);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
