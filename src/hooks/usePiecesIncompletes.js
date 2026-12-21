import { useCallback, useEffect, useState } from 'react';
import { getOperationsIncompletes } from '../api/piecesJustificatives';

/** La clé d'une opération : sa nature et sa date d'effet (jour seulement). */
export function clePieces(operation, dateEffet) {
  return `${operation}|${String(dateEffet || '').slice(0, 10)}`;
}

/**
 * Les opérations d'un agent auxquelles il manque une pièce obligatoire :
 * manquantes(operation, dateEffet) rend leur nombre (0 si le dossier est complet ou inconnu).
 * actif : faux pour un compte qui n'a pas accès aux pièces (rien n'est demandé).
 */
export default function usePiecesIncompletes(employeId, actif = true) {
  const [parOperation, setParOperation] = useState({});
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!employeId || !actif) return undefined;
    const controller = new AbortController();
    getOperationsIncompletes({ employeId, signal: controller.signal })
      .then((resultat) => {
        const carte = {};
        (resultat?.operations || []).forEach((operation) => {
          carte[clePieces(operation.operation_code, operation.date_effet)] = Number(operation.nombre_manquantes) || 1;
        });
        setParOperation(carte);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [employeId, actif, version]);

  const manquantes = useCallback((operation, dateEffet) => parOperation[clePieces(operation, dateEffet)] || 0,
    [parOperation]);
  const recharger = useCallback(() => setVersion((v) => v + 1), []);
  return { manquantes, recharger };
}
