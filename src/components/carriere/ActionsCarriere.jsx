import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  BriefcaseBusiness,
  CalendarClock,
  CalendarDays,
  FileCheck2,
  FilePlus2,
  GraduationCap,
  Hourglass,
  Palmtree,
  TrendingUp,
} from 'lucide-react';
import {
  annulerDecisionProgrammee,
  getConges,
  getDecisionsProgrammees,
  getRetraiteAnalyse,
  getTitularisation,
  prendreRetraite,
} from '../../api/carrieres';
import { appliquerDocument, getDemandesAgent } from '../../api/documents';
import { formatJour, formatJours, isoToday, joursJusqua } from '../../utils/documentCycle';
import AnnulerDemande from '../documents/AnnulerDemande';
import ReponseDemande from '../documents/ReponseDemande';
import SignataireChamp from '../documents/SignataireChamp';
import CongesResume from './CongesResume';
import { useToast } from '../ui/toastContext';
import { useMessageAgent } from '../messages/messageAgentContext';
import TitularisationConfirmation from './TitularisationConfirmation';

/** Le jour où la durée minimale dans l'échelon actuel est atteinte, s'il est connu. */
function dateAvancementPossible(analysis) {
  const debut = analysis?.situationActuelle?.dateDebut;
  const annees = analysis?.dureeMin;
  if (!debut || annees == null) return null;
  const [a, m, j] = String(debut).slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(a + Number(annees), m - 1, j)).toISOString().slice(0, 10);
}

/** Libellé d'une opération programmée. */
const OPERATIONS = {
  AVANCEMENT: 'Avancement d’échelon',
  TITULARISATION: 'Titularisation',
  RECLASSEMENT: 'Reclassement',
  MUTATION: 'Mutation',
  RETRAITE: 'Départ à la retraite',
  DEPART: 'Départ',
};

/** La date d'effet par défaut : aujourd'hui, ou le premier jour possible s'il est plus tard. */
function premierJour(possible, today) {
  return possible && String(possible).slice(0, 10) > today ? String(possible).slice(0, 10) : today;
}

function quand(date, today) {
  if (!date) return null;
  return joursJusqua(date, today) <= 0 ? 'dès aujourd’hui' : `le ${formatJour(date)}`;
}

/**
 * Tout ce qu'on peut faire pour cet agent, au même endroit :
 * - les demandes en cours : saisir leur réponse signée, appliquer celles qui
 *   sont acceptées à leur date d'effet, annuler celles qu'on abandonne ou que
 *   l'API déclare impossibles (la raison est affichée) ;
 * - les décisions déjà signées sans demande : une action directe, avec la
 *   décision signée : on indique qui l'a signée (réservées au Service du Personnel).
 *   Une opération qui a déjà une demande en cours passe par cette demande :
 *   son bouton ouvre la demande, jamais une décision en double ;
 * - les demandes à préparer : la lettre à faire signer.
 * Chaque bouton dit où en est l'agent.
 */
