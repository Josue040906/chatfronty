import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Crown, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getStructure } from '../../api/organisation';
import { getEtatPostes } from '../../api/postes';
import { createDivision, deleteDivision, designerResponsable, updateDivision } from '../../api/divisions';
import { useToast } from '../../components/ui/toastContext';
import { canManageReferentiels } from '../../utils/roles';

const FORMULAIRE_VIDE = { code: '', nom: '', description: '' };

/** « Chef de division — Mirana RAHARISON », ou « … — libre ». */
function libellePoste(poste) {
  const titulaire = poste.occupants?.[0];
  return `${poste.intitule} — ${titulaire ? `${titulaire.prenom || ''} ${titulaire.nom || ''}`.trim() : 'libre'}`;
}

/** Le choix du poste du chef d'une structure, parmi les postes qui peuvent l'être. */
function ChoixChef({ label, structure, postes, desactive, onChoisir }) {
  const actuel = structure.chef?.poste_id ?? '';
  return (
    <div className="org-admin-chef">
      <span><Crown size={13} aria-hidden="true" /> {label}</span>
      <label className="rf-select">
        <span className="ui-visually-hidden">{label} de {structure.nom}</span>
        <select value={actuel} disabled={desactive} onChange={(event) => onChoisir(event.target.value)}>
          <option value="">Non désigné</option>
          {postes.map((poste) => (
            <option key={poste.id} value={poste.id}>{libellePoste(poste)}</option>
          ))}
        </select>
      </label>
    </div>
  );
}

/**
 * Divisions et chefs : les divisions de chaque service (créer, renommer,
 * supprimer) et le poste du chef de chaque direction, service et division.
 * Le chef est l'agent qui occupe ce poste : la désignation reste juste quand
 * le titulaire change.
 */
