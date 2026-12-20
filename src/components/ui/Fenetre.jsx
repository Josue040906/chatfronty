import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * La fenêtre commune : un en-tête, un corps qui défile, un pied toujours visible.
 * panneau : elle glisse depuis la droite (choisir un agent) au lieu de s'ouvrir au centre.
 * cote : une colonne à gauche du corps (les étapes d'une création).
 * Avec onSubmit, c'est un formulaire. Échap et un clic à côté la ferment, sauf si elle est occupée.
 */
export default function Fenetre({
  titre, detail, surtitre, cote, pied, children, onClose, onSubmit, formRef,
  occupee = false, panneau = false, taille = 'moyenne', className = '',
}) {
  const id = useId();
  const fond = useRef(null);
  const [avant] = useState(() => document.activeElement);

  // Tant qu'une fenêtre est ouverte, seule elle défile : la page derrière reste immobile.
  useEffect(() => {
    const racine = document.documentElement;
    const ouvertes = Number(racine.dataset.fenetres || 0) + 1;
    racine.dataset.fenetres = String(ouvertes);
    racine.classList.add('a-fenetre');
    return () => {
      const restantes = Math.max(0, Number(racine.dataset.fenetres || 1) - 1);
      racine.dataset.fenetres = String(restantes);
      if (!restantes) racine.classList.remove('a-fenetre');
    };
  }, []);

  useEffect(() => {
    function echap(event) { if (event.key === 'Escape' && !occupee) onClose(); }
    document.addEventListener('keydown', echap);
    return () => document.removeEventListener('keydown', echap);
  }, [occupee, onClose]);

  // Le clavier entre dans la fenêtre à l'ouverture, et revient où il était à la fermeture.
  useEffect(() => {
    const cadre = fond.current?.firstElementChild;
    // Sans faire défiler la page derrière : seule la fenêtre reçoit le clavier.
    if (cadre && !cadre.contains(document.activeElement)) cadre.focus({ preventScroll: true });
    // Seulement si la fenêtre a vraiment disparu : React rejoue les effets en développement.
    return () => { setTimeout(() => { if (!cadre?.isConnected && avant?.isConnected) avant.focus?.(); }); };
  }, [avant]);

  const Cadre = onSubmit ? 'form' : 'section';
  return createPortal(
    <div
      ref={fond}
      className={`fenetre-fond${panneau ? ' is-panneau' : ''}`}
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !occupee) onClose(); }}
    >
      <Cadre
        ref={formRef}
        className={`fenetre is-${taille} ${className}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onSubmit={onSubmit}
      >
        <header className="fenetre-tete">
          <div>
            {surtitre && <p className="rf-eyebrow">{surtitre}</p>}
            <h2 id={id}>{titre}</h2>
            {detail && <div className="fenetre-detail">{detail}</div>}
          </div>
          <button type="button" className="fenetre-fermer" aria-label="Fermer" disabled={occupee} onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </header>
        <div className={`fenetre-milieu${cote ? ' a-cote' : ''}`}>
          {cote && <div className="fenetre-cote">{cote}</div>}
          <div className="fenetre-corps">{children}</div>
        </div>
        {pied && <footer className="fenetre-pied">{pied}</footer>}
      </Cadre>
    </div>,
    document.querySelector('.app-shell') || document.body,
  );
}
