import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Les premiers éléments d'une liste, puis `pas` de plus à chaque demande.
 * Une nouvelle liste (filtre, recherche) repart du début.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useAfficherPlus(liste, pas = 30) {
  const [etat, setEtat] = useState({ source: liste, nombre: pas });
  const nombre = etat.source === liste ? etat.nombre : pas;
  return {
    visibles: liste.slice(0, nombre),
    reste: Math.max(0, liste.length - nombre),
    total: liste.length,
    plus: () => setEtat({ source: liste, nombre: nombre + pas }),
  };
}

/** « Afficher 30 de plus · 137 restants », sous une liste coupée. */
export default function AfficherPlus({ pagination, pas = 30, libelle = 'éléments' }) {
  if (pagination.reste === 0) return null;
  return (
    <div className="afficher-plus">
      <span>{pagination.total - pagination.reste} {libelle} sur {pagination.total}</span>
      <button type="button" className="rf-btn" onClick={pagination.plus}>
        <ChevronDown size={16} aria-hidden="true" />
        Afficher {Math.min(pas, pagination.reste)} de plus
      </button>
    </div>
  );
}
