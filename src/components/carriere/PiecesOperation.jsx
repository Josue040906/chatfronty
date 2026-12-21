import { useState } from 'react';
import { FileCheck2, Paperclip, X } from 'lucide-react';

const ACCEPTES = 'application/pdf,image/jpeg,image/png,image/webp';
const TAILLE_MAX = 4 * 1024 * 1024;

/** La liste des pièces dans une fenêtre d'opération : joindre un fichier, ou « au dossier papier ». */
export default function PiecesOperation({ pieces, choix, onChange, manquantes = [], disabled = false }) {
  const [erreur, setErreur] = useState('');
  if (!pieces.length) return null;

  function choisir(id, valeur) {
    setErreur('');
    const suivant = { ...choix };
    if (valeur) suivant[id] = valeur;
    else delete suivant[id];
    onChange(suivant);
  }

  function fichierChoisi(piece, event) {
    const fichier = event.target.files?.[0];
    event.target.value = '';
    if (!fichier) return;
    if (!ACCEPTES.split(',').includes(fichier.type)) {
      setErreur('Une pièce est un PDF ou une image (JPEG, PNG, WebP).');
      return;
    }
    if (fichier.size > TAILLE_MAX) {
      setErreur('Une pièce fait 4 Mo au plus.');
      return;
    }
    choisir(piece.id, { fichier });
  }

  return (
    <section className="pieces-operation" aria-label="Pièces justificatives">
      <p className="rf-eyebrow">Pièces justificatives</p>
      <ul>
        {pieces.map((piece) => {
          const choisi = choix[piece.id];
          return (
            <li key={piece.id} className={choisi ? 'is-recue' : undefined}>
              <span className="pieces-operation-nom">
                {piece.libelle}
                {piece.obligatoire && <b title="Obligatoire"> *</b>}
              </span>
              {choisi ? (
                <span className="pieces-operation-etat">
                  {choisi.fichier
                    ? <><Paperclip size={14} aria-hidden="true" /><span>{choisi.fichier.name}</span></>
                    : <><FileCheck2 size={14} aria-hidden="true" /><span>Au dossier papier</span></>}
                  <button type="button" aria-label={`Retirer : ${piece.libelle}`} disabled={disabled}
                    onClick={() => choisir(piece.id, null)}>
                    <X size={14} aria-hidden="true" />
                  </button>
                </span>
              ) : (
                <span className="pieces-operation-actions">
                  <label className={`rf-btn rf-btn-sm${disabled ? ' is-desactive' : ''}`}>
                    <Paperclip size={14} aria-hidden="true" />
                    Joindre
                    <input type="file" accept={ACCEPTES} hidden disabled={disabled}
                      onChange={(event) => fichierChoisi(piece, event)} />
                  </label>
                  <button type="button" className="rf-btn rf-btn-sm rf-btn-ghost" disabled={disabled}
                    onClick={() => choisir(piece.id, { papier: true })}>
                    Au dossier papier
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {erreur && <p className="rf-error" role="alert">{erreur}</p>}
      {manquantes.length > 0 && (
        <p className="pieces-operation-alerte">
          {manquantes.length > 1 ? `${manquantes.length} pièces obligatoires manquent` : 'Une pièce obligatoire manque'} :
          l’opération sera enregistrée, son dossier signalé incomplet.
        </p>
      )}
    </section>
  );
}
