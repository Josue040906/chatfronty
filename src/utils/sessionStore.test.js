import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adopterSession, ecrireSession, effacerSession, lireSession } from './sessionStore';

function stockage() {
  const valeurs = new Map();
  return {
    valeurs,
    getItem: (cle) => valeurs.get(cle) ?? null,
    setItem: (cle, valeur) => valeurs.set(cle, String(valeur)),
    removeItem: (cle) => valeurs.delete(cle),
  };
}

let navigateur;

/** Un onglet : son propre sessionStorage, le localStorage du navigateur partagé. */
function ouvrirOnglet() {
  const onglet = stockage();
  return () => {
    vi.stubGlobal('sessionStorage', onglet);
    vi.stubGlobal('localStorage', navigateur);
  };
}

beforeEach(() => {
  navigateur = stockage();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('session propre à chaque onglet', () => {
  it('une connexion dans un autre onglet ne change pas le compte du premier', () => {
    const ongletA = ouvrirOnglet();
    const ongletB = ouvrirOnglet();

    ongletA();
    ecrireSession({ userId: 4, accessToken: 'jeton-lova' }, { connexion: true });
    ongletB();
    ecrireSession({ userId: 6, accessToken: 'jeton-josette' }, { connexion: true });

    ongletA();
    expect(lireSession().accessToken).toBe('jeton-lova');
    ongletB();
    expect(lireSession().accessToken).toBe('jeton-josette');
  });

  it('un nouvel onglet adopte la dernière connexion, puis la garde', () => {
    ouvrirOnglet()();
    ecrireSession({ userId: 4, accessToken: 'jeton-lova' }, { connexion: true });

    const nouvel = ouvrirOnglet();
    nouvel();
    adopterSession();
    ouvrirOnglet()();
    ecrireSession({ userId: 6, accessToken: 'jeton-josette' }, { connexion: true });

    nouvel();
    expect(lireSession().accessToken).toBe('jeton-lova');
  });

  it('une mise à jour ne remplace pas la dernière connexion d’un autre compte', () => {
    const ongletA = ouvrirOnglet();
    ongletA();
    ecrireSession({ userId: 4, accessToken: 'jeton-lova' }, { connexion: true });
    ouvrirOnglet()();
    ecrireSession({ userId: 6, accessToken: 'jeton-josette' }, { connexion: true });

    ongletA();
    ecrireSession({ userId: 4, accessToken: 'jeton-lova', photo: 'p.jpg' });
    expect(JSON.parse(navigateur.getItem('user')).userId).toBe(6);
  });

  it('se déconnecter n’oublie la dernière connexion que si c’était ce compte', () => {
    const ongletA = ouvrirOnglet();
    ongletA();
    ecrireSession({ userId: 4, accessToken: 'jeton-lova' }, { connexion: true });
    const ongletB = ouvrirOnglet();
    ongletB();
    ecrireSession({ userId: 6, accessToken: 'jeton-josette' }, { connexion: true });

    ongletA();
    effacerSession();
    expect(JSON.parse(navigateur.getItem('user')).userId).toBe(6);

    ongletB();
    effacerSession();
    expect(navigateur.getItem('user')).toBeNull();
  });

  it('fonctionne sans stockage disponible', () => {
    vi.stubGlobal('sessionStorage', undefined);
    vi.stubGlobal('localStorage', undefined);
    expect(lireSession()).toBeNull();
    expect(() => ecrireSession({ userId: 1 })).not.toThrow();
  });
});
