import { useState } from 'react';
import Fenetre from '../ui/Fenetre';
import { enregistrerDepart } from '../../api/agents';
import SignataireChamp from '../documents/SignataireChamp';
import PiecesOperation from '../carriere/PiecesOperation';
import usePiecesOperation from '../../hooks/usePiecesOperation';
import { isoToday } from '../../utils/documentCycle';
import { avertissementCompteDepart } from '../../utils/compteAgent';

// La retraite a son propre parcours (Carrière > Retraite, ou une demande de retraite).
const MOTIFS_DEPART = [
  { value: 'DEMISSION', label: 'Démission' },
  { value: 'FIN_CONTRAT', label: 'Fin de contrat' },
  { value: 'DETACHEMENT', label: 'Détachement' },
  { value: 'DISPONIBILITE', label: 'Mise en disponibilité' },
  { value: 'LICENCIEMENT', label: 'Licenciement' },
  { value: 'DECES', label: 'Décès' },
];

/**
 * Enregistrer le départ d'un agent (hors retraite) : motif, date et signataire de
 * la décision. L'affectation et la carrière en cours se ferment à cette date.
 */
/** Départs qui constatent un fait déjà survenu : leur date peut être passée (un décès ne peut pas être futur). */
const DEPARTS_CONSTATES = ['DECES', 'DEMISSION', 'FIN_CONTRAT'];

/** Bornes de la date selon le motif : un fait constaté peut être passé, une décision prend effet aujourd'hui ou plus tard. */
function bornesDate(motif, embauche, today) {
  if (motif === 'DECES') return { min: embauche || undefined, max: today };
  if (DEPARTS_CONSTATES.includes(motif)) return { min: embauche || undefined, max: undefined };
  return { min: today, max: undefined };
}

export default function DepartAgent({ agent, onDone, onClose }) {
  const [motif, setMotif] = useState('');
  const [date, setDate] = useState(isoToday());
  const [signataire, setSignataire] = useState('');
  const [observation, setObservation] = useState('');
  const [envoi, setEnvoi] = useState({ running: false, error: '' });
  const pieces = usePiecesOperation('DEPART');
  const nom = [agent.prenom, agent.nom].filter(Boolean).join(' ');
  const bornes = bornesDate(motif, agent.date_embauche, isoToday());

  async function confirmer(event) {
    event.preventDefault();
    setEnvoi({ running: true, error: '' });
    try {
      const resultat = await enregistrerDepart(agent.id, { motif, dateDepart: date, signataire, observation });
      const complement = await pieces.envoyer({
        employeId: agent.id, dateEffet: date, origine: { decisionId: resultat?.decisionId },
      });
      onDone((resultat?.programmee ? `${resultat.message} (${nom})` : `Départ de ${nom} enregistré.`) + complement);
    } catch (err) {
      setEnvoi({ running: false, error: err?.message || 'Le départ n’a pas pu être enregistré.' });
    }
  }

  return (
    <Fenetre
      titre="Enregistrer un départ"
      detail={`${nom} quitte les agents en activité : son affectation et sa période de carrière se ferment à cette date. Pour une retraite, passez par sa carrière.`}
      taille="petite"
      occupee={envoi.running}
      onClose={onClose}
      onSubmit={confirmer}
      pied={(
        <>
          <button type="button" className="rf-btn rf-btn-ghost" onClick={onClose} disabled={envoi.running}>Annuler</button>
          <button type="submit" className="rf-btn rf-btn-primary"
            disabled={envoi.running || !motif || !date || !signataire.trim()}>
            {envoi.running ? 'Enregistrement…' : 'Enregistrer le départ'}
          </button>
        </>
      )}
    >
        <label className="rf-field">
          <span className="rf-label">Motif</span>
          <select value={motif} required onChange={(event) => setMotif(event.target.value)} disabled={envoi.running}>
            <option value="">Choisir le motif</option>
            {MOTIFS_DEPART.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="rf-field">
          <span className="rf-label">Date du départ</span>
          <input type="date" value={date} required min={bornes.min} max={bornes.max}
            onChange={(event) => setDate(event.target.value)} disabled={envoi.running} />
          {motif && (
            <small>
              {motif === 'DECES'
                ? 'Un décès se constate : date du jour ou passée.'
                : DEPARTS_CONSTATES.includes(motif)
                  ? 'Date passée : le départ est constaté. Date à venir : il est programmé et appliqué automatiquement ce jour-là.'
                  : 'Décision : aujourd’hui ou à venir. Une date à venir est programmée et appliquée automatiquement ce jour-là.'}
            </small>
          )}
        </label>
        {avertissementCompteDepart(agent) && (
          <p className="compte-avertissement" role="alert">{avertissementCompteDepart(agent)}</p>
        )}
        <SignataireChamp value={signataire} onChange={setSignataire} disabled={envoi.running} />
        <PiecesOperation
          pieces={pieces.pieces}
          choix={pieces.choix}
          onChange={pieces.setChoix}
          manquantes={pieces.manquantes}
          disabled={envoi.running}
        />
        <label className="rf-field">
          <span className="rf-label">Observation (facultatif)</span>
          <textarea rows={2} maxLength={1000} value={observation} disabled={envoi.running}
            onChange={(event) => setObservation(event.target.value)} />
        </label>

        {envoi.error && <p className="rf-error" role="alert">{envoi.error}</p>}
    </Fenetre>
  );
}
