import { useCallback, useEffect, useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import { getOperationsIncompletes } from '../../api/piecesJustificatives';
import LienAgent from '../../components/agents/LienAgent';
import BoutonPieces from '../../components/carriere/BoutonPieces';
import DossierPieces from '../../components/carriere/DossierPieces';
import { formatJour } from '../../utils/documentCycle';

/**
 * Les opérations auxquelles il manque une pièce justificative obligatoire,
 * de la plus récente à la plus ancienne. Chacune se complète ici, dans sa fenêtre.
 */
export default function PiecesManquantesPage() {
  const [etat, setEtat] = useState({ chargement: true, erreur: '', operations: [] });
  const [ouverte, setOuverte] = useState(null);

  const charger = useCallback((signal) => getOperationsIncompletes({ signal })
    .then((resultat) => setEtat({ chargement: false, erreur: '', operations: resultat?.operations || [] }))
    .catch((err) => {
      if (err?.name !== 'AbortError') {
        setEtat({ chargement: false, erreur: err?.message || 'La liste n’a pas pu être chargée.', operations: [] });
      }
    }), []);

  useEffect(() => {
    const controller = new AbortController();
    charger(controller.signal);
    return () => controller.abort();
  }, [charger]);

  const nom = (operation) => [operation.prenom, operation.nom].filter(Boolean).join(' ');

  return (
    <div className="rf-page pieces-manquantes-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Personnel</p>
          <h1 className="rf-title">Pièces manquantes</h1>
          <p className="rf-lead">Opérations dont une pièce justificative obligatoire manque.</p>
        </div>
      </header>

      {etat.chargement && <p className="rf-note" role="status">Chargement…</p>}
      {etat.erreur && <p className="rf-error" role="alert">{etat.erreur}</p>}
      {!etat.chargement && !etat.erreur && etat.operations.length === 0 && (
        <div className="etat-vide">
          <span><FileCheck2 size={22} aria-hidden="true" /></span>
          <h1>Aucune pièce ne manque</h1>
          <p>Toutes les opérations ont leurs pièces obligatoires.</p>
        </div>
      )}
      {etat.operations.length > 0 && (
        <div className="rf-card tableau pieces-manquantes">
          <div className="tableau-tete" aria-hidden="true">
            <span>Agent</span><span>Opération</span><span>Pièces manquantes</span><span />
          </div>
          {etat.operations.map((operation) => (
            <div className="tableau-ligne" key={operation.id}>
              <span className="tableau-textes">
                <strong><LienAgent id={operation.employe_id} nom={nom(operation)} variante="texte" /></strong>
                <small className="rf-mono">{operation.matricule}</small>
              </span>
              <span className="tableau-textes">
                <strong>{operation.nom_operation}</strong>
                <small>Effet le {formatJour(operation.date_effet)}</small>
              </span>
              <span className="pieces-manquantes-liste">{operation.pieces_manquantes}</span>
              <BoutonPieces manquantes={Number(operation.nombre_manquantes)} onClick={() => setOuverte(operation)} />
            </div>
          ))}
        </div>
      )}

      {ouverte && (
        <DossierPieces
          employeId={ouverte.employe_id}
          agentNom={`${nom(ouverte)} · ${ouverte.matricule || ''}`}
          operation={ouverte.operation_code}
          dateEffet={String(ouverte.date_effet).slice(0, 10)}
          origine={{ documentId: ouverte.document_id || undefined, decisionId: ouverte.decision_id || undefined }}
          onClose={() => setOuverte(null)}
          onChange={() => charger()}
        />
      )}
    </div>
  );
}
