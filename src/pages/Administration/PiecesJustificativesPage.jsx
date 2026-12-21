import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { enregistrerListePieces, getListesPieces } from '../../api/piecesJustificatives';
import { useToast } from '../../components/ui/toastContext';
import { canManageReferentiels } from '../../utils/roles';

const PIECES_MAX = 10;

/** La liste modifiable d'une opération : ses pièces actives, dans leur ordre. */
function brouillonDe(liste) {
  return liste.pieces.filter((piece) => piece.active)
    .map((piece) => ({ id: piece.id, libelle: piece.libelle, obligatoire: Boolean(piece.obligatoire) }));
}

const identique = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Les pièces justificatives de chaque opération : leur nom, leur ordre et si
 * elles sont obligatoires. Modifiables par le chef du Service du Personnel ;
 * une pièce retirée reste dans les dossiers qui l'ont reçue et peut être remise.
 */
export default function PiecesJustificativesPage({ user }) {
  const toast = useToast();
  const peutModifier = canManageReferentiels(user);
  const [listes, setListes] = useState([]);
  const [brouillons, setBrouillons] = useState({});
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState('');

  useEffect(() => {
    let actif = true;
    getListesPieces()
      .then((resultat) => {
        if (!actif) return;
        setListes(resultat);
        setBrouillons(Object.fromEntries(resultat.map((liste) => [liste.operation, brouillonDe(liste)])));
      })
      .catch((err) => { if (actif) setErreur(err?.message || 'Impossible de charger les pièces.'); })
      .finally(() => { if (actif) setChargement(false); });
    return () => { actif = false; };
  }, []);

  function modifier(operation, transformer) {
    setBrouillons((courants) => ({ ...courants, [operation]: transformer(courants[operation] || []) }));
  }

  function deplacer(operation, index, sens) {
    modifier(operation, (lignes) => {
      const suivantes = [...lignes];
      const cible = index + sens;
      if (cible < 0 || cible >= suivantes.length) return lignes;
      [suivantes[index], suivantes[cible]] = [suivantes[cible], suivantes[index]];
      return suivantes;
    });
  }

  async function enregistrer(liste) {
    const lignes = (brouillons[liste.operation] || []).map((ligne) => ({ ...ligne, libelle: ligne.libelle.trim() }));
    if (lignes.some((ligne) => !ligne.libelle)) {
      toast.erreur('Donnez un nom à chaque pièce, ou retirez la ligne vide.');
      return;
    }
    setEnCours(liste.operation);
    try {
      const pieces = await enregistrerListePieces(liste.operation, lignes);
      const miseAJour = { ...liste, pieces };
      setListes((courantes) => courantes.map((item) => (item.operation === liste.operation ? miseAJour : item)));
      setBrouillons((courants) => ({ ...courants, [liste.operation]: brouillonDe(miseAJour) }));
      toast.succes(`${liste.nom} : liste des pièces enregistrée.`);
    } catch (err) {
      toast.erreur(err?.message || 'La liste n’a pas pu être enregistrée.');
    } finally {
      setEnCours('');
    }
  }

  return (
    <div className="administration-page rf-page pieces-parametrage">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Paramétrage · Référentiels</p>
          <h1 className="rf-title">Pièces justificatives</h1>
          <p className="rf-lead">Les pièces demandées pour chaque opération. Une pièce obligatoire manquante signale le dossier comme incomplet, sans bloquer l’opération.</p>
        </div>
      </header>

      {!peutModifier && <p className="rf-note">Seul le chef du Service du Personnel modifie ces listes.</p>}
      {chargement && <p className="rf-note" role="status">Chargement…</p>}
      {erreur && <p className="rf-error" role="alert">{erreur}</p>}

      <div className="pieces-parametrage-listes">
        {listes.map((liste) => {
          const lignes = brouillons[liste.operation] || [];
          const modifiee = !identique(lignes, brouillonDe(liste));
          const retirees = liste.pieces.filter((piece) => !piece.active
            && !lignes.some((ligne) => ligne.libelle.trim().toLowerCase() === piece.libelle.toLowerCase()));
          const occupe = enCours === liste.operation;
          return (
            <section key={liste.operation} className="rf-card pieces-parametrage-carte" aria-labelledby={`pieces-${liste.operation}`}>
              <header>
                <h2 id={`pieces-${liste.operation}`}>{liste.nom}</h2>
                <small>{lignes.length} pièce{lignes.length > 1 ? 's' : ''} · {lignes.filter((l) => l.obligatoire).length} obligatoire{lignes.filter((l) => l.obligatoire).length > 1 ? 's' : ''}</small>
              </header>

              {lignes.length === 0 && <p className="rf-note">Aucune pièce n’est demandée.</p>}
              <ol>
                {lignes.map((ligne, index) => (
                  <li key={ligne.id ?? `nouvelle-${index}`}>
                    {peutModifier ? (
                      <>
                        <input
                          type="text"
                          value={ligne.libelle}
                          maxLength={150}
                          placeholder="Nom de la pièce"
                          aria-label={`Nom de la pièce ${index + 1}`}
                          disabled={occupe}
                          onChange={(event) => modifier(liste.operation, (l) => l.map((x, i) => (i === index ? { ...x, libelle: event.target.value } : x)))}
                        />
                        <label className="pieces-parametrage-obligatoire">
                          <input type="checkbox" checked={ligne.obligatoire} disabled={occupe}
                            onChange={(event) => modifier(liste.operation, (l) => l.map((x, i) => (i === index ? { ...x, obligatoire: event.target.checked } : x)))} />
                          Obligatoire
                        </label>
                        <span className="pieces-parametrage-gestes">
                          <button type="button" className="rf-icon-btn" aria-label="Monter" disabled={occupe || index === 0}
                            onClick={() => deplacer(liste.operation, index, -1)}><ArrowUp size={15} /></button>
                          <button type="button" className="rf-icon-btn" aria-label="Descendre" disabled={occupe || index === lignes.length - 1}
                            onClick={() => deplacer(liste.operation, index, 1)}><ArrowDown size={15} /></button>
                          <button type="button" className="rf-icon-btn" aria-label={`Retirer ${ligne.libelle || 'cette pièce'}`} disabled={occupe}
                            onClick={() => modifier(liste.operation, (l) => l.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="pieces-parametrage-nom">{ligne.libelle}</span>
                        {ligne.obligatoire && <span className="pieces-parametrage-tag">Obligatoire</span>}
                      </>
                    )}
                  </li>
                ))}
              </ol>

              {peutModifier && (
                <>
                  {retirees.length > 0 && (
                    <p className="pieces-parametrage-retirees">
                      Retirées :{' '}
                      {retirees.map((piece) => (
                        <button key={piece.id} type="button" disabled={occupe || lignes.length >= PIECES_MAX}
                          title="Remettre cette pièce dans la liste"
                          onClick={() => modifier(liste.operation, (l) => [...l, { id: piece.id, libelle: piece.libelle, obligatoire: Boolean(piece.obligatoire) }])}>
                          <RotateCcw size={12} aria-hidden="true" />{piece.libelle}
                        </button>
                      ))}
                    </p>
                  )}
                  <footer>
                    <button type="button" className="rf-btn rf-btn-sm" disabled={occupe || lignes.length >= PIECES_MAX}
                      onClick={() => modifier(liste.operation, (l) => [...l, { libelle: '', obligatoire: false }])}>
                      <Plus size={15} aria-hidden="true" />Ajouter une pièce
                    </button>
                    {modifiee && (
                      <span>
                        <button type="button" className="rf-btn rf-btn-sm rf-btn-ghost" disabled={occupe}
                          onClick={() => setBrouillons((courants) => ({ ...courants, [liste.operation]: brouillonDe(liste) }))}>
                          Annuler
                        </button>
                        <button type="button" className="rf-btn rf-btn-sm rf-btn-primary" disabled={occupe} onClick={() => enregistrer(liste)}>
                          {occupe ? 'Enregistrement…' : 'Enregistrer'}
                        </button>
                      </span>
                    )}
                  </footer>
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
