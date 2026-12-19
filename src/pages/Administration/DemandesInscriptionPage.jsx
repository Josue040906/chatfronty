import { useCallback, useEffect, useState } from 'react';
import { Check, Minus, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  listerComptesEnAttente,
  validerCompte,
} from '../../api/utilisateurs';
import { useToast } from '../../components/ui/toastContext';

function getInitials(request) {
  return [request.prenom, request.nom]
    .filter(Boolean)
    .map((part) => part.trim().charAt(0).toUpperCase())
    .join('') || '?';
}

function getRequestId(request) {
  return request.user_id ?? request.userId;
}

const EN_LETTRES = { 2: 'Deux', 3: 'Trois', 4: 'Quatre', 5: 'Cinq', 6: 'Six', 7: 'Sept', 8: 'Huit', 9: 'Neuf' };

export default function DemandesInscriptionPage() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const toast = useToast();
  const [selected, setSelected] = useState([]);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const result = await listerComptesEnAttente();
      setRequests(Array.isArray(result) ? result : []);
    } catch (loadError) {
      setError(loadError.message || 'Impossible de charger les demandes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    listerComptesEnAttente()
      .then((result) => {
        if (!cancelled) {
          setRequests(Array.isArray(result) ? result : []);
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(loadError.message || 'Impossible de charger les demandes.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const handleDecision = async (request, decision) => {
    const userId = request.user_id ?? request.userId;
    if (!userId) return;

    setBusyId(userId);
    setError('');

    try {
      await validerCompte(userId, decision);
      setRequests((current) => current.filter(
        (item) => (item.user_id ?? item.userId) !== userId
      ));
      toast.succes(
        decision === 'approuver'
          ? 'Le compte a été accepté.'
          : 'La demande a été refusée.'
      );
    } catch (actionError) {
      setError(actionError.message || 'La décision n’a pas pu être enregistrée.');
    } finally {
      setBusyId(null);
    }
  };

  const toggleSelected = (id) => {
    setSelected((current) => (
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    ));
  };

  const allSelected = requests.length > 0 && selected.length === requests.length;

  const toggleAll = () => {
    setSelected(allSelected ? [] : requests.map(getRequestId).filter(Boolean));
  };

  const handleBulkDecision = async (decision) => {
    const targets = requests.filter((item) => selected.includes(getRequestId(item)));
    if (targets.length === 0) return;

    setBusyId('bulk');
    setError('');

    const done = [];
    try {
      for (const target of targets) {
        await validerCompte(getRequestId(target), decision);
        done.push(getRequestId(target));
      }
      toast.succes(
        decision === 'approuver'
          ? `${done.length} compte${done.length > 1 ? 's acceptés' : ' accepté'}.`
          : `${done.length} demande${done.length > 1 ? 's refusées' : ' refusée'}.`
      );
    } catch (actionError) {
      setError(actionError.message || 'La décision n’a pas pu être enregistrée.');
    } finally {
      setRequests((current) => current.filter((item) => !done.includes(getRequestId(item))));
      setSelected((current) => current.filter((item) => !done.includes(item)));
      setBusyId(null);
    }
  };

  return (
    <section className="registration-requests-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Administration · accès</p>
          <h1 className="rf-title">Demandes d’inscription</h1>
          <p className="rf-lead">
            {requests.length === 0
              ? (loading ? 'Chargement des demandes…' : 'Aucune demande en attente.')
              : `${requests.length === 1 ? 'Une personne demande' : `${EN_LETTRES[requests.length] || requests.length} personnes demandent`} un compte. Validez celles qui correspondent à un agent du ministère.`}
          </p>
        </div>
        <button
          type="button"
          className="rf-btn"
          onClick={loadRequests}
          disabled={loading}
          aria-label="Actualiser les demandes"
        >
          <RefreshCw size={16} className={loading ? 'is-spinning' : ''} />
          Actualiser
        </button>
      </header>

      {error && <div className="registration-message is-error" role="alert">{error}</div>}

      {loading ? (
        <div className="registration-empty-state" role="status">
          <RefreshCw size={20} className="is-spinning" />
          <span>Chargement des demandes…</span>
        </div>
      ) : requests.length === 0 ? (
        <div className="registration-empty-state">
          <span className="registration-empty-icon"><ShieldCheck size={24} /></span>
          <strong>Aucune demande en attente</strong>
          <span>Les nouvelles inscriptions apparaîtront ici.</span>
        </div>
      ) : (
        <div className="rf-card inscriptions">
          <div className="inscriptions-barre" aria-live="polite">
            <button
              type="button"
              className={`registration-check ${allSelected ? 'is-checked' : ''}${selected.length > 0 && !allSelected ? ' is-partielle' : ''}`}
              onClick={toggleAll}
              aria-pressed={allSelected}
              aria-label="Tout sélectionner"
            >
              {allSelected ? <Check size={14} /> : selected.length > 0 && <Minus size={14} />}
            </button>
            <strong>
              {selected.length > 0
                ? `${selected.length} ${selected.length === 1 ? 'demande sélectionnée' : 'demandes sélectionnées'}`
                : `${requests.length} ${requests.length === 1 ? 'demande en attente' : 'demandes en attente'}`}
            </strong>
            <button type="button" className="inscriptions-refuser" onClick={() => handleBulkDecision('refuser')}
              disabled={selected.length === 0 || busyId !== null}>
              Refuser la sélection
            </button>
            <button type="button" className="inscriptions-valider" onClick={() => handleBulkDecision('approuver')}
              disabled={selected.length === 0 || busyId !== null}>
              <Check size={15} aria-hidden="true" />
              Valider la sélection
            </button>
          </div>
          {requests.map((request) => {
            const id = getRequestId(request);
            const fullName = [request.prenom, request.nom]
              .filter(Boolean)
              .join(' ') || 'Identité non renseignée';
            const isBusy = busyId === id;
            const isChecked = selected.includes(id);

            return (
              <article className={`inscriptions-ligne${isChecked ? ' is-selected' : ''}`} key={id}>
                <button
                  type="button"
                  className={`registration-check ${isChecked ? 'is-checked' : ''}`}
                  onClick={() => toggleSelected(id)}
                  aria-pressed={isChecked}
                  aria-label={`Sélectionner ${fullName}`}
                >
                  {isChecked && <Check size={14} />}
                </button>
                <span className="rf-avatar avatar-type type-fonctionnaire" aria-hidden="true">{getInitials(request)}</span>
                <div className="tableau-textes">
                  <strong>{fullName}</strong>
                  <small>{request.email || 'E-mail non renseigné'}</small>
                </div>
                <div className="tableau-textes inscriptions-matricule">
                  <small>Matricule</small>
                  <strong className="rf-mono">{request.matricule || 'Non renseigné'}</strong>
                </div>
                <span className="inscriptions-affectation">
                  {[request.poste, request.service].filter(Boolean).join(' · ') || 'Affectation non renseignée'}
                </span>
                <button type="button" className="inscriptions-refus" onClick={() => handleDecision(request, 'refuser')}
                  disabled={isBusy || busyId !== null}>
                  Refuser
                </button>
                <button type="button" className="rf-btn rf-btn-sm" onClick={() => handleDecision(request, 'approuver')}
                  disabled={isBusy || busyId !== null}>
                  <Check size={15} aria-hidden="true" />
                  Valider
                </button>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
