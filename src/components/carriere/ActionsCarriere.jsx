import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowDown,
  ArrowUp,
  BadgeCheck,
  CalendarDays,
  ChevronRight,
  Clock3,
  GraduationCap,
  Palmtree,
  Repeat,
} from 'lucide-react';
import {
  annulerDecisionProgrammee,
  getConges,
  getPremierJourConge,
  getDecisionsProgrammees,
  getOperationsCarriere,
  getReclassementProposal,
  getRetraiteAnalyse,
  getTitularisation,
  getRetrogradation,
  prendreRetraite,
} from '../../api/carrieres';
import { appliquerDocument, getDemandesAgent } from '../../api/documents';
import { formatJour, formatJours, isoToday, joursJusqua, messageAccord } from '../../utils/documentCycle';
import AnnulerDemande from '../documents/AnnulerDemande';
import { detailGel, gelDe } from '../../utils/gelOperations';
import Fenetre from '../ui/Fenetre';
import ReponseDemande from '../documents/ReponseDemande';
import SignataireChamp from '../documents/SignataireChamp';
import { useToast } from '../ui/toastContext';
import { useMessageAgent } from '../messages/messageAgentContext';
import TitularisationConfirmation from './TitularisationConfirmation';
import RetrogradationConfirmation from './RetrogradationConfirmation';
import PiecesOperation from './PiecesOperation';
import BoutonPieces from './BoutonPieces';
import DossierPieces from './DossierPieces';
import EchangePostes from './EchangePostes';
import usePiecesOperation from '../../hooks/usePiecesOperation';
import NewDocumentPage from '../../pages/Documents/NewDocumentPage';
import { avertissementCompteDepart } from '../../utils/compteAgent';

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
  RETROGRADATION: 'Rétrogradation',
  MUTATION: 'Mutation',
  RETRAITE: 'Départ à la retraite',
  DEPART: 'Départ',
};

/** La date d'effet par défaut : aujourd'hui, ou le premier jour possible s'il est plus tard. */
function premierJour(possible, today) {
  return possible && String(possible).slice(0, 10) > today ? String(possible).slice(0, 10) : today;
}