export default function DivisionsChefsPage({ user }) {
  const navigate = useNavigate();
  const toast = useToast();
  const peutModifier = canManageReferentiels(user);
  const [structure, setStructure] = useState([]);
  const [postes, setPostes] = useState([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  // { serviceId, division? } : le formulaire ouvert sous un service.
  const [edition, setEdition] = useState(null);
  const [formulaire, setFormulaire] = useState(FORMULAIRE_VIDE);

  const charger = useCallback(() => Promise.all([getStructure(), getEtatPostes({})])
    .then(([arbre, etat]) => {
      setStructure(arbre);
      setPostes(etat);
    }), []);

  useEffect(() => {
    charger()
      .catch((err) => setErreur(err?.message || 'Impossible de charger l’organisation.'))
      .finally(() => setChargement(false));
  }, [charger]);

  // Les postes qui peuvent diriger chaque structure (l'API vérifie la même règle).
  const eligibles = useMemo(() => ({
    direction: (direction) => postes.filter((poste) => String(poste.direction_id) === String(direction.id)
      && poste.division_id == null && (poste.dirige_niveau == null || poste.dirige_niveau === 'DIRECTION')),
    service: (service) => postes.filter((poste) => String(poste.service_id) === String(service.id)
      && poste.division_id == null && (poste.dirige_niveau == null || poste.dirige_niveau === 'SERVICE')),
    division: (division) => postes.filter((poste) => String(poste.division_id) === String(division.id)),
  }), [postes]);

  async function executer(action, messageSucces) {
    setEnCours(true);
    try {
      await action();
      await charger();
      toast.succes(messageSucces);
      return true;
    } catch (err) {
      toast.erreur(err?.message || 'L’enregistrement n’a pas abouti.');
      return false;
    } finally {
      setEnCours(false);
    }
  }

  function designer(niveau, noeud, posteId) {
    const poste = postes.find((item) => String(item.id) === String(posteId));
    executer(
      () => designerResponsable(niveau, noeud.id, posteId || null),
      poste ? `${noeud.nom} : chef désigné (${libellePoste(poste)}).` : `${noeud.nom} : plus de chef désigné.`,
    );
  }

  function ouvrir(serviceId, division) {
    setEdition({ serviceId, division });
    setFormulaire(division
      ? { code: division.code || '', nom: division.nom || '', description: division.description || '' }
      : FORMULAIRE_VIDE);
  }

  async function enregistrer(event) {
    event.preventDefault();
    const donnees = { ...formulaire, serviceId: edition.serviceId };
    const ok = await executer(
      () => (edition.division ? updateDivision(edition.division.id, donnees) : createDivision(donnees)),
      edition.division ? `${formulaire.nom} : modifiée.` : `${formulaire.nom} : créée.`,
    );
    if (ok) setEdition(null);
  }

  function supprimer(division) {
    if (!window.confirm(`Supprimer la ${division.nom} ? Ses postes doivent d’abord être rattachés ailleurs.`)) return;
    executer(() => deleteDivision(division.id), `${division.nom} : supprimée.`);
  }

  function formulaireDivision() {
    return (
      <form className="org-admin-form" onSubmit={enregistrer}>
        <div className="org-admin-form-champs">
          <label>
            <span>Code</span>
            <input value={formulaire.code} maxLength={20} required
              onChange={(event) => setFormulaire({ ...formulaire, code: event.target.value })} />
          </label>
          <label className="is-large">
            <span>Nom</span>
            <input value={formulaire.nom} maxLength={200} required placeholder="Division de…"
              onChange={(event) => setFormulaire({ ...formulaire, nom: event.target.value })} />
          </label>
          <label className="is-pleine">
            <span>Missions</span>
            <textarea rows={2} value={formulaire.description}
              onChange={(event) => setFormulaire({ ...formulaire, description: event.target.value })} />
          </label>
        </div>
        <div className="org-admin-form-actions">
          <button type="button" className="rf-btn rf-btn-sm" onClick={() => setEdition(null)} disabled={enCours}>
            <X size={14} /> Annuler
          </button>
          <button type="submit" className="rf-btn rf-btn-primary rf-btn-sm" disabled={enCours}>
            Enregistrer
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="rf-page org-admin">
      <button type="button" className="rf-back" onClick={() => navigate('/administration')}>
        <ArrowLeft size={18} /> Administration
      </button>
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Organisation</p>
          <h1 className="rf-title">Divisions et chefs</h1>
          <p className="rf-lead">
            Chaque service se découpe en divisions, où travaillent les agents. Le chef d’une structure est
            l’agent qui occupe le poste désigné ici.
          </p>
        </div>
      </header>

      {!peutModifier && <p className="rf-note">Seul le chef du Service du Personnel peut modifier ces réglages.</p>}
      {chargement && <p className="rf-note" role="status">Chargement…</p>}
      {erreur && <p className="rf-error" role="alert">{erreur}</p>}

      <div className="org-admin-directions">
        {structure.map((direction) => (
          <section className="rf-card org-admin-direction" key={direction.id ?? 'non-rattache'}>
            <header className="org-admin-tete">
              <div>
                <h2>{direction.nom}</h2>
                <small>{direction.services.length} services · {direction.effectif} agents</small>
              </div>
              {!direction.non_rattache && (
                <ChoixChef label="Directeur" structure={direction} postes={eligibles.direction(direction)}
                  desactive={!peutModifier || enCours} onChoisir={(posteId) => designer('directions', direction, posteId)} />
              )}
            </header>

            {direction.services.map((service) => (
              <div className="org-admin-service" key={service.id}>
                <div className="org-admin-tete is-service">
                  <div>
                    <h3>{service.nom} <code>{service.code}</code></h3>
                    <small>{service.divisions.length} divisions · {service.effectif} agents</small>
                  </div>
                  <ChoixChef label="Chef de service" structure={service} postes={eligibles.service(service)}
                    desactive={!peutModifier || enCours} onChoisir={(posteId) => designer('services', service, posteId)} />
                </div>

                <ul className="org-admin-divisions">
                  {service.divisions.map((division) => (
                    <li key={division.id} className="org-admin-division">
                      {edition?.division?.id === division.id ? formulaireDivision() : (
                        <>
                          <div className="org-admin-division-texte">
                            <strong>{division.nom} <code>{division.code}</code></strong>
                            {division.description && <small>{division.description}</small>}
                            <small>{division.effectif} agents · {division.postes} postes
                              {division.places_libres > 0 ? ` · ${division.places_libres} place(s) libre(s)` : ''}</small>
                          </div>
                          <ChoixChef label="Chef de division" structure={division} postes={eligibles.division(division)}
                            desactive={!peutModifier || enCours}
                            onChoisir={(posteId) => designer('divisions', division, posteId)} />
                          {peutModifier && (
                            <span className="org-admin-actions">
                              <button type="button" className="rf-icon-btn" title="Modifier" aria-label={`Modifier la ${division.nom}`}
                                onClick={() => ouvrir(service.id, division)} disabled={enCours}>
                                <Pencil size={15} />
                              </button>
                              <button type="button" className="rf-icon-btn" title="Supprimer" aria-label={`Supprimer la ${division.nom}`}
                                onClick={() => supprimer(division)} disabled={enCours}>
                                <Trash2 size={15} />
                              </button>
                            </span>
                          )}
                        </>
                      )}
                    </li>
                  ))}
                  {edition && !edition.division && edition.serviceId === service.id && (
                    <li className="org-admin-division">{formulaireDivision()}</li>
                  )}
                </ul>
                {peutModifier && !(edition && !edition.division && edition.serviceId === service.id) && (
                  <button type="button" className="rf-btn rf-btn-sm org-admin-ajout" onClick={() => ouvrir(service.id)}
                    disabled={enCours}>
                    <Plus size={14} /> Ajouter une division
                  </button>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
