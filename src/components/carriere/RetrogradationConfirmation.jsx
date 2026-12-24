import { useState } from 'react';
import Fenetre from '../ui/Fenetre';
import { retrograder } from '../../api/carrieres';
import { isoToday } from '../../utils/documentCycle';
import SignataireChamp from '../documents/SignataireChamp';

/**
 * Rétrogradation : l'agent descend à un échelon plus bas de son parcours, jusqu'au plus bas.
 * L'indice est celui de la grille pour le nouvel échelon. Elle est permise, mais l'écran
 * l'avertit avant la confirmation, et le chef du Service du Personnel est prévenu.
 */
export default function RetrogradationConfirmation({ employeId, agentNom, possibilites, onDone, onCancel }) {
  const echelons = possibilites?.echelons || [];
  const actuel = possibilites?.actuel || {};
  const [echelonId, setEchelonId] = useState(echelons[0] ? String(echelons[0].echelon_id) : '');
  const [dateEffet, setDateEffet] = useState(isoToday());
  const [acte, setActe] = useState({ signataire: '' });
  const [motif, setMotif] = useState('');
  const [envoi, setEnvoi] = useState({ running: false, error: '' });
  const choisi = echelons.find((echelon) => String(echelon.echelon_id) === echelonId);

  async function confirmer() {
    setEnvoi({ running: true, error: '' });
    try {
      const resultat = await retrograder(employeId, { echelonId, dateEffet, signataire: acte.signataire, motif });
      onDone?.(resultat?.message || 'Rétrogradation enregistrée.');
    } catch (err) {
      setEnvoi({ running: false, error: err?.message || 'La rétrogradation n’a pas pu être enregistrée.' });
    }
  }

  return (
    <Fenetre
      titre="Rétrogradation"
      detail={agentNom}
      occupee={envoi.running}
      onClose={onCancel}
      className="titularisation-carte"
      pied={(
        <>
          <button type="button" className="rf-btn rf-btn-ghost" disabled={envoi.running} onClick={onCancel}>Revenir</button>
          <button type="button" className="rf-btn rf-btn-danger"
            disabled={envoi.running || !choisi || !dateEffet || !acte.signataire.trim() || !motif.trim()} onClick={confirmer}>
            {envoi.running ? 'Enregistrement…' : 'Confirmer la rétrogradation'}
          </button>
        </>
      )}
    >
      <p className="titularisation-explication">
        Échelon actuel <strong>{actuel.code}</strong>, indice <strong>{actuel.indice}</strong>
        {choisi && <> → <strong>{choisi.code}</strong>, indice <strong>{choisi.indice}</strong></>}
      </p>
      {choisi?.avertissement && <p className="compte-avertissement" role="alert">{choisi.avertissement}</p>}
      <ol className="titularisation-echelle is-descente" aria-label="Échelons plus bas du parcours">
        {echelons.map((echelon) => (
          <li key={echelon.echelon_id} className={String(echelon.echelon_id) === echelonId ? 'is-propose' : ''}>
            <button type="button" className="echelle-choix" disabled={envoi.running}
              aria-pressed={String(echelon.echelon_id) === echelonId}
              onClick={() => setEchelonId(String(echelon.echelon_id))}>
              <strong>{echelon.code}</strong>
              <span>{echelon.indice}</span>
            </button>
          </li>
        ))}
      </ol>
      <label className="rf-field">
        <span className="rf-label">Date d’effet</span>
        <input type="date" value={dateEffet} min={isoToday()} onChange={(event) => setDateEffet(event.target.value)} />
      </label>
      <SignataireChamp value={acte.signataire} onChange={(signataire) => setActe({ signataire })} disabled={envoi.running} />
      <label className="rf-field">
        <span className="rf-label">Motif (obligatoire)</span>
        <textarea rows="3" maxLength="1000" value={motif} disabled={envoi.running}
          onChange={(event) => setMotif(event.target.value)} />
      </label>
      <p className="titularisation-note">
        L’agent passe à cet échelon à la date d’effet ; sa période actuelle se ferme la veille et son ancienneté
        dans l’échelon repart de ce jour. Une date à venir est programmée et appliquée automatiquement ce jour-là.
      </p>
      {envoi.error && <p className="rf-error" role="alert">{envoi.error}</p>}
    </Fenetre>
  );
}
