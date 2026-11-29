import { useMemo, useState } from 'react';
import { cleDivision, divisionsDesPostes } from '../utils/postes';

/**
 * Le choix « Division → Poste » d'un formulaire d'affectation.
 * Les postes d'un service se rangent par division ; ceux qui n'en ont pas
 * (chef de service, directeur…) sont rattachés directement au service.
 * La division n'est pas envoyée à l'API : c'est le poste choisi qui la donne.
 * Quand un poste est déjà choisi (préremplissage), sa division est retenue.
 */
export default function useDivisionPoste(postes, posteId, onPosteChange) {
  const [choix, setChoix] = useState({ source: null, valeur: '' });
  const divisions = useMemo(() => divisionsDesPostes(postes), [postes]);
  const posteChoisi = (postes || []).find((poste) => String(poste.id) === String(posteId));
  const division = choix.source === postes && choix.valeur
    ? choix.valeur
    : posteChoisi ? cleDivision(posteChoisi) : '';
  const postesDeLaDivision = useMemo(
    () => (division ? (postes || []).filter((poste) => cleDivision(poste) === division) : []),
    [postes, division],
  );

  function choisirDivision(valeur) {
    setChoix({ source: postes, valeur });
    if (posteChoisi && cleDivision(posteChoisi) !== valeur) onPosteChange('');
  }

  return {
    divisions,
    division,
    choisirDivision,
    postesDeLaDivision,
    // Un service sans division : le choix de la division ne sert à rien.
    avecDivisions: divisions.some((option) => option.valeur !== 'SERVICE'),
  };
}
