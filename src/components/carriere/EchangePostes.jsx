import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import Fenetre from '../ui/Fenetre';
import SelecteurAgent from '../organisation/SelecteurAgent';
import { creerEchangePostes, getDocumentTypes } from '../../api/documents';
import { isoToday } from '../../utils/documentCycle';

/**
 * L'échange de postes entre l'agent et un autre agent : deux demandes de mutation
 * croisées, à la même date, créées ensemble (chacune compte le départ de l'autre).
 * Acceptées, elles s'appliquent ensemble à leur date.
 */
export default function EchangePostes({ employeId, agentNom, agent, onDone, onCancel }) {
  // Les deux mutations s'appliquent ensemble à une date à venir.
  const [demain] = useState(() => isoToday(new Date(Date.now() + 86400000)));
  const [autre, setAutre] = useState(null);
  const [form, setForm] = useState({ dateEffet: '', motif: 'Échange de postes', destinataire: '' });
  const [envoi, setEnvoi] = useState({ running: false, error: '' });
  const exclus = useMemo(() => new Set([Number(employeId)]), [employeId]);
  // Le classement des agents part du poste actuel de l'agent : même division d'abord.
  const contexte = useMemo(() => ({
    division: agent?.division, service_id: agent?.service_id, service: agent?.service,
    direction_id: agent?.direction_id, direction: agent?.direction, responsable: false,
  }), [agent]);

  useEffect(() => {
    let annule = false;
    getDocumentTypes()
      .then((types) => {
        const mutation = types.find((type) => type.code === 'MUTATION');
        if (!annule && mutation?.destinataireFonction) {
          setForm((actuel) => ({ ...actuel, destinataire: actuel.destinataire || mutation.destinataireFonction }));
        }
      })
      .catch(() => {});
    return () => {
      annule = true;
    };
  }, []);

  function changer(event) {
    const { name, value } = event.target;
    setForm((actuel) => ({ ...actuel, [name]: value }));
  }

  async function enregistrer(event) {
    event.preventDefault();
    if (!autre) {
      setEnvoi({ running: false, error: 'Choisissez l’agent avec qui échanger.' });
      return;
    }
    setEnvoi({ running: true, error: '' });
    try {
      const resultat = await creerEchangePostes({
        employeId: Number(employeId), autreEmployeId: autre.id, ...form,
      });
      onDone?.(resultat?.demandes || [], autre);
    } catch (erreur) {
      setEnvoi({ running: false, error: erreur?.message || 'L’échange n’a pas pu être préparé.' });
    }
  }

  const nomAutre = autre ? [autre.prenom, autre.nom].filter(Boolean).join(' ') : '';

  return (
    <Fenetre
      titre="Échange de postes"
      detail={agentNom}
      taille="moyenne"
      className="echange-postes"
      occupee={envoi.running}
      onClose={onCancel}
      onSubmit={enregistrer}
      pied={(
        <>
          <button type="button" className="rf-btn rf-btn-ghost" disabled={envoi.running} onClick={onCancel}>Revenir</button>
          <button type="submit" className="rf-btn rf-btn-primary" disabled={envoi.running || !autre}>
            <ArrowLeftRight size={16} aria-hidden="true" />
            {envoi.running ? 'Enregistrement…' : 'Préparer les deux demandes'}
          </button>
        </>
      )}
    >
      <p className="fenetre-note">
        <ArrowLeftRight size={16} aria-hidden="true" />
        Chacun demande le poste de l’autre, à la même date. Les deux lettres suivent le circuit
        habituel ; acceptées, les deux mutations s’appliquent ensemble.
      </p>

      <div className="rf-field">
        <span className="rf-label">Échanger avec <b>*</b></span>
        {autre ? (
          <div className="echange-postes-choix">
            <span>
              <strong>{nomAutre}</strong>
              <small>{[autre.poste, autre.division || autre.service].filter(Boolean).join(' · ')}</small>
            </span>
            <button type="button" className="rf-icon-btn" aria-label="Choisir un autre agent"
              disabled={envoi.running} onClick={() => setAutre(null)}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <SelecteurAgent poste={contexte} exclus={exclus} onChoisir={(id, choisi) => setAutre(choisi)} disabled={envoi.running} />
        )}
      </div>

      {autre && (
        <p className="echange-postes-resume">
          {agentNom} prendra le poste « {autre.poste || 'poste non renseigné'} » ; {nomAutre} prendra
          celui de {agentNom}{agent?.poste ? ` (« ${agent.poste} »)` : ''}.
        </p>
      )}

      <label className="rf-field">
        <span className="rf-label">Date d’effet <b>*</b></span>
        <input type="date" name="dateEffet" value={form.dateEffet} min={demain} onChange={changer} required />
      </label>
      <label className="rf-field">
        <span className="rf-label">Motif <b>*</b></span>
        <textarea name="motif" value={form.motif} onChange={changer} rows={2} maxLength={2000} required />
      </label>
      <label className="rf-field">
        <span className="rf-label">Destinataire des lettres <b>*</b></span>
        <input type="text" name="destinataire" value={form.destinataire} onChange={changer} required />
      </label>
      {envoi.error && <p className="rf-error" role="alert">{envoi.error}</p>}
    </Fenetre>
  );
}
