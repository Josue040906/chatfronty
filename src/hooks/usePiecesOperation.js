import { useCallback, useEffect, useState } from 'react';
import { envoyerPiecesChoisies, getPiecesRequises } from '../api/piecesJustificatives';

/**
 * Les pièces justificatives d'une opération, choisies dans sa fenêtre puis
 * envoyées une fois l'opération enregistrée (une fenêtre fermée sans
 * enregistrer ne laisse rien). choix : { [pieceRequiseId]: { fichier } | { papier: true } }.
 */
export default function usePiecesOperation(operation) {
  const [pieces, setPieces] = useState([]);
  const [choix, setChoix] = useState({});

  useEffect(() => {
    if (!operation) return undefined;
    const controller = new AbortController();
    getPiecesRequises(operation, { signal: controller.signal })
      .then(setPieces)
      .catch(() => setPieces([]));
    return () => controller.abort();
  }, [operation]);

  const manquantes = pieces.filter((piece) => piece.obligatoire && !choix[piece.id]);

  /** Après l'enregistrement de l'opération : rend le message à ajouter, ou une chaîne vide. */
  const envoyer = useCallback(async ({ employeId, dateEffet, origine }) => {
    if (!pieces.length) return '';
    const echecs = await envoyerPiecesChoisies({
      employeId: Number(employeId), operation, dateEffet, pieces, choix, origine,
    });
    if (echecs.length) {
      return ` La pièce « ${echecs.join(' », « ')} » n’a pas pu être jointe : ajoutez-la depuis l’historique.`;
    }
    return manquantes.length
      ? ` Dossier incomplet : ${manquantes.length > 1 ? `${manquantes.length} pièces obligatoires manquent` : 'une pièce obligatoire manque'}.`
      : '';
  }, [choix, manquantes.length, operation, pieces]);

  // Une autre opération repart d'une liste vide.
  const [operationVue, setOperationVue] = useState(operation);
  if (operationVue !== operation) {
    setOperationVue(operation);
    setChoix({});
  }

  return { pieces, choix, setChoix, manquantes, envoyer };
}