// L'état d'une ligne, dit en clair et en couleur.
const ORDRE_ETATS = ['disponible', 'en-cours', 'bientot', 'programmee', 'a-jour', 'gelee', 'indisponible'];
function etatLigne(ligne) {
  if (ligne.gelee) return { cle: 'gelee', libelle: 'Gelée' };
  if (ligne.enCours) return { cle: 'en-cours', libelle: 'En cours' };
  if (ligne.programmee) return { cle: 'programmee', libelle: 'Programmée' };
  if (ligne.aJour) return { cle: 'a-jour', libelle: 'À jour' };
  if (ligne.desactive || ligne.indisponible) return { cle: 'indisponible', libelle: 'Indisponible' };
  return ligne.maintenant ? { cle: 'disponible', libelle: 'Disponible' } : { cle: 'bientot', libelle: 'Bientôt' };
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
  employeId, agentNom, agent, analysis, canManageHr, onChanged, onAvancement, onMutation, onReclassement, dateDepartAgent,
  actualisation = 0,
}) {
  const toast = useToast();
  const { proposerApres } = useMessageAgent();
  const today = isoToday();
  const [retraite, setRetraite] = useState(null);
  const [conges, setConges] = useState(null);
  const [premierConge, setPremierConge] = useState(null);
  const [titularisation, setTitularisation] = useState(null);
  // Les échelons plus bas où l'agent peut être rétrogradé (vide : déjà au plus bas).
  const [retrogradation, setRetrogradation] = useState(null);
  // Le reclassement proposé selon le diplôme le plus élevé : { proposition } ou { erreur }.
  const [reclassement, setReclassement] = useState(null);
  const [version, setVersion] = useState(0);
  const [ouvert, setOuvert] = useState('');
  const [dateDepart, setDateDepart] = useState(today);
  const [acte, setActe] = useState({ signataire: '' });
  const [ouvertes, setOuvertes] = useState([]);
  const [programmees, setProgrammees] = useState([]);
  // Ce que l'API dit de chaque opération : engagée, ou gelée par une autre (avec la raison).
  const [etatsOperations, setEtatsOperations] = useState([]);
  const [envoi, setEnvoi] = useState({ running: false, error: '', message: '' });
  // Les pièces de la retraite, choisies dans sa fenêtre.
  const pieces = usePiecesOperation(ouvert === 'retraite' ? 'RETRAITE' : null);
  // Les pièces d'une décision programmée, ouvertes depuis sa ligne.
  const [dossierPieces, setDossierPieces] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const garder = (setter) => (result) => { if (!cancelled) setter(result); };
    const vider = (setter) => () => { if (!cancelled) setter(null); };
    getRetraiteAnalyse(employeId).then(garder(setRetraite)).catch(vider(setRetraite));
    getConges(employeId).then((resultat) => {
      if (cancelled) return;
      setConges(resultat);
      // Sans jour disponible aujourd'hui : le premier jour où un congé redevient possible.
      if (Number(resultat?.solde) < 1) getPremierJourConge(employeId, 1).then(garder(setPremierConge)).catch(vider(setPremierConge));
    }).catch(vider(setConges));
    getTitularisation(employeId).then(garder(setTitularisation)).catch(vider(setTitularisation));
    if (canManageHr) getRetrogradation(employeId).then(garder(setRetrogradation)).catch(vider(setRetrogradation));
    getReclassementProposal(employeId)
      .then((proposition) => { if (!cancelled) setReclassement({ proposition }); })
      .catch((err) => { if (!cancelled) setReclassement({ erreur: err?.message || '' }); });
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
    getOperationsCarriere(employeId)
      .then((etats) => { if (!cancelled) setEtatsOperations(etats); })
      .catch(() => { if (!cancelled) setEtatsOperations([]); });
    return () => { cancelled = true; };
  }, [employeId, version, actualisation, canManageHr]);

  // La demande à faire signer s'écrit dans une fenêtre, sans quitter la carrière de l'agent.
  const [demandeOuverte, setDemandeOuverte] = useState('');
  const [suiteOuverte, setSuiteOuverte] = useState(null);
  // suite : la demande en cours que la nouvelle demande va suivre ({ reference, apres }), ou null.
  function preparer(typeCode, suite = null) {
    setSuiteOuverte(suite);
    setDemandeOuverte(typeCode);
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

  /**
   * La réponse vient d'être saisie. L'API applique aussitôt une demande acceptée dont
   * la date d'effet est atteinte ; sinon, elle s'appliquera seule ce jour-là.
   */
  function reponseSaisie(demande, decision, dateEffet, complement = '', resultat = null) {
    if (decision !== 'ACCEPTE') {
      termine(`Refus enregistré : la demande ${demande.reference_document} ne prendra pas effet.`);
      return;
    }
    termine(`${messageAccord(demande.reference_document, dateEffet, resultat, today)}${complement}`);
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
      const complement = await pieces.envoyer({
        employeId, dateEffet: dateDepart, origine: { decisionId: resultat?.decisionId },
      });
      termine((resultat?.message || 'Départ à la retraite enregistré.') + complement);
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
      : avancement ? `Programmable à partir du ${formatJour(avancement)}` : 'Durée minimale non renseignée';
  // Un agent parti (retraite, démission, décès…) n'a plus d'opération de carrière.
  const dejaRetraite = Boolean(retraite?.dateRetraite || dateDepartAgent);
  const retraiteDetail = retraite?.dateRetraite
    ? `Partie le ${formatJour(retraite.dateRetraite)}`
    : dateDepartAgent ? `A quitté le service le ${formatJour(dateDepartAgent)}`
    : retraite?.datePossible
      ? retraite.possible ? `${retraite.anneesRequises ?? ''} ans de service atteints`.trim() : `Programmable à partir du ${formatJour(retraite.datePossible)}`
      : 'Durée de service non calculable';
  // Titularisable aujourd'hui, ou programmable pour le jour où la durée du grade actuel sera accomplie.
  const programmableDes = titularisation?.programmable?.des || null;
  const titularisable = Boolean((titularisation?.possible && titularisation?.suggestion) || programmableDes);
  const analyseTitularisation = titularisation && programmableDes && !titularisation.possible
    ? { ...titularisation, suggestion: titularisation.programmable.suggestion }
    : titularisation;
  const nonTitulaire = titularisation && titularisation.typeEmploi !== 'Fonctionnaire';
  const propositionReclassement = reclassement?.proposition;
  const reclassable = propositionReclassement?.eligible === true;
  const categorieVisee = propositionReclassement?.situationProposee?.categorieCode;
  const reclassementDetail = reclassable
    ? `Vers la catégorie ${categorieVisee || 'du diplôme'}`
    : propositionReclassement ? 'Déjà classé selon ses diplômes'
      : reclassement?.erreur || 'Selon le diplôme le plus élevé';
  // La ligne directe suit la réponse de l'API, comme la demande. Elle reste cliquable :
  // sa fenêtre sert aussi à ajouter un diplôme, qui peut rendre l'agent reclassable.
  const categorieActuelle = propositionReclassement?.situationActuelle?.categorieCode;
  const diplomeRetenu = propositionReclassement?.diplomeRetenu?.intitule;
  const reclassementOperation = reclassable
    ? { detail: reclassementDetail }
    : propositionReclassement
      ? {
          // L'agent garde sa catégorie : déjà celle de son diplôme, ou plus haute.
          // Le motif de l'API dit lequel des deux.
          detail: categorieActuelle
            ? `Catégorie ${categorieActuelle} gardée${diplomeRetenu ? ` · diplôme : ${diplomeRetenu}` : ''}`
            : 'Déjà classé selon ses diplômes',
          aide: propositionReclassement.motifs?.[0],
          aJour: true,
        }
      : reclassement?.erreur
        ? { detail: reclassement.erreur, indisponible: true }
        : { detail: 'Vérification…', indisponible: true };
  const congeDetail = conges
    ? conges.enCongeJusquau
      ? `En congé jusqu’au ${formatJour(conges.enCongeJusquau)}`
      : Number(conges.solde) >= 1
        ? `${formatJours(conges.solde)} jours disponibles`
        : premierConge ? `Programmable à partir du ${formatJour(premierConge)}` : 'Aucun jour disponible d’ici la fin de l’année prochaine'
    : 'Solde indisponible';

  // L'opération d'un bouton direct qui a déjà une demande en cours passe par elle.
  const demandeEnCours = (code) => ouvertes.find((demande) => demande.type_document_code === code);
  const viaDemande = (code, action) => {
    const demande = demandeEnCours(code);
    if (!demande) return action;
    // Une demande faite à la suite d'une autre : laquelle.
    const apres = etatsOperations.find((etat) => etat?.operation === code)?.aLaSuiteDe?.reference;
    return {
      ...action,
      detail: demande.empechement
        ? `Demande ${demande.reference_document} bloquée : à annuler`
        : `Demande ${demande.reference_document} ${demande.statut === 'ACCEPTE' ? 'acceptée' : 'sans réponse'}`
          + (apres ? `, après ${apres}` : ''),
      pret: demande.statut === 'ACCEPTE' && !demande.empechement,
      desactive: false,
      enCours: true,
      onClick: () => ouvrir(`demande-${demande.id}`),
      actif: ouvert === `demande-${demande.id}`,
    };
  };

  // Une autre opération engagée (demande ouverte, décision programmée) peut la geler : l'API le dit.
  const gelSans = (code) => (demandeEnCours(code) ? null : gelDe(etatsOperations, code));
  const viaGel = (action) => {
    const gel = gelSans(action.nom.toUpperCase());
    return gel ? { ...action, detail: detailGel(gel), aide: gel.raison, pret: false, desactive: true, gelee: true } : action;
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
      programmee: true,
      aide: 'Une décision programmée attend sa date d’effet : annulez-la pour en enregistrer une autre.',
    };
  };

  const actions = [
    viaDemande('AVANCEMENT', {
      nom: 'avancement', titre: 'Avancement d’échelon', icone: ArrowUp, detail: avancementDetail,
      pret: avancementPret, desactive: sansSuite, onClick: onAvancement, visible: !dejaRetraite,
    }),
    viaDemande('MUTATION', {
      nom: 'mutation', titre: 'Mutation', icone: ArrowLeftRight, detail: 'Service ou poste',
      onClick: onMutation, visible: !dejaRetraite,
    }),
    viaDemande('RECLASSEMENT', {
      nom: 'reclassement', titre: 'Reclassement', icone: GraduationCap,
      ...reclassementOperation, pret: reclassable,
      onClick: onReclassement, visible: !dejaRetraite,
    }),
    {
      nom: 'retrogradation', titre: 'Rétrogradation', icone: ArrowDown,
      detail: retrogradation?.echelons?.length
        ? `Vers un échelon plus bas que ${retrogradation.actuel?.code || 'l’actuel'}`
        : retrogradation ? 'Déjà au plus bas échelon du parcours' : 'Vérification…',
      aide: 'Une descente d’échelon décidée et signée : elle est signalée au chef du Service du Personnel.',
      pret: Boolean(retrogradation?.echelons?.length), desactive: !retrogradation?.echelons?.length,
      onClick: () => ouvrir('retrogradation'), visible: !dejaRetraite, actif: ouvert === 'retrogradation',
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
      nom: 'retraite', titre: 'Départ à la retraite', icone: Palmtree, detail: retraiteDetail,
      pret: retraite?.possible && !dejaRetraite, desactive: !retraite?.datePossible || dejaRetraite,
      onClick: () => ouvrir('retraite'), visible: true, actif: ouvert === 'retraite',
    }),
  ].filter((action) => action.visible).map(viaGel).map((action) => ({
    ...viaDecision(action.nom.toUpperCase(), action),
    maintenant: !action.gelee && (Boolean(action.pret) || action.nom === 'mutation'),
  }));

  const demandes = [
    { code: 'CONGE', titre: 'Demander un congé', icone: CalendarDays, detail: congeDetail, visible: !dejaRetraite, maintenant: Number(conges?.solde) >= 1 },
    { code: 'MUTATION', titre: 'Demander une mutation', icone: ArrowLeftRight, detail: 'Vers un autre service ou une autre division', visible: !dejaRetraite, maintenant: true },
    { code: 'ECHANGE', titre: 'Échanger de poste', icone: Repeat, detail: 'Avec un autre agent, à la même date', visible: !dejaRetraite, maintenant: true },
    { code: 'AVANCEMENT', titre: 'Avancement d’échelon', icone: ArrowUp, detail: avancementDetail, visible: !dejaRetraite, desactive: sansSuite, maintenant: avancementPret },
    { code: 'TITULARISATION', titre: 'Demander la titularisation', icone: BadgeCheck,
      detail: programmableDes && !titularisation?.possible ? `Programmable à partir du ${formatJour(programmableDes)}` : 'Vers fonctionnaire',
      visible: titularisable && !dejaRetraite, maintenant: Boolean(titularisation?.possible) },
    { code: 'RECLASSEMENT', titre: 'Demander le reclassement', icone: GraduationCap, detail: reclassementDetail,
      visible: reclassable && !dejaRetraite, maintenant: true },
    { code: 'RETRAITE', titre: 'Départ à la retraite', icone: Palmtree, detail: retraiteDetail, visible: !dejaRetraite,
      desactive: !retraite?.datePossible, maintenant: Boolean(retraite?.possible) },
  ].filter((demande) => demande.visible).map((demande) => {
    // Un échange crée une demande de mutation : une mutation déjà en cours l'empêche.
    if (demande.code === 'ECHANGE') {
      const mutation = demandeEnCours('MUTATION');
      const gelMutation = gelDe(etatsOperations, 'MUTATION');
      if (mutation) return { ...demande, detail: `Mutation déjà en cours : ${mutation.reference_document}`, desactive: true, enCours: true };
      if (gelMutation) return { ...demande, detail: detailGel(gelMutation), aide: gelMutation.raison, desactive: true, gelee: true, maintenant: false };
      return { ...demande, onClick: () => ouvrir('echange') };
    }
    const enCours = demandeEnCours(demande.code);
    // Plusieurs congés peuvent se préparer, sur des dates différentes.
    if (enCours && demande.code !== 'CONGE') return { ...demande, detail: `Déjà en cours : ${enCours.reference_document}`, desactive: true, enCours: true };
    // La même règle que les opérations : une demande gelée ne se prépare pas.
    const gel = gelDe(etatsOperations, demande.code);
    // Gelée par une autre demande sur le grade : elle peut quand même se faire après elle.
    if (gel?.suitePossibleApres) {
      return {
        ...demande,
        detail: `Possible après le ${formatJour(gel.suitePossibleApres)}`,
        aide: `À la suite de la demande ${gel.reference}.`,
        maintenant: false,
        onClick: () => preparer(demande.code, { reference: gel.reference, apres: gel.suitePossibleApres }),
      };
    }
    if (gel) return { ...demande, detail: detailGel(gel), aide: gel.raison, desactive: true, gelee: true, maintenant: false };
    return { ...demande, onClick: () => preparer(demande.code) };
  });

  // Deux blocs : les opérations (décision déjà signée, réservées au Service du Personnel)
  // et les demandes (la lettre à faire signer). Chacun : ce qui est possible, puis ce qui vient.
  // Chaque ligne porte son état, en couleur : ce qui est possible d'abord, puis le reste.
  const trier = (lignes) => lignes
    .map((ligne) => ({ ...ligne, etat: etatLigne(ligne) }))
    .sort((a, b) => ORDRE_ETATS.indexOf(a.etat.cle) - ORDRE_ETATS.indexOf(b.etat.cle));
  const blocs = [
    ...(canManageHr ? [{ cle: 'operations', titre: 'Opérations', aide: 'Décision déjà signée. Une date à venir la programme.', lignes: trier(actions) }] : []),
    { cle: 'demandes', titre: 'Demandes', aide: 'Lettre à faire signer.', lignes: trier(demandes) },
  ];

  // Un agent parti (retraite comprise) n'a plus d'opération ni de demande de carrière.
  if (dateDepartAgent) return null;

  return (
    <div className="career-cote">
    {blocs.map((bloc) => (
    <section key={bloc.cle} className="career-section actions-carriere" aria-labelledby={`actions-${bloc.cle}-titre`}>
      <div className="fiche-bloc-tete">
        <div>
          <h2 id={`actions-${bloc.cle}-titre`}>{bloc.titre}</h2>
          <p>{bloc.aide}</p>
        </div>
      </div>

      {bloc.lignes.length > 0 && (
        <div className="actions-carriere-groupe">
          {bloc.lignes.map((action) => {
            const Icone = action.icone;
            const venir = !['disponible', 'en-cours'].includes(action.etat.cle);
            return (
              <button
                key={action.nom || action.code}
                type="button"
                className={`action-directe${venir ? ' is-venir' : ''}${action.actif ? ' is-actif' : ''}`}
                onClick={action.onClick}
                disabled={action.desactive}
                title={action.aide}
                aria-expanded={action.actif === undefined ? undefined : action.actif}
              >
                <span className="action-directe-icone"><Icone size={17} aria-hidden="true" /></span>
                <span className="action-directe-texte">
                  <strong>{action.titre}</strong>
                  <small>{action.detail}</small>
                </span>
                <span className={`action-etat is-${action.etat.cle}`}>{action.etat.libelle}</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}
    </section>
    ))}

    <section className="actions-carriere-fenetres">
      {dossierPieces && (
        <DossierPieces
          employeId={Number(employeId)}
          agentNom={agentNom}
          operation={dossierPieces.type_code}
          dateEffet={String(dossierPieces.date_effet).slice(0, 10)}
          origine={dossierPieces.documentId ? { documentId: dossierPieces.documentId } : { decisionId: dossierPieces.id }}
          onClose={() => setDossierPieces(null)}
          onChange={onChanged}
        />
      )}

      {ouvert === 'echange' && (
        <EchangePostes
          employeId={employeId}
          agentNom={agentNom}
          agent={agent}
          onCancel={() => setOuvert('')}
          onDone={(crees, autre) => termine(`Échange préparé avec ${[autre?.prenom, autre?.nom].filter(Boolean).join(' ')} : `
            + `${crees.map((demande) => demande.referenceDocument).filter(Boolean).join(' et ')}. `
            + 'Faites signer les deux lettres ; acceptées, les deux mutations s’appliqueront ensemble.')}
        />
      )}

      {demandeOuverte && (
        <NewDocumentPage
          enFenetre
          etat={{ demandeCarriere: { typeCode: demandeOuverte, employeId, suite: suiteOuverte } }}
          onClose={() => setDemandeOuverte('')}
          onCreee={(resultat) => {
            setDemandeOuverte('');
            termine(`Demande ${resultat?.referenceDocument || ''} enregistrée : sa lettre attend la signature.`.replace('  ', ' '));
          }}
        />
      )}

      {ouvert === 'titularisation' && titularisable && (
        <TitularisationConfirmation
          agentNom={agentNom}
          employeId={employeId}
          analyse={analyseTitularisation}
          premierJour={premierJour(programmableDes, today)}
          onDone={(message) => termine(message || 'Titularisation enregistrée : l’agent est fonctionnaire.')}
          onCancel={() => setOuvert('')}
        />
      )}

      {ouvert === 'retrogradation' && retrogradation?.echelons?.length > 0 && (
        <RetrogradationConfirmation
          agentNom={agentNom}
          employeId={employeId}
          possibilites={retrogradation}
          onDone={(message) => termine(message)}
          onCancel={() => setOuvert('')}
        />
      )}

      {ouvert === 'retraite' && (
        <Fenetre
          titre="Départ à la retraite"
          detail={agentNom}
          taille="petite"
          occupee={envoi.running}
          onClose={() => setOuvert('')}
          pied={(
            <>
              <button type="button" className="rf-btn rf-btn-ghost" disabled={envoi.running} onClick={() => setOuvert('')}>Revenir</button>
              <button type="button" className="rf-btn rf-btn-primary"
                disabled={envoi.running || !dateDepart || !acte.signataire.trim()} onClick={confirmerRetraite}>
                {envoi.running ? 'Enregistrement…' : 'Confirmer le départ'}
              </button>
            </>
          )}
        >
          <p className="fenetre-texte">
            L’affectation et la période de carrière en cours se ferment à la date d’effet. Une date à venir est
            programmée et s’applique seule ce jour-là.
          </p>
          {avertissementCompteDepart(agent) && (
            <p className="compte-avertissement" role="alert">{avertissementCompteDepart(agent)}</p>
          )}
          <label className="rf-field">
            <span className="rf-label">Date d’effet</span>
            <input type="date" value={dateDepart} min={premierJour(retraite?.datePossible, today)}
              onChange={(event) => setDateDepart(event.target.value)} />
          </label>
          <SignataireChamp value={acte.signataire} onChange={(signataire) => setActe({ signataire })} disabled={envoi.running} />
          <PiecesOperation
            pieces={pieces.pieces}
            choix={pieces.choix}
            onChange={pieces.setChoix}
            manquantes={pieces.manquantes}
            disabled={envoi.running}
          />
          {envoi.error && <p className="rf-error" role="alert">{envoi.error}</p>}
        </Fenetre>
      )}
      {envoi.error && ouvert !== 'retraite' && <p className="rf-error" role="alert">{envoi.error}</p>}

    </section>

    {canManageHr && (
      <section className="career-section actions-carriere" aria-labelledby="demandes-en-cours-titre">
        <div className="fiche-bloc-tete"><h2 id="demandes-en-cours-titre">Demandes en cours</h2></div>
      {canManageHr && ouvertes.length > 0 && (
        <div className="actions-carriere-groupe">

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
                  {acceptee && demande.date_effet && demande.type_document_code && (
                    // Une demande acceptée : ses pièces se complètent avant comme après son effet.
                    <BoutonPieces onClick={() => setDossierPieces({
                      type_code: demande.type_document_code, date_effet: demande.date_effet, documentId: demande.id,
                    })} />
                  )}
                  {bloquee ? null : acceptee ? (
                    <button
                      type="button"
                      className="rf-btn rf-btn-primary"
                      disabled={!prete || envoi.running}
                      onClick={() => appliquer(demande)}
                    >
                      {prete ? 'Appliquer' : `S’applique seule le ${formatJour(demande.date_effet)}`}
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
                      intitule={[demande.type_document, agentNom, demande.reference_document].filter(Boolean).join(' · ')}
                      document={{ id: demande.id, dateEffet: demande.date_effet, dateDocument: demande.date_document }}
                      typeCode={demande.type_document_code}
                      employeId={employeId}
                      onDone={(decision, dateEffet, complement, resultat) => reponseSaisie(demande, decision, dateEffet, complement, resultat)}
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
          <p className="actions-carriere-libelle">Décisions programmées</p>
          <ul className="actions-carriere-acceptees">
            {programmees.map((decision) => (
              <li key={decision.id} className="is-acceptee">
                <span>
                  <strong>{OPERATIONS[decision.type_code] || decision.type_code} · effet le {formatJour(decision.date_effet)}</strong>
                  <small>{decision.reference_acte} · rappels un mois puis une semaine avant</small>
                </span>
                <BoutonPieces onClick={() => setDossierPieces(decision)} />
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
                  <Fenetre
                    titre="Annuler la décision"
                    detail={decision.reference_acte}
                    taille="petite"
                    occupee={envoi.running}
                    onClose={() => setOuvert('')}
                    pied={(
                      <>
                        <button type="button" className="rf-btn rf-btn-ghost" disabled={envoi.running} onClick={() => setOuvert('')}>Revenir</button>
                        <button type="button" className="rf-btn rf-btn-danger" disabled={envoi.running} onClick={() => annulerProgrammee(decision)}>
                          {envoi.running ? 'Annulation…' : 'Annuler la décision'}
                        </button>
                      </>
                    )}
                  >
                    <p className="fenetre-texte">
                      {OPERATIONS[decision.type_code] || decision.type_code} : elle ne s’appliquera pas le {formatJour(decision.date_effet)}.
                    </p>
                  </Fenetre>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
        {programmees.length === 0 && (
          <p className="actions-carriere-vide">
            <Clock3 size={16} aria-hidden="true" />
            {ouvertes.length === 0 ? 'Aucune demande en cours, aucune décision programmée.' : 'Aucune décision programmée.'}
          </p>
        )}
      </section>
    )}
    </div>
  );
}
