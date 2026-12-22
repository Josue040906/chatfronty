import { useState } from 'react';
import { Check, Stamp } from 'lucide-react';
import Fenetre from '../ui/Fenetre';
import { deciderDocument } from '../../api/documents';
import { isoToday } from '../../utils/documentCycle';
import SignataireChamp from './SignataireChamp';
import PiecesOperation from '../carriere/PiecesOperation';
import usePiecesOperation from '../../hooks/usePiecesOperation';

/**
 * La réponse reçue sur papier à une demande : acceptée (signataire, acte, date
 * d'effet accordée) ou refusée (signataire, motif). L'API garde qui l'a saisie.
 */
export default function ReponseDemande({ document, employeId, intitule, typeCode, onDone, onCancel }) {
  const today = isoToday();
  const [form, setForm] = useState({
    decision: 'ACCEPTE',
    signataire: '',
    dateDecision: today,
    dateEffet: document.dateEffet ? String(document.dateEffet).slice(0, 10) : '',
    motif: '',
  });
  const [envoi, setEnvoi] = useState({ running: false, error: '' });
  const acceptee = form.decision === 'ACCEPTE';
  // Les dates d'un congé sont celles de la demande.
  const dateAccordee = acceptee && typeCode !== 'CONGE';
  // Un accord : les pièces de l'opération (décision signée, justificatifs) se joignent ici.
  const pieces = usePiecesOperation(acceptee ? typeCode : null);
  const agentId = employeId ?? document.employeId;

  function changer(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  async function enregistrer(event) {
    event.preventDefault();
    setEnvoi({ running: true, error: '' });
    try {
      const resultat = await deciderDocument(document.id, {
        decision: form.decision,
        signataire: form.signataire,
        dateDecision: form.dateDecision,
        motif: acceptee ? null : form.motif || null,
        dateEffet: dateAccordee ? form.dateEffet || null : null,
      });
      const effet = dateAccordee && form.dateEffet ? form.dateEffet : document.dateEffet;
      const complement = acceptee && agentId && effet
        ? await pieces.envoyer({ employeId: agentId, dateEffet: String(effet).slice(0, 10), origine: { documentId: document.id } })
        : '';
      onDone?.(form.decision, effet, complement, resultat);
    } catch (err) {
      setEnvoi({ running: false, error: err?.message || 'La réponse n’a pas pu être enregistrée.' });
    }
  }

  return (
    <Fenetre
      titre="Saisir la réponse reçue"
      detail={intitule}
      taille="petite"
      className="reponse-demande"
      occupee={envoi.running}
      onClose={onCancel}
      onSubmit={enregistrer}
      pied={(
        <>
          <button type="button" className="rf-btn rf-btn-ghost" disabled={envoi.running} onClick={onCancel}>Revenir</button>
          <button type="submit" className="rf-btn rf-btn-primary" disabled={envoi.running}>
            <Check size={16} aria-hidden="true" />
            {envoi.running ? 'Enregistrement…' : acceptee ? 'Enregistrer l’accord' : 'Enregistrer le refus'}
          </button>
        </>
      )}
    >
      <p className="fenetre-note"><Stamp size={16} aria-hidden="true" />Réponse reçue sur papier, signée : elle fera foi pour appliquer la demande.</p>
      <div className="rf-field">
        <span className="rf-label">Décision</span>
        <div className="segment" role="group" aria-label="Décision">
          {[['ACCEPTE', 'Acceptée'], ['REFUSE', 'Refusée']].map(([code, libelle]) => (
            <button key={code} type="button" aria-pressed={form.decision === code} disabled={envoi.running}
              onClick={() => setForm((current) => ({ ...current, decision: code }))}>{libelle}</button>
          ))}
        </div>
      </div>
      <div className="reponse-demande-dates">
        <label className="rf-field">
          <span className="rf-label">Date de la réponse <b>*</b></span>
          <input type="date" name="dateDecision" value={form.dateDecision}
            min={document.dateDocument ? String(document.dateDocument).slice(0, 10) : undefined}
            max={today} onChange={changer} required />
        </label>
        {dateAccordee && (
          <label className="rf-field">
            <span className="rf-label">Date d’effet accordée</span>
            <input type="date" name="dateEffet" value={form.dateEffet} min={today} onChange={changer} />
          </label>
        )}
      </div>
      <SignataireChamp
        value={form.signataire}
        onChange={(signataire) => setForm((current) => ({ ...current, signataire }))}
      />
      {!acceptee && (
        <label className="rf-field">
          <span className="rf-label">Motif du refus</span>
          <textarea name="motif" value={form.motif} onChange={changer} rows={2} maxLength={2000} />
        </label>
      )}
      {acceptee && (
        <PiecesOperation
          pieces={pieces.pieces}
          choix={pieces.choix}
          onChange={pieces.setChoix}
          manquantes={pieces.manquantes}
          disabled={envoi.running}
        />
      )}
      {envoi.error && <p className="rf-error" role="alert">{envoi.error}</p>}
    </Fenetre>
  );
}
