import { Paperclip } from 'lucide-react';

/** Le bouton qui ouvre les pièces d'une opération, avec ce qui manque s'il manque quelque chose. */
export default function BoutonPieces({ manquantes = 0, onClick }) {
  return (
    <button type="button" className={`bouton-pieces${manquantes ? ' is-incomplet' : ''}`} onClick={onClick}>
      <Paperclip size={13} aria-hidden="true" />
      {manquantes
        ? `Pièces · ${manquantes} manquante${manquantes > 1 ? 's' : ''}`
        : 'Pièces'}
    </button>
  );
}
