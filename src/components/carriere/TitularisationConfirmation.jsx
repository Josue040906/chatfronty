import { useState } from 'react';
import Fenetre from '../ui/Fenetre';
import { titulariser } from '../../api/carrieres';
import { isoToday } from '../../utils/documentCycle';
import SignataireChamp from '../documents/SignataireChamp';
import PiecesOperation from './PiecesOperation';
import usePiecesOperation from '../../hooks/usePiecesOperation';

/**
 * Titularisation d'un contractuel ou d'un stagiaire : son indice actuel est
 * placé parmi les grades de fonctionnaire de sa catégorie. Le grade est celui de
 * même indice, sinon le premier au-dessus — il n'est pas au choix ; un humain
 * confirme la titularisation.
 */
export default function TitularisationConfirmation({ employeId, agentNom, analyse, premierJour, onDone, onCancel }) {
  // Première date d'effet : aujourd'hui, ou le jour où la durée du grade actuel sera accomplie.
  const minimum = premierJour || isoToday();
  const grade = analyse.suggestion;
  const [dateEffet, setDateEffet] = useState(minimum);
  const [acte, setActe] = useState({ signataire: '' });
  const [envoi, setEnvoi] = useState({ running: false, error: '' });
  const pieces = usePiecesOperation('TITULARISATION');

  const actuelle = analyse.situationActuelle || {};
  const options = analyse.options || [];
  const indice = Number(actuelle.indice);
  // L'intervalle : les grades autour de l'indice actuel, le retenu au milieu.
  const position = options.findIndex((o) => o.echelon_id === grade.echelon_id);
  const fenetre = options.slice(Math.max(0, position - 2), Math.max(0, position - 2) + 5);

  async function confirmer() {
    setEnvoi({ running: true, error: '' });
    try {
      const resultat = await titulariser(employeId, dateEffet, acte);
      const complement = await pieces.envoyer({ employeId, dateEffet, origine: { decisionId: resultat?.decisionId } });
      onDone?.((resultat?.programmee ? resultat.message : 'Titularisation enregistrée : l’agent est fonctionnaire.') + complement);
    } catch (err) {
      setEnvoi({ running: false, error: err?.message || 'La titularisation n’a pas pu être enregistrée.' });
    }
  }

  return (
    <Fenetre
      titre="Titularisation"
      detail={agentNom}
      occupee={envoi.running}
      onClose={onCancel}
      className="titularisation-carte"
      pied={(
        <>
          <button type="button" className="rf-btn rf-btn-ghost" disabled={envoi.running} onClick={onCancel}>Revenir</button>
          <button type="button" className="rf-btn rf-btn-primary"
            disabled={envoi.running || !dateEffet || !acte.signataire.trim()} onClick={confirmer}>
            {envoi.running ? 'Enregistrement…' : 'Confirmer la titularisation'}
          </button>
        </>
      )}
    >
      <p className="titularisation-explication">
        {analyse.typeEmploi} · indice actuel <strong>{actuelle.indice}</strong> → <strong>{grade.code}</strong> ({grade.libelle}),
        indice <strong>{grade.indice}</strong>
        {Number(grade.indice) === indice ? ' : même indice' : ' : premier indice supérieur'}
        {` — catégorie ${actuelle.categorie} conservée.`}
      </p>
      <ol className="titularisation-echelle" aria-label="Grades de fonctionnaire autour de l’indice actuel">
        {fenetre.map((option) => {
          const retenu = option.echelon_id === grade.echelon_id;
          return (
            <li key={option.echelon_id} className={`${retenu ? 'is-propose' : ''}${Number(option.indice) < indice ? ' is-dessous' : ''}`}>
              <strong>{option.code}</strong>
              <span>{option.indice}</span>
              {retenu && <em>{Number(option.indice) === indice ? 'Indice identique' : 'Premier au-dessus'}</em>}
            </li>
          );
        })}
      </ol>
      <label className="rf-field">
        <span className="rf-label">Date d’effet</span>
        <input type="date" value={dateEffet} min={minimum} onChange={(event) => setDateEffet(event.target.value)} />
      </label>
      <SignataireChamp value={acte.signataire} onChange={(signataire) => setActe({ signataire })} disabled={envoi.running} />
      <PiecesOperation
        pieces={pieces.pieces}
        choix={pieces.choix}
        onChange={pieces.setChoix}
        manquantes={pieces.manquantes}
        disabled={envoi.running}
      />
      <p className="titularisation-note">
        Il devient fonctionnaire à ce grade à la date d’effet, aujourd’hui ou à venir ; sa période actuelle se ferme
        la veille. Une date à venir est programmée et appliquée automatiquement ce jour-là.
      </p>
      {envoi.error && <p className="rf-error" role="alert">{envoi.error}</p>}
    </Fenetre>
  );
}
