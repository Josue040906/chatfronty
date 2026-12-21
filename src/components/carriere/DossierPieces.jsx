import { useCallback, useEffect, useState } from 'react';
import { Eye, FileCheck2, Paperclip, X } from 'lucide-react';
import Fenetre from '../ui/Fenetre';
import { getDossierPieces, indiquerPiece, retirerPiece } from '../../api/piecesJustificatives';
import { lirePieceScannee } from '../../api/piecesScannees';
import { formatJour } from '../../utils/documentCycle';

const ACCEPTES = 'application/pdf,image/jpeg,image/png,image/webp';
const TAILLE_MAX = 4 * 1024 * 1024;

/** « 21/12/2026 à 14:05 » pour l'indication d'une pièce. */
function quand(valeur) {
  if (!valeur) return '';
  const date = new Date(valeur);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.toLocaleDateString('fr-FR')} à ${date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
}

/**
 * Le dossier de pièces d'une opération déjà enregistrée : chaque pièce reçue
 * (à consulter, ou à retirer si elle a été indiquée par erreur) ou manquante
 * (à joindre, ou à indiquer « au dossier papier »). Chaque geste part tout de suite.
 * onChange : le dossier vient de changer (pour mettre à jour la liste d'où il est ouvert).
 */
export default function DossierPieces({ employeId, agentNom, operation, dateEffet, origine, onClose, onChange }) {
  const [dossier, setDossier] = useState(null);
  const [envoi, setEnvoi] = useState({ cle: '', erreur: '' });

  const charger = useCallback((signal) => getDossierPieces(employeId, operation, dateEffet, { signal })
    .then(setDossier)
    .catch((err) => {
      if (err?.name !== 'AbortError') setEnvoi({ cle: '', erreur: err?.message || 'Le dossier n’a pas pu être chargé.' });
    }), [employeId, operation, dateEffet]);

  useEffect(() => {
    const controller = new AbortController();
    charger(controller.signal);
    return () => controller.abort();
  }, [charger]);

  async function agir(cle, action) {
    setEnvoi({ cle, erreur: '' });
    try {
      await action();
      await charger();
      onChange?.();
      setEnvoi({ cle: '', erreur: '' });
    } catch (err) {
      setEnvoi({ cle: '', erreur: err?.message || 'La pièce n’a pas pu être enregistrée.' });
    }
  }

  function joindre(piece, event) {
    const fichier = event.target.files?.[0];
    event.target.value = '';
    if (!fichier) return;
    if (!ACCEPTES.split(',').includes(fichier.type)) {
      setEnvoi({ cle: '', erreur: 'Une pièce est un PDF ou une image (JPEG, PNG, WebP).' });
      return;
    }
    if (fichier.size > TAILLE_MAX) {
      setEnvoi({ cle: '', erreur: 'Une pièce fait 4 Mo au plus.' });
      return;
    }
    void agir(`p${piece.pieceRequiseId}`, () => indiquerPiece({
      employeId, operation, dateEffet, pieceRequiseId: piece.pieceRequiseId, choix: { fichier }, origine,
    }));
  }

  async function consulter(piece) {
    // Fenêtre ouverte tout de suite : le navigateur bloque une ouverture différée.
    const vue = window.open('', '_blank');
    try {
      const url = URL.createObjectURL(await lirePieceScannee(piece.pieceScanneeId));
      if (vue) vue.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      vue?.close();
      setEnvoi({ cle: '', erreur: err?.message || 'La pièce n’a pas pu être ouverte.' });
    }
  }

  const occupe = Boolean(envoi.cle);
  const nom = dossier?.nom || 'Opération';

  return (
    <Fenetre
      surtitre="Pièces justificatives"
      titre={`${nom} du ${formatJour(dateEffet)}`}
      detail={agentNom}
      taille="petite"
      className="dossier-pieces"
      occupee={occupe}
      onClose={onClose}
      pied={<button type="button" className="rf-btn rf-btn-primary" disabled={occupe} onClick={onClose}>Fermer</button>}
    >
      {!dossier && !envoi.erreur && <p className="rf-note">Chargement du dossier…</p>}
      {dossier && dossier.pieces.length === 0 && (
        <p className="rf-note">Aucune pièce n’est demandée pour cette opération.</p>
      )}
      {dossier && dossier.pieces.length > 0 && (
        <section className="pieces-operation" aria-label="Pièces de l’opération">
          <ul>
            {dossier.pieces.map((piece) => {
              const recue = piece.etat !== 'MANQUANTE';
              const cle = `p${piece.pieceRequiseId}`;
              return (
                <li key={piece.pieceRequiseId} className={recue ? 'is-recue' : undefined}>
                  <span className="pieces-operation-nom">
                    {piece.libelle}
                    {piece.obligatoire && <b title="Obligatoire"> *</b>}
                    {recue && (
                      <small>
                        {piece.etat === 'RECUE_PAPIER' ? 'Au dossier papier' : piece.nomFichier || 'Fichier joint'}
                        {piece.indiquePar ? ` · ${piece.indiquePar}` : ''}
                        {quand(piece.indiqueLe) ? `, le ${quand(piece.indiqueLe)}` : ''}
                      </small>
                    )}
                  </span>
                  {recue ? (
                    <span className="pieces-operation-etat">
                      {piece.etat === 'RECUE_FICHIER' ? (
                        <button type="button" className="rf-btn rf-btn-sm" onClick={() => consulter(piece)}>
                          <Eye size={14} aria-hidden="true" />Voir
                        </button>
                      ) : <FileCheck2 size={15} aria-hidden="true" />}
                      <button type="button" aria-label={`Retirer : ${piece.libelle}`} title="Retirer (indiquée par erreur)"
                        disabled={occupe} onClick={() => agir(cle, () => retirerPiece(piece.operationPieceId))}>
                        <X size={14} aria-hidden="true" />
                      </button>
                    </span>
                  ) : (
                    <span className="pieces-operation-actions">
                      <label className={`rf-btn rf-btn-sm${occupe ? ' is-desactive' : ''}`}>
                        <Paperclip size={14} aria-hidden="true" />
                        {envoi.cle === cle ? 'Envoi…' : 'Joindre'}
                        <input type="file" accept={ACCEPTES} hidden disabled={occupe} onChange={(event) => joindre(piece, event)} />
                      </label>
                      <button type="button" className="rf-btn rf-btn-sm rf-btn-ghost" disabled={occupe}
                        onClick={() => agir(cle, () => indiquerPiece({
                          employeId, operation, dateEffet, pieceRequiseId: piece.pieceRequiseId, choix: { papier: true }, origine,
                        }))}>
                        Au dossier papier
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {dossier.obligatoiresManquantes > 0 ? (
            <p className="pieces-operation-alerte">
              {dossier.obligatoiresManquantes > 1
                ? `${dossier.obligatoiresManquantes} pièces obligatoires manquent : le dossier est incomplet.`
                : 'Une pièce obligatoire manque : le dossier est incomplet.'}
            </p>
          ) : <p className="pieces-operation-complet">Toutes les pièces obligatoires sont là.</p>}
        </section>
      )}
      {envoi.erreur && <p className="rf-error" role="alert">{envoi.erreur}</p>}
    </Fenetre>
  );
}
