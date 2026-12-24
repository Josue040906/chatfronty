import { useEffect, useState } from 'react';
import { getAvertissementMutation } from '../api/agents';

/**
 * L'avertissement d'une mutation qui ferait descendre l'agent de niveau (chef de
 * service vers un poste d'agent…), demandé à l'API dès que le poste est choisi.
 * La mutation reste permise : l'écran prévient seulement avant la confirmation.
 */
export default function useAvertissementMutation(employeId, posteId) {
  const [resultat, setResultat] = useState({ cle: '', texte: null });
  const cle = employeId && posteId ? `${employeId}:${posteId}` : '';

  useEffect(() => {
    if (!cle) return undefined;
    let annule = false;
    getAvertissementMutation(employeId, posteId)
      .then((texte) => { if (!annule) setResultat({ cle, texte }); })
      .catch(() => { if (!annule) setResultat({ cle, texte: null }); });
    return () => { annule = true; };
  }, [cle, employeId, posteId]);

  return resultat.cle === cle ? resultat.texte : null;
}
