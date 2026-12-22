import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import Fenetre from '../ui/Fenetre';
import SelecteurAgent from '../organisation/SelecteurAgent';
import { creerEchangePostes, getDocumentTypes } from '../../api/documents';
import { isoToday } from '../../utils/documentCycle';
import { avertissementCompteMutation } from '../../utils/compteAgent';

const nomDe = (agent) => [agent?.prenom, agent?.nom].filter(Boolean).join(' ');

/** Le contexte de classement du sélecteur : le poste actuel d'un agent (même division d'abord). */
const contexteDe = (agent) => ({
  division: agent?.division, service_id: agent?.service_id, service: agent?.service,
  direction_id: agent?.direction_id, direction: agent?.direction, responsable: false,
});

/** Un agent choisi, avec de quoi changer d'avis. */
function AgentChoisi({ agent, disabled, onRetirer }) {
  return (
    <div className="echange-postes-choix">
      <span>
        <strong>{nomDe(agent)}</strong>
        <small>{[agent.poste, agent.division || agent.service].filter(Boolean).join(' · ')}</small>
      </span>
      <button type="button" className="rf-icon-btn" aria-label="Choisir un autre agent"
        disabled={disabled} onClick={onRetirer}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

/**
 * L'échange de postes entre deux agents : deux demandes de mutation croisées, à la
 * même date, créées ensemble (chacune compte le départ de l'autre). Acceptées, elles
 * s'appliquent ensemble à leur date. Depuis la page carrière, le premier agent est
 * connu (employeId) ; depuis la Gestion des postes, on choisit les deux.
 */
export default function EchangePostes({ employeId, agentNom, agent, onDone, onCancel }) {
  // Les deux mutations s'appliquent ensemble à leur date : aujourd'hui ou plus tard.
  const [aujourdhui] = useState(() => isoToday());
  const [premierChoisi, setPremierChoisi] = useState(null);
  const [autre, setAutre] = useState(null);
  const [form, setForm] = useState({ dateEffet: '', motif: 'Échange de postes', destinataire: '' });
  const [envoi, setEnvoi] = useState({ running: false, error: '' });

  const premier = employeId ? { ...agent, id: Number(employeId) } : premierChoisi;
  const nomPremier = employeId ? agentNom : nomDe(premierChoisi);
  const exclusPremier = useMemo(() => new Set(autre ? [autre.id] : []), [autre]);
  const premierId = premier?.id;
  const exclusAutre = useMemo(() => new Set(premierId ? [premierId] : []), [premierId]);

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
    if (!premier?.id || !autre) {
      setEnvoi({ running: false, error: 'Choisissez les deux agents de l’échange.' });
      return;
    }
    setEnvoi({ running: true, error: '' });
    try {
      const resultat = await creerEchangePostes({ employeId: premier.id, autreEmployeId: autre.id, ...form });
      onDone?.(resultat?.demandes || [], autre, premier);
    } catch (erreur) {
      setEnvoi({ running: false, error: erreur?.message || 'L’échange n’a pas pu être préparé.' });
    }
  }

  return (
    <Fenetre
      titre="Échange de postes"
      detail={employeId ? agentNom : 'Deux agents prennent chacun le poste de l’autre'}
      taille="moyenne"
      className="echange-postes"
      occupee={envoi.running}
      onClose={onCancel}
      onSubmit={enregistrer}
      pied={(
        <>
          <button type="button" className="rf-btn rf-btn-ghost" disabled={envoi.running} onClick={onCancel}>Revenir</button>
          <button type="submit" className="rf-btn rf-btn-primary" disabled={envoi.running || !premier?.id || !autre}>
            <ArrowLeftRight size={16} aria-hidden="true" />
            {envoi.running ? 'Enregistrement…' : 'Préparer les deux demandes'}
          </button>
        </>
      )}
    >
      <p className="fenetre-note">
        <ArrowLeftRight size={16} aria-hidden="true" />
        Chacun demande le poste de l’autre, à la même date, même si les deux postes sont complets.
        Les deux lettres suivent le circuit habituel ; acceptées, les deux mutations s’appliquent
        ensemble, automatiquement, à la date d’effet.
      </p>

      {!employeId && (
        <div className="rf-field">
          <span className="rf-label">Premier agent <b>*</b></span>
          {premierChoisi ? (
            <AgentChoisi agent={premierChoisi} disabled={envoi.running} onRetirer={() => setPremierChoisi(null)} />
          ) : (
            <SelecteurAgent poste={contexteDe(autre)} exclus={exclusPremier}
              onChoisir={(id, choisi) => setPremierChoisi(choisi)} disabled={envoi.running} />
          )}
        </div>
      )}

      <div className="rf-field">
        <span className="rf-label">{employeId ? 'Échanger avec' : 'Second agent'} <b>*</b></span>
        {autre ? (
          <AgentChoisi agent={autre} disabled={envoi.running} onRetirer={() => setAutre(null)} />
        ) : (
          <SelecteurAgent poste={contexteDe(premier)} exclus={exclusAutre}
            onChoisir={(id, choisi) => setAutre(choisi)} disabled={envoi.running} />
        )}
      </div>

      {premier?.id && autre && (
        <p className="echange-postes-resume">
          {nomPremier} prendra le poste « {autre.poste || 'poste non renseigné'} » ; {nomDe(autre)} prendra
          celui de {nomPremier}{premier.poste ? ` (« ${premier.poste} »)` : ''}.
        </p>
      )}
      {premier?.id && autre && [
        avertissementCompteMutation(premier, autre.service_id),
        avertissementCompteMutation(autre, premier.service_id),
      ].filter(Boolean).map((texte) => (
        <p key={texte} className="compte-avertissement" role="alert">{texte}</p>
      ))}

      <label className="rf-field">
        <span className="rf-label">Date d’effet <b>*</b></span>
        <input type="date" name="dateEffet" value={form.dateEffet} min={aujourdhui} onChange={changer} required />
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
