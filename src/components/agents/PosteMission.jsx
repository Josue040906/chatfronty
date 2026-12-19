import { MapPin } from 'lucide-react';

/**
 * Ce que fait le poste d'un agent et l'endroit où il l'exerce, d'après les
 * descriptions de l'organisation : le poste, son affectation, sa mission, puis
 * ce que fait sa division (ou son service, pour un poste rattaché au service).
 */
export default function PosteMission({
  poste, service, direction, division, descriptionPoste, descriptionService, descriptionDivision, lieuTravail,
}) {
  if (!poste) return null;
  const descriptionLieu = division ? descriptionDivision : descriptionService;
  return (
    <div className="poste-mission">
      <div className="poste-mission-bloc is-poste">
        <h3>{poste}</h3>
        <p className="poste-mission-direction">{[division, service, direction].filter(Boolean).join(' · ')}</p>
        {descriptionPoste
          ? <p className="poste-mission-texte">{descriptionPoste}</p>
          : <p className="poste-mission-texte is-vide">La description de ce poste n’est pas encore renseignée.</p>}
        {descriptionLieu && (
          <p className="poste-mission-direction">{division ? 'La division' : 'Le service'} : {descriptionLieu}</p>
        )}
        {lieuTravail && <p className="poste-mission-lieu"><MapPin size={14} aria-hidden="true" />{lieuTravail}</p>}
      </div>
    </div>
  );
}
