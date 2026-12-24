import { useEffect, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, Building2, Landmark, Mail, Network, Paperclip, School, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';

import { getDocumentTypes } from '../../api/documents';
import { getOrganisationData } from '../../api/organisation';
import { getPostes } from '../../api/postes';
import { getListesPieces } from '../../api/piecesJustificatives';
import { getEtablissementsAValider } from '../../api/etablissements';
import { TYPES_EMPLOI } from '../../utils/typeEmploi';

const GROUPES = [
  {
    titre: 'Organisation',
    detail: 'Directions, services, divisions et postes',
    entrees: [
      { cle: 'directions', titre: 'Directions', detail: 'Gérer les directions du ministère', Icone: Landmark },
      { cle: 'services', titre: 'Services', detail: 'Gérer les services et leur rattachement', Icone: Building2 },
      { cle: 'divisions', titre: 'Divisions et chefs', detail: 'Découper les services en divisions et désigner les chefs', Icone: Network },
      { cle: 'postes', titre: 'Postes', detail: 'Gérer les postes occupés par les agents', Icone: BriefcaseBusiness },
    ],
  },
  {
    titre: 'Référentiels',
    detail: 'Carrières et circuits des demandes',
    entrees: [
      { cle: 'parcours', titre: 'Parcours et grades', detail: 'Consulter les parcours de chaque type d’emploi et leurs grades', Icone: TrendingUp },
      { cle: 'destinataires', titre: 'Destinataires des demandes', detail: 'À qui chaque type de demande s’adresse par défaut', Icone: Mail },
      { cle: 'pieces', titre: 'Pièces justificatives', detail: 'Les pièces demandées pour chaque opération', Icone: Paperclip },
      { cle: 'etablissements', titre: 'Établissements proposés', detail: 'Valider ou refuser les établissements proposés pour les diplômes', Icone: School },
    ],
  },
];

export default function AdministrationPage() {
  // Les effectifs de chaque référentiel ; un nombre indisponible n'est pas affiché.
  const [nombres, setNombres] = useState({ parcours: TYPES_EMPLOI.length });

  useEffect(() => {
    let actif = true;
    const noter = (valeurs) => { if (actif) setNombres((etat) => ({ ...etat, ...valeurs })); };
    getOrganisationData().then(({ structure }) => {
      const services = structure.flatMap((direction) => direction.services);
      noter({
        directions: structure.filter((direction) => !direction.non_rattache).length,
        services: services.length,
        divisions: services.reduce((total, service) => total + service.divisions.length, 0),
      });
    }).catch(() => {});
    getPostes().then((postes) => noter({ postes: postes.length })).catch(() => {});
    getDocumentTypes().then((types) => noter({ destinataires: types.length })).catch(() => {});
    getListesPieces().then((listes) => noter({
      pieces: listes.reduce((total, liste) => total + liste.pieces.filter((piece) => piece.active).length, 0),
    })).catch(() => {});
    getEtablissementsAValider().then(({ etablissements }) => noter({ etablissements: etablissements.length })).catch(() => {});
    return () => { actif = false; };
  }, []);

  return (
    <div className="administration-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Administration</p>
          <h1 className="rf-title">Paramétrage</h1>
          <p className="rf-lead">
            Organisation, parcours de carrière et circuits des demandes.
          </p>
        </div>
      </header>

      <div className="parametrage-groupes">
        {GROUPES.map((groupe, rang) => (
          <section key={groupe.titre} className="rf-card parametrage-groupe" aria-label={groupe.titre}>
            <header>
              <h2>{groupe.titre}</h2>
              <p>{groupe.detail}</p>
            </header>
            {groupe.entrees.map(({ cle, titre, detail, Icone }, index) => (
              <Link key={cle} to={`/administration/${cle}`} className="parametrage-entree">
                <span className="parametrage-numero">{String((rang ? GROUPES[0].entrees.length : 0) + index + 1).padStart(2, '0')}</span>
                <span className="tableau-icone"><Icone size={18} aria-hidden="true" /></span>
                <span className="parametrage-textes"><strong>{titre}</strong><small>{detail}</small></span>
                <span className="parametrage-nombre">{nombres[cle] ?? ''}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
