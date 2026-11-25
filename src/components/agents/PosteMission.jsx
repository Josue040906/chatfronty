import { BriefcaseBusiness, Building2 } from 'lucide-react';

/**
 * Ce que fait le poste d'un agent et l'endroit où il l'exerce, d'après les
 * descriptions de l'organisation. Deux colonnes : la mission du poste, puis sa
 * division (ou son service, pour un poste rattaché directement au service).
 */
export default function PosteMission({
  poste, service, direction, division, descriptionPoste, descriptionService, descriptionDivision,
}) {
  if (!poste) return null;
  const lieu = division || service;
  const descriptionLieu = division ? descriptionDivision : descriptionService;
  return (
    <div className="poste-mission">
      <div className="poste-mission-bloc is-poste">
        <p className="poste-mission-eyebrow"><BriefcaseBusiness size={14} aria-hidden="true" /> Le poste</p>
        <h3>{poste}</h3>
        {descriptionPoste
          ? <p className="poste-mission-texte">{descriptionPoste}</p>
          : <p className="poste-mission-texte is-vide">La description de ce poste n’est pas encore renseignée.</p>}
      </div>
      {lieu && (
        <div className="poste-mission-bloc">
          <p className="poste-mission-eyebrow">
            <Building2 size={14} aria-hidden="true" /> {division ? 'La division' : 'Le service'}
          </p>
          <h3>{lieu}</h3>
          <p className="poste-mission-direction">
            {[division ? service : null, direction].filter(Boolean).join(' · ')}
          </p>
          {descriptionLieu && <p className="poste-mission-texte">{descriptionLieu}</p>}
        </div>
      )}
    </div>
  );
}
