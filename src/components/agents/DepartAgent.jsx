import { useState } from 'react';
import { CalendarDays, DoorOpen, X } from 'lucide-react';
import { enregistrerDepart } from '../../api/agents';
import SignataireChamp from '../documents/SignataireChamp';
import { isoToday } from '../../utils/documentCycle';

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
  const nom = [agent.prenom, agent.nom].filter(Boolean).join(' ');
  const bornes = bornesDate(motif, agent.date_embauche, isoToday());

  async function confirmer(event) {
    event.preventDefault();
    setEnvoi({ running: true, error: '' });
    try {
      const resultat = await enregistrerDepart(agent.id, { motif, dateDepart: date, signataire, observation });
      onDone(resultat?.programmee ? `${resultat.message} (${nom})` : `Départ de ${nom} enregistré.`);
    } catch (err) {
      setEnvoi({ running: false, error: err?.message || 'Le départ n’a pas pu être enregistré.' });
    }
  }

  return (
    <div
      className="rf-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !envoi.running) onClose(); }}
    >
      <form className="rf-card depart-agent" role="dialog" aria-modal="true" aria-labelledby="depart-agent-titre"
        onSubmit={confirmer}>
        <header className="depart-agent-tete">
          <span className="rf-ico"><DoorOpen size={20} /></span>
          <div>
            <h2 id="depart-agent-titre">Départ de {nom}</h2>
            <p>L’affectation et la période de carrière en cours se ferment à cette date. Pour une retraite, passez par la Carrière.</p>
          </div>
          <button type="button" className="rf-icon-btn" aria-label="Fermer" onClick={onClose} disabled={envoi.running}>
            <X size={18} />
          </button>
        </header>

        <label className="depart-agent-champ">
          <span>Motif</span>
          <select value={motif} required onChange={(event) => setMotif(event.target.value)} disabled={envoi.running}>
            <option value="">Choisir le motif</option>
            {MOTIFS_DEPART.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
        <label className="depart-agent-champ">
          <span>Date du départ</span>
          <span className="depart-agent-date">
            <CalendarDays size={16} aria-hidden="true" />
            <input type="date" value={date} required min={bornes.min} max={bornes.max}
              onChange={(event) => setDate(event.target.value)} disabled={envoi.running} />
          </span>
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
        <SignataireChamp value={signataire} onChange={setSignataire} disabled={envoi.running} />
        <label className="depart-agent-champ">
          <span>Observation (facultatif)</span>
          <textarea rows={2} maxLength={1000} value={observation} disabled={envoi.running}
            onChange={(event) => setObservation(event.target.value)} />
        </label>

        {envoi.error && <p className="rf-error" role="alert">{envoi.error}</p>}
        <div className="depart-agent-actions">
          <button type="button" className="rf-btn" onClick={onClose} disabled={envoi.running}>Annuler</button>
          <button type="submit" className="rf-btn rf-btn-primary"
            disabled={envoi.running || !motif || !date || !signataire.trim()}>
            {envoi.running ? 'Enregistrement…' : 'Confirmer le départ'}
          </button>
        </div>
      </form>
    </div>
  );
}
