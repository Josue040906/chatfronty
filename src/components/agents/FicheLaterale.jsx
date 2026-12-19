import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { getConges } from '../../api/carrieres';
import { getDemandesAgent } from '../../api/documents';
import { documentPhase, formatJour, formatJours } from '../../utils/documentCycle';

/**
 * Le côté de la fiche agent : ses congés de l'année et ses dernières demandes.
 * Lecture seule ; un bloc sans donnée (ou illisible) ne s'affiche pas.
 */
export default function FicheLaterale({ agentId, onNombre }) {
  const [conges, setConges] = useState(null);
  const [demandes, setDemandes] = useState([]);

  useEffect(() => {
    let actif = true;
    getConges(agentId)
      .then((resultat) => { if (actif) setConges(resultat); })
      .catch(() => { if (actif) setConges(null); });
    getDemandesAgent(agentId)
      .then((liste) => { if (!actif) return; const lignes = Array.isArray(liste) ? liste : []; setDemandes(lignes); onNombre?.(lignes.length); })
      .catch(() => { if (actif) setDemandes([]); });
    return () => { actif = false; };
  }, [agentId, onNombre]);

  const acquis = Number(conges?.acquis);
  const solde = Number(conges?.solde);
  const part = acquis > 0 ? Math.min(100, Math.max(0, (solde / acquis) * 100)) : null;
  const recentes = [...demandes].sort((a, b) => Number(b.id) - Number(a.id)).slice(0, 3);

  return (
    <>
      {conges && Number.isFinite(solde) && (
        <section className="rf-card fiche-bloc" aria-labelledby="fiche-conges">
          <div className="fiche-bloc-tete">
            <h2 id="fiche-conges">Congés</h2>
            {conges.annee && <span>Année {conges.annee}</span>}
          </div>
          <div className="fiche-conges">
            <p><strong>{formatJours(solde)}</strong> jours disponibles{acquis > 0 ? ` sur ${formatJours(acquis)}` : ''}</p>
            {part !== null && <span className="fiche-conges-jauge" aria-hidden="true"><i style={{ width: `${part}%` }} /></span>}
            {solde > 0 && !conges.enCongeJusquau && <p className="fiche-conges-note">À poser avant le 31/12/{conges.annee || new Date().getFullYear()}.</p>}
            {conges.enCongeJusquau && <p className="fiche-conges-note">En congé jusqu’au {formatJour(conges.enCongeJusquau)}.</p>}
          </div>
        </section>
      )}

      {recentes.length > 0 && (
        <section className="rf-card fiche-bloc" aria-labelledby="fiche-documents">
          <div className="fiche-bloc-tete"><h2 id="fiche-documents">Documents récents</h2><Link to={`/documents?employe=${agentId}`}>Tout voir</Link></div>
          <ul className="fiche-documents">
            {recentes.map((demande) => {
              const phase = documentPhase({ ...demande, dateEffet: demande.date_effet ?? demande.dateEffet });
              return (
                <li key={demande.id}>
                  <Link to={`/documents?document=${encodeURIComponent(demande.id)}`}>
                    <FileText size={16} aria-hidden="true" />
                    <span>
                      <strong>{demande.type_document || demande.objet || 'Demande'}</strong>
                      <small className="rf-mono">{demande.reference_document || '—'}</small>
                    </span>
                    <em className={`point-statut is-${phase.code.toLowerCase()}`}>{phase.label}</em>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