export default function ActionsCarriere({
  employeId, analysis, canManageHr, onChanged, onAvancement, onMutation, onReclassement, dateDepartAgent,
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const { proposerApres } = useMessageAgent();
  const today = isoToday();
  const [retraite, setRetraite] = useState(null);
  const [conges, setConges] = useState(null);
  const [titularisation, setTitularisation] = useState(null);
  const [version, setVersion] = useState(0);
  const [ouvert, setOuvert] = useState('');
  const [dateDepart, setDateDepart] = useState(today);
  const [acte, setActe] = useState({ signataire: '' });
  const [ouvertes, setOuvertes] = useState([]);
  const [programmees, setProgrammees] = useState([]);
  const [envoi, setEnvoi] = useState({ running: false, error: '', message: '' });

  useEffect(() => {
    let cancelled = false;
    const garder = (setter) => (result) => { if (!cancelled) setter(result); };
    const vider = (setter) => () => { if (!cancelled) setter(null); };
    getRetraiteAnalyse(employeId).then(garder(setRetraite)).catch(vider(setRetraite));
    getConges(employeId).then(garder(setConges)).catch(vider(setConges));
    getTitularisation(employeId).then(garder(setTitularisation)).catch(vider(setTitularisation));
    getDemandesAgent(employeId)
      .then((lignes) => {
        if (!cancelled) setOuvertes(lignes.filter((ligne) => ['CREE', 'ACCEPTE'].includes(ligne.statut)));
      })
      .catch(() => { if (!cancelled) setOuvertes([]); });
    getDecisionsProgrammees(employeId)
      .then((lignes) => {
        if (!cancelled) setProgrammees(lignes.filter((ligne) => ligne.statut === 'PROGRAMMEE'));
      })
      .catch(() => { if (!cancelled) setProgrammees([]); });
    return () => { cancelled = true; };
  }, [employeId, version]);

  function preparer(typeCode) {
    navigate('/documents/nouveau', { state: { demandeCarriere: { typeCode, employeId } } });
  }

  function ouvrir(nom) {
    setOuvert((actuel) => (actuel === nom ? '' : nom));
    if (nom === 'retraite') setDateDepart(premierJour(retraite?.datePossible, today));
    setActe({ signataire: '' });
    setEnvoi({ running: false, error: '', message: '' });
  }

  async function appliquer(demande) {
    setEnvoi({ running: true, error: '', message: '' });
    try {
      await appliquerDocument(demande.id);
      termine(`Demande ${demande.reference_document} appliquée : son effet est produit.`);
    } catch (err) {
      setEnvoi({ running: false, error: '', message: '' });
      toast.erreur(err?.message || 'La demande n’a pas pu être appliquée.');
    }
  }

  /** La réponse vient d'être saisie : une demande acceptée dont la date est atteinte s'applique aussitôt. */
  async function reponseSaisie(demande, decision, dateEffet) {
    if (decision !== 'ACCEPTE') {
      termine(`Refus enregistré : la demande ${demande.reference_document} ne prendra pas effet.`);
      return;
    }
    if (dateEffet && joursJusqua(dateEffet, today) > 0) {
      termine(`Accord enregistré : la demande ${demande.reference_document} s’appliquera le ${formatJour(dateEffet)}.`);
      return;
    }
    await appliquer(demande);
  }

  function termine(message) {
    setOuvert('');
    setEnvoi({ running: false, error: '', message: '' });
    void proposerApres(employeId, message);
    setVersion((v) => v + 1);
    onChanged?.();
  }

  async function annulerProgrammee(decision) {
    setEnvoi({ running: true, error: '', message: '' });
    try {
      await annulerDecisionProgrammee(decision.id);
      termine(`Décision programmée annulée : ${(OPERATIONS[decision.type_code] || 'l’opération').toLowerCase()}`
        + ` du ${formatJour(decision.date_effet)} ne s’appliquera pas.`);
    } catch (err) {
      setEnvoi({ running: false, error: err?.message || 'La décision n’a pas pu être annulée.', message: '' });
    }
  }

  async function confirmerRetraite() {
    setEnvoi({ running: true, error: '', message: '' });
    try {
      const resultat = await prendreRetraite(employeId, dateDepart, acte);
      termine(resultat?.message || 'Départ à la retraite enregistré.');
    } catch (err) {
      setEnvoi({ running: false, error: err?.message || 'Le départ n’a pas pu être enregistré.', message: '' });
    }
  }

  // Un grade sans échelon ni classe suivants (stage, dernier grade) n'a pas d'avancement.
  const sansSuite = analysis?.evolution?.type === 'AUCUNE';
  const avancement = dateAvancementPossible(analysis);
  const avancementPret = !sansSuite
    && (analysis?.eligible === true || Boolean(avancement && joursJusqua(avancement, today) <= 0));
  const avancementDetail = sansSuite
    ? 'Pas d’échelon suivant dans ce parcours'
    : avancementPret
      ? 'Ancienneté atteinte'
      : avancement ? `Programmable, ancienneté atteinte le ${formatJour(avancement)}` : 'Durée minimale non renseignée';
  // Un agent parti (retraite, démission, décès…) n'a plus d'opération de carrière.
  const dejaRetraite = Boolean(retraite?.dateRetraite || dateDepartAgent);
  const retraiteDetail = retraite?.dateRetraite
    ? `Partie le ${formatJour(retraite.dateRetraite)}`
    : dateDepartAgent ? `A quitté le service le ${formatJour(dateDepartAgent)}`
    : retraite?.datePossible
      ? `${retraite.anneesRequises} ans de service ${retraite.possible ? 'atteints' : `le ${formatJour(retraite.datePossible)}`}`
      : 'Durée de service non calculable';
  // Titularisable aujourd'hui, ou programmable pour le jour où la durée du grade actuel sera accomplie.
  const programmableDes = titularisation?.programmable?.des || null;
  const titularisable = Boolean((titularisation?.possible && titularisation?.suggestion) || programmableDes);
  const analyseTitularisation = titularisation && programmableDes && !titularisation.possible
    ? { ...titularisation, suggestion: titularisation.programmable.suggestion }
    : titularisation;
  const nonTitulaire = titularisation && titularisation.typeEmploi !== 'Fonctionnaire';
  const congeDetail = conges
    ? conges.enCongeJusquau
      ? `En congé jusqu’au ${formatJour(conges.enCongeJusquau)}`
      : `${formatJours(conges.solde)} jours disponibles`
    : 'Solde indisponible';

  // L'opération d'un bouton direct qui a déjà une demande en cours passe par elle.
  const demandeEnCours = (code) => ouvertes.find((demande) => demande.type_document_code === code);
  const viaDemande = (code, action) => {
    const demande = demandeEnCours(code);
    if (!demande) return action;
    return {
      ...action,
      detail: demande.empechement
        ? `Demande ${demande.reference_document} bloquée : à annuler`
        : `Demande ${demande.reference_document} ${demande.statut === 'ACCEPTE' ? 'acceptée' : 'sans réponse'}`,
      pret: demande.statut === 'ACCEPTE' && !demande.empechement,
      desactive: false,
      onClick: () => ouvrir(`demande-${demande.id}`),
      actif: ouvert === `demande-${demande.id}`,
    };
  };

  // Une opération déjà programmée attend son jour : son bouton le dit, sans décision en double.
  const decisionProgrammee = (code) => programmees.find((decision) => decision.type_code === code
    || (code === 'RETRAITE' && decision.type_code === 'DEPART'));
  const viaDecision = (code, action) => {
    const decision = decisionProgrammee(code);
    if (!decision) return action;
    return {
      ...action,
      detail: `Décision programmée au ${formatJour(decision.date_effet)}`,
      pret: false,
      desactive: true,
      aide: 'Une décision programmée attend sa date d’effet : annulez-la pour en enregistrer une autre.',
    };
  };

  const actions = [
    viaDemande('AVANCEMENT', {
      nom: 'avancement', titre: 'Avancement d’échelon', icone: TrendingUp, detail: avancementDetail,
      pret: avancementPret, desactive: sansSuite, onClick: onAvancement, visible: !dejaRetraite,
    }),
    viaDemande('MUTATION', {
      nom: 'mutation', titre: 'Mutation', icone: BriefcaseBusiness, detail: 'Service, poste ou lieu',
      onClick: onMutation, visible: !dejaRetraite,
    }),
    {
      nom: 'reclassement', titre: 'Reclassement', icone: GraduationCap, detail: 'Selon le diplôme le plus élevé',
      onClick: onReclassement, visible: !dejaRetraite,
    },
    viaDemande('TITULARISATION', {
      nom: 'titularisation', titre: 'Titulariser', icone: BadgeCheck,
      detail: titularisable && programmableDes && !titularisation.possible
        ? `Programmable, effet à partir du ${formatJour(programmableDes)}`
        : titularisable
        ? `Vers ${titularisation.suggestion.code}, indice ${titularisation.suggestion.indice}`
        : titularisation?.possibleLe
          ? `Possible ${quand(titularisation.possibleLe, today)}`
          : titularisation?.raison || 'Non disponible',
      aide: titularisable ? undefined : titularisation?.raison,
      pret: Boolean(titularisation?.possible), desactive: !titularisable, onClick: () => ouvrir('titularisation'),
      visible: nonTitulaire && !dejaRetraite, actif: ouvert === 'titularisation',
    }),
    viaDemande('RETRAITE', {
      nom: 'retraite', titre: 'Prendre sa retraite', icone: Hourglass, detail: retraiteDetail,
      pret: retraite?.possible && !dejaRetraite, desactive: !retraite?.datePossible || dejaRetraite,
      onClick: () => ouvrir('retraite'), visible: true, actif: ouvert === 'retraite',
    }),
  ].filter((action) => action.visible).map((action) => viaDecision(action.nom.toUpperCase(), action));

  const demandes = [
    { code: 'AVANCEMENT', titre: 'Demander un avancement', icone: TrendingUp, detail: 'Au grade suivant', visible: !dejaRetraite },
    { code: 'MUTATION', titre: 'Demander une mutation', icone: BriefcaseBusiness, detail: 'À la date d’effet choisie', visible: !dejaRetraite },
    { code: 'CONGE', titre: 'Demander un congé', icone: Palmtree, detail: congeDetail, visible: !dejaRetraite },
    { code: 'TITULARISATION', titre: 'Demander la titularisation', icone: BadgeCheck, detail: 'Vers fonctionnaire', visible: titularisable },
    { code: 'RETRAITE', titre: 'Demander le départ à la retraite', icone: Hourglass, detail: 'À la date choisie', visible: !dejaRetraite },
  ].filter((demande) => demande.visible).map((demande) => {
    const enCours = demandeEnCours(demande.code);
    return enCours ? { ...demande, detail: `Déjà en cours : ${enCours.reference_document}`, desactive: true } : demande;
  });

  // Un agent parti (retraite comprise) n'a plus d'opération ni de demande de carrière.
  if (dateDepartAgent) return null;

  return (
    <section className="career-section actions-carriere" aria-labelledby="actions-carriere-titre">
      <h2 id="actions-carriere-titre" className="ui-visually-hidden">Actions sur la carrière</h2>

      <CongesResume conges={conges} />

      {canManageHr && ouvertes.length > 0 && (
        <div className="actions-carriere-groupe">
          <p className="actions-carriere-libelle">
            <FileCheck2 size={15} />Demandes en cours <span>· une opération en cours se traite par sa demande</span>
          </p>
          <ul className="actions-carriere-acceptees">
            {ouvertes.map((demande) => {
              const acceptee = demande.statut === 'ACCEPTE';
              const bloquee = Boolean(demande.empechement);
              const jours = joursJusqua(demande.date_effet, today);
              const prete = jours == null || jours <= 0;
              const deplie = ouvert === `demande-${demande.id}`;
              const annulation = ouvert === `annuler-${demande.id}`;
              const etat = bloquee ? 'is-bloquee' : acceptee ? 'is-acceptee' : 'is-sans-reponse';
              return (
                <li key={demande.id} className={`${etat}${deplie || annulation ? ' is-ouverte' : ''}`}>
                  <span>
                    <strong>{demande.type_document || demande.objet}</strong>
                    <small>
                      {demande.reference_document}
                      {acceptee
                        ? ` · acceptée${demande.decision_signataire ? `, signée par ${demande.decision_signataire}` : ''}`
                        : ' · sans réponse : la lettre attend sa signature'}
                    </small>
                  </span>
                  <button
                    type="button"
                    className={`rf-btn${bloquee ? ' rf-btn-primary' : ' rf-btn-ghost'}`}
                    aria-expanded={annulation}
                    disabled={envoi.running}
                    onClick={() => ouvrir(`annuler-${demande.id}`)}
                  >
                    Annuler
                  </button>
                  {bloquee ? null : acceptee ? (
                    <button
                      type="button"
                      className="rf-btn rf-btn-primary"
                      disabled={!prete || envoi.running}
                      onClick={() => appliquer(demande)}
                    >
                      {prete ? 'Appliquer' : `S’appliquera le ${formatJour(demande.date_effet)}`}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="rf-btn rf-btn-primary"
                      aria-expanded={deplie}
                      disabled={envoi.running}
                      onClick={() => ouvrir(`demande-${demande.id}`)}
                    >
                      Saisir la réponse signée
                    </button>
                  )}
                  {deplie && !acceptee && (
                    <ReponseDemande
                      document={{ id: demande.id, dateEffet: demande.date_effet, dateDocument: demande.date_document }}
                      typeCode={demande.type_document_code}
                      onDone={(decision, dateEffet) => reponseSaisie(demande, decision, dateEffet)}
                      onCancel={() => setOuvert('')}
                    />
                  )}
                  {bloquee && (
                    <p className="demande-empechement" role="alert">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <span>
                        <strong>Cette demande ne peut plus produire son effet.</strong>
                        {demande.empechement}
                      </span>
                    </p>
                  )}
                  {annulation && (
                    <AnnulerDemande
                      id={demande.id}
                      reference={demande.reference_document}
                      acceptee={acceptee}
                      empechement={demande.empechement}
                      onDone={() => termine(`Demande ${demande.reference_document} annulée : elle ne prendra pas effet.`)}
                      onCancel={() => setOuvert('')}
                    />
                  )}
                  {deplie && acceptee && !prete && (
                    <p className="actions-carriere-note">
                      L’accord fixe la date d’effet au {formatJour(demande.date_effet)} : la demande s’appliquera ce jour-là.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {canManageHr && programmees.length > 0 && (
        <div className="actions-carriere-groupe">
          <p className="actions-carriere-libelle">
            <CalendarClock size={15} />Décisions programmées <span>· appliquées automatiquement à leur date d’effet</span>
          </p>
          <ul className="actions-carriere-acceptees">
            {programmees.map((decision) => (
              <li key={decision.id} className="is-acceptee">
                <span>
                  <strong>{OPERATIONS[decision.type_code] || decision.type_code} · effet le {formatJour(decision.date_effet)}</strong>
                  <small>{decision.reference_acte} · rappels un mois puis une semaine avant</small>
                </span>
                <button
                  type="button"
                  className="rf-btn rf-btn-ghost"
                  aria-expanded={ouvert === `annuler-decision-${decision.id}`}
                  disabled={envoi.running}
                  onClick={() => ouvrir(`annuler-decision-${decision.id}`)}
                >
                  Annuler
                </button>
                {ouvert === `annuler-decision-${decision.id}` && (
                  <div className="demande-confirmation">
                    <p>
                      <strong>Annuler cette décision programmée ?</strong>
                      Elle ne s’appliquera pas le {formatJour(decision.date_effet)}.
                    </p>
                    <div className="documents-aside-actions">
                      <button type="button" className="rf-btn rf-btn-primary" disabled={envoi.running}
                        onClick={() => annulerProgrammee(decision)}>
                        {envoi.running ? 'Annulation…' : 'Annuler la décision'}
                      </button>
                      <button type="button" className="rf-btn" disabled={envoi.running} onClick={() => setOuvert('')}>
                        Revenir
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {canManageHr && (
        <div className="actions-carriere-groupe">
          <p className="actions-carriere-libelle">
            Décision déjà signée <span>· sans demande : indiquez qui l’a signée ; effet aujourd’hui ou à venir</span>
          </p>
          <div className="actions-carriere-directes">
            {actions.map((action) => {
              const Icone = action.icone;
              return (
                <button
                  key={action.nom}
                  type="button"
                  className={`action-directe${action.pret ? ' is-pret' : ''}${action.actif ? ' is-actif' : ''}`}
                  onClick={action.onClick}
                  disabled={action.desactive}
                  title={action.aide}
                  aria-expanded={action.actif === undefined ? undefined : action.actif}
                >
                  <span className="action-directe-icone"><Icone size={20} /></span>
                  <span className="action-directe-texte">
                    <strong>{action.titre}</strong>
                    <small>{action.detail}</small>
                  </span>
                  {action.pret && <span className="action-directe-pastille" aria-label="Possible maintenant" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {ouvert === 'titularisation' && titularisable && (
        <TitularisationConfirmation
          employeId={employeId}
          analyse={analyseTitularisation}
          premierJour={premierJour(programmableDes, today)}
          onDone={(message) => termine(message || 'Titularisation enregistrée : l’agent est fonctionnaire.')}
          onCancel={() => setOuvert('')}
        />
      )}

      {ouvert === 'retraite' && (
        <div className="demande-confirmation actions-carriere-confirmation">
          <p>
            <strong>Départ à la retraite</strong>
            Date d’effet aujourd’hui ou à venir : l’affectation et la période de carrière en cours se ferment
            à cette date, automatiquement si elle est à venir.
          </p>
          <label className="demande-carte-date">
            <CalendarDays size={16} />
            <input
              type="date"
              value={dateDepart}
              min={premierJour(retraite?.datePossible, today)}
              onChange={(event) => setDateDepart(event.target.value)}
            />
          </label>
          <SignataireChamp value={acte.signataire} onChange={(signataire) => setActe({ signataire })} disabled={envoi.running} />
          <div className="documents-aside-actions">
            <button
              type="button"
              className="rf-btn rf-btn-primary"
              disabled={envoi.running || !dateDepart || !acte.signataire.trim()}
              onClick={confirmerRetraite}
            >
              {envoi.running ? 'Enregistrement…' : 'Confirmer le départ'}
            </button>
            <button type="button" className="rf-btn" disabled={envoi.running} onClick={() => setOuvert('')}>
              Revenir
            </button>
          </div>
        </div>
      )}
      {envoi.error && <p className="rf-error" role="alert">{envoi.error}</p>}

      {demandes.length > 0 && (
        <div className="actions-carriere-groupe">
          <p className="actions-carriere-libelle">
            <FilePlus2 size={15} />Préparer une demande <span>· la lettre à faire signer</span>
          </p>
          <div className="actions-carriere-demandes">
            {demandes.map((demande) => {
              const Icone = demande.icone;
              return (
                <button key={demande.code} type="button" className="action-demande" disabled={demande.desactive}
                  onClick={() => preparer(demande.code)}>
                  <Icone size={18} />
                  <span>
                    <strong>{demande.titre}</strong>
                    <small>{demande.detail}</small>
                  </span>
                  <ArrowUpRight size={16} className="action-demande-fleche" />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
