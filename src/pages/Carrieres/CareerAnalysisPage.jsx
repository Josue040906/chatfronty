import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { formatJours } from '../../utils/documentCycle';
import { applyPrefill, prefillClass, readPrefill, readPrefillScan } from '../../utils/bandyPrefill';
import { deposerPieceScannee } from '../../api/piecesScannees';
import PieceScanneeLinks from '../../components/PieceScanneeLinks';
import ActionsCarriere from '../../components/carriere/ActionsCarriere';
import PiecesOperation from '../../components/carriere/PiecesOperation';
import usePiecesOperation from '../../hooks/usePiecesOperation';
import BoutonPieces from '../../components/carriere/BoutonPieces';
import DossierPieces from '../../components/carriere/DossierPieces';
import usePiecesIncompletes from '../../hooks/usePiecesIncompletes';
import SignataireChamp from '../../components/documents/SignataireChamp';
import { useToast } from '../../components/ui/toastContext';
import { useMessageAgent } from '../../components/messages/messageAgentContext';
import { delaiJusqua, dureeService, finDeService, formatCin, libelleDuree } from '../../utils/agentFaits';
import TelechargerCv from '../../components/agents/TelechargerCv';
import AncienneteAnneau from '../../components/carriere/AncienneteAnneau';
import { nommerPage } from '../../utils/filAriane';
import SimulationCarriere from '../../components/carriere/SimulationCarriere';
import TypeEmploiBadge from '../../components/agents/TypeEmploiBadge';
import { classeTypeEmploi } from '../../utils/typeEmploi';
import { gradeCourt, gradeLabel, indiceLabel } from '../../utils/parcours';
import {
  ArrowLeft,
  ArrowUpRight,
  ArrowUp,
  CalendarClock,
  Hourglass,
  Palmtree,
  Phone,
  CheckCircle2,
  DoorOpen,
  History,
  Plus,
  X,
  XCircle,
} from 'lucide-react';

import {
  getAgentById,
  updateAgentAssignment,
} from '../../api/agents';
import useAvertissementMutation from '../../hooks/useAvertissementMutation';
import {
  addEmployeeDiploma,
  analyserCarriere,
  confirmAvancement,
  confirmReclassement,
  getAvancementProposal,
  getDiplomaOptions,
  getEmployeeDiplomas,
  getReclassementProposal,
  getAffectationsHistory,
  getCongesHistory,
  getCareerHistory,
  getReclassementHistory,
  getRetraiteAnalyse,
  proposeEstablishment,
} from '../../api/carrieres';
import {
  getEmployeePhotoUrl,
  getEmployeeInitials,
} from '../../utils/employee';
import PersonPhoto from '../../components/agents/PersonPhoto';
import VilleField from '../../components/forms/VilleField';
import { getPostesByService } from '../../api/postes';
import { libelleDivision, libellePoste, posteReserve, trierPostes } from '../../utils/postes';
import useDivisionPoste from '../../hooks/useDivisionPoste';
import AgentPresence from '../../components/agents/AgentPresence';
import { getServices } from '../../api/services';
import { avertissementCompteMutation } from '../../utils/compteAgent';

const EMPTY_DIPLOMA_FORM = {
  niveauId: '',
  domaineId: '',
  etablissementId: '',
  dateObtention: '',
  mentionId: '',
  observation: '',
};

const EMPTY_ASSIGNMENT_FORM = {
  serviceId: '',
  posteId: '',
  dateEffet: todayInputValue(),
  observation: '',
};

const EMPTY_DIPLOMA_OPTIONS = {
  niveaux: [],
  domaines: [],
  etablissements: [],
  mentions: [],
};

function formatName(agent) {
  return `${agent?.prenom || ''} ${agent?.nom || ''}`.trim();
}

function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = String(value).split('T')[0].split('-');
  return year && month && day ? `${day}/${month}/${year}` : String(value);
}

function dateInputValue(value) {
  return value ? String(value).split('T')[0] : '';
}

function diplomaOptionLabel(option) {
  return option.libelle || option.nom || option.intitule || option.label || option.code || '';
}

function normalizeDiplomaOptions(options) {
  return Object.fromEntries(
    Object.keys(EMPTY_DIPLOMA_OPTIONS).map((key) => [
      key,
      Array.isArray(options?.[key]) ? options[key] : [],
    ])
  );
}

function formatMonths(months) {
  if (months === null || months === undefined) return '—';
  const years = Math.floor(months / 12);
  const remainingMonths = months % 12;
  if (years === 0) return `${remainingMonths} mois`;
  if (remainingMonths === 0) return `${years} an${years > 1 ? 's' : ''}`;
  return `${years} an${years > 1 ? 's' : ''} et ${remainingMonths} mois`;
}

function todayInputValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

/**
 * L'analyse de carrière, ou, sans situation en cours (agent parti, dossier sans grade),
 * une analyse vide qui garde le parcours passé de l'agent.
 */
async function analyseOuParcours(employeId) {
  try {
    return await analyserCarriere(employeId);
  } catch (analysisError) {
    if (analysisError.status !== 404) throw analysisError;
    const historique = await getCareerHistory(employeId).catch(() => []);
    return { ...emptyCareerAnalysis(employeId), historique };
  }
}

function emptyCareerAnalysis(employeId) {
  return {
    employeId: Number(employeId),
    situationActuelle: null,
    situationSuivante: null,
    historique: [],
    ancienneteActuelle: {},
    ancienneteRequise: {},
    eligible: null,
    eligibiliteDeterminee: false,
    evolution: { type: 'AUCUNE' },
  };
}

/**
 * Un avancement pas encore possible aujourd'hui, seulement faute d'ancienneté :
 * il se programme pour une date d'effet à partir du jour où elle sera atteinte.
 */
function avancementProgrammable(type, proposal) {
  return type === 'avancement'
    && proposal?.eligible === false
    && Boolean(proposal.possibleLe)
    && proposal.echelonSuivant?.echelonOrdre != null;
}

/** La première date d'effet possible : aujourd'hui, ou le jour où l'ancienneté est atteinte s'il est plus tard. */
function premiereDateEffet(type, proposal) {
  const today = todayInputValue();
  const possible = type === 'avancement' ? dateInputValue(proposal?.possibleLe) : '';
  return possible && possible > today ? possible : today;
}

function hasRequiredProposalData(type, proposal) {
  if (proposal?.eligible !== true && !avancementProgrammable(type, proposal)) {
    return false;
  }

  if (type === 'reclassement') {
    return Boolean(
      proposal.diplomeRetenu?.intitule
      && proposal.diplomeRetenu?.niveau
      && proposal.diplomeRetenu?.ordreAcademique != null
      && proposal.situationProposee?.categorieId != null
      && proposal.situationProposee?.corpsId != null
    );
  }

  if (type === 'avancement') {
    return Boolean(
      proposal.situationActuelle?.dateDebut
      &&
      proposal.situationActuelle?.echelonOrdre != null
      && proposal.echelonSuivant?.echelonOrdre != null
    );
  }

  return false;
}

/**
 * Catalogue du formulaire de diplôme : niveaux, domaines du niveau choisi,
 * établissements du niveau et du domaine choisis, mentions. Renvoie les
 * options, ou l'erreur à afficher.
 */
async function loadDiplomaCatalogue({ niveauId, domaineId }) {
  try {
    const options = await getDiplomaOptions({
      ...(niveauId ? { niveauId } : {}),
      ...(niveauId && domaineId ? { domaineId } : {}),
    });
    return { options: normalizeDiplomaOptions(options) };
  } catch (loadError) {
    return { error: loadError.message || 'Impossible de charger le catalogue des diplômes.' };
  }
}

export default function CareerAnalysisPage({ user }) {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const canManageHr = ['SPERS_AGENT', 'SPERS_CHEF'].includes(user?.role);
  // Les opérations de cet agent auxquelles il manque une pièce obligatoire.
  const piecesIncompletes = usePiecesIncompletes(id, canManageHr);

  const [agent, setAgent] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [history, setHistory] = useState([]);
  const [reclassementHistory, setReclassementHistory] = useState([]);
  const [reclassementHistoryError, setReclassementHistoryError] = useState('');
  const [affectations, setAffectations] = useState([]);
  // Les congés pris (commencés ou passés) : leurs pièces se suivent depuis l'onglet « Congés ».
  const [conges, setConges] = useState([]);
  const [congesError, setCongesError] = useState('');
  const [affectationsError, setAffectationsError] = useState('');
  // Augmente après chaque changement de carrière : les historiques se relisent.
  const [historiqueVersion, setHistoriqueVersion] = useState(0);
  // Augmente à chaque opération ou diplôme enregistré : le bloc des actions recharge alors
  // ce qu'il a chargé lui-même (proposition de reclassement, titularisation, demandes…).
  const [actualisation, setActualisation] = useState(0);
  const [retraite, setRetraite] = useState(null);
  const [diplomas, setDiplomas] = useState([]);
  const [diplomaOptions, setDiplomaOptions] = useState(EMPTY_DIPLOMA_OPTIONS);
  const [assignmentServices, setAssignmentServices] = useState([]);
  const [assignmentPostes, setAssignmentPostes] = useState([]);
  const [assignmentOptionsLoading, setAssignmentOptionsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [diplomasLoading, setDiplomasLoading] = useState(false);
  const [catalogueLoading, setCatalogueLoading] = useState(false);
  const [diplomaOptionsLoading, setDiplomaOptionsLoading] = useState(false);
  const [requestingEstablishment, setRequestingEstablishment] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [diplomasError, setDiplomasError] = useState('');
  const toast = useToast();
  const { proposerApres } = useMessageAgent();
  const [dialog, setDialog] = useState('');
  // Le dossier de pièces ouvert depuis l'historique : { operation, dateEffet }.
  const [dossierPieces, setDossierPieces] = useState(null);
  // Les pièces justificatives de l'opération ouverte, envoyées une fois l'opération enregistrée.
  const piecesOperation = usePiecesOperation({ mutation: 'MUTATION', reclassement: 'RECLASSEMENT', avancement: 'AVANCEMENT' }[dialog] || null);
  const [diplomaForm, setDiplomaForm] = useState(EMPTY_DIPLOMA_FORM);
  // Champs du diplôme proposés par Bandy (lus sur une pièce), à vérifier avant d'enregistrer.
  const [diplomaPrefilled, setDiplomaPrefilled] = useState([]);
  // La pièce scannée d'où vient la proposition : jointe au diplôme une fois enregistré.
  const [diplomaScan, setDiplomaScan] = useState(null);
  const [assignmentForm, setAssignmentForm] = useState(EMPTY_ASSIGNMENT_FORM);
  // L'agent descendrait-il de niveau sur le poste choisi ? L'API le dit avant la confirmation.
  const descenteMutation = useAvertissementMutation(dialog === 'mutation' ? id : null, assignmentForm.posteId);
  const [establishmentRequest, setEstablishmentRequest] = useState({ nom: '', ville: '' });
  const [establishmentRequestMessage, setEstablishmentRequestMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [proposal, setProposal] = useState(null);
  const [proposalLoading, setProposalLoading] = useState(false);
  const [effectDate, setEffectDate] = useState(todayInputValue);
  // La décision signée qui fonde l'action directe en cours (mutation, avancement, reclassement).
  const [acte, setActe] = useState({ signataire: '' });
  const [onglet, setOnglet] = useState('carriere');
  const [simulation, setSimulation] = useState(null);
  const nomAffiche = agent ? formatName(agent) : '';
  useEffect(() => {
    if (nomAffiche) nommerPage(location.pathname, nomAffiche);
  }, [location.pathname, nomAffiche]);
  const savingRef = useRef(false);
  const dialogRef = useRef(null);
  const diplomaOptionsRequestRef = useRef(0);
  const assignmentPostesRequestRef = useRef(0);

  const choixDivision = useDivisionPoste(
    assignmentPostes, assignmentForm.posteId,
    (posteId) => setAssignmentForm((current) => ({ ...current, posteId })),
  );

  async function refreshCareerData() {
    setHistoriqueVersion((version) => version + 1);
    setActualisation((version) => version + 1);
    const [agentResult, analysisResult] = await Promise.all([
      getAgentById(id),
      analyseOuParcours(id),
    ]);
    setAgent(agentResult);
    setAnalysis(analysisResult);
    setHistory(Array.isArray(analysisResult?.historique)
      ? analysisResult.historique
      : []);
  }

  async function refreshDiplomas() {
    if (!canManageHr) return false;
    setActualisation((version) => version + 1);
    setDiplomasLoading(true);
    setDiplomasError('');
    try {
      setDiplomas(await getEmployeeDiplomas(id));
      return true;
    } catch (loadError) {
      setDiplomasError(loadError.message || 'Impossible de charger les diplômes.');
      return false;
    } finally {
      setDiplomasLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function loadCareerData() {
      setLoading(true);
      setError('');
      try {
        const [agentResult, analysisResult] = await Promise.all([
          getAgentById(id),
          analyseOuParcours(id),
        ]);
        if (cancelled) return;
        setAgent(agentResult);
        setAnalysis(analysisResult);
        setHistory(Array.isArray(analysisResult?.historique)
          ? analysisResult.historique
          : []);
      } catch (loadError) {
        console.error(loadError);
        if (!cancelled) {
          setError(loadError.message || "Impossible de charger l'analyse de carrière.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadCareerData();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    let cancelled = false;

    async function loadDiplomas() {
      if (!canManageHr) return;
      setDiplomasLoading(true);
      setDiplomasError('');
      try {
        const result = await getEmployeeDiplomas(id);
        if (!cancelled) setDiplomas(result);
      } catch (loadError) {
        if (!cancelled) {
          setDiplomasError(loadError.message || 'Impossible de charger les diplômes.');
        }
      } finally {
        if (!cancelled) setDiplomasLoading(false);
      }
    }

    loadDiplomas();
    return () => {
      cancelled = true;
    };
  }, [canManageHr, id]);

  useEffect(() => {
    let cancelled = false;

    async function loadReclassementHistory() {
      if (!canManageHr) return;
      setReclassementHistoryError('');
      try {
        const result = await getReclassementHistory(id);
        if (!cancelled) {
          setReclassementHistory(Array.isArray(result) ? result : []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setReclassementHistoryError(
            loadError.message || 'Impossible de charger l’historique des reclassements.'
          );
        }
      }
    }

    loadReclassementHistory();
    return () => {
      cancelled = true;
    };
  }, [canManageHr, id]);

  useEffect(() => {
    let actif = true;
    getRetraiteAnalyse(id)
      .then((resultat) => { if (actif) setRetraite(resultat); })
      .catch(() => { if (actif) setRetraite(null); });
    return () => { actif = false; };
  }, [id, historiqueVersion]);

  useEffect(() => {
    if (!canManageHr) return undefined;
    let cancelled = false;
    getCongesHistory(id)
      .then((result) => {
        if (!cancelled) {
          setConges(result);
          setCongesError('');
        }
      })
      .catch((loadError) => {
        if (!cancelled) setCongesError(loadError.message || 'Impossible de charger les congés de l’agent.');
      });
    return () => {
      cancelled = true;
    };
  }, [canManageHr, id, historiqueVersion]);

  useEffect(() => {
    if (!canManageHr) return undefined;
    let cancelled = false;
    getAffectationsHistory(id)
      .then((result) => {
        if (!cancelled) {
          setAffectations(result);
          setAffectationsError('');
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setAffectationsError(loadError.message || 'Impossible de charger l’historique des affectations.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [canManageHr, id, historiqueVersion]);

  /** Le dialogue d'ajout d'un diplôme, vide ou prérempli (proposition de Bandy). */
  function showDiplomaDialog(proposition, scan = null) {
    setFormError('');
    setDiplomaForm(proposition.form);
    setDiplomaPrefilled(proposition.changed);
    setDiplomaScan(scan);
    setDiplomaOptions(EMPTY_DIPLOMA_OPTIONS);
    setEstablishmentRequest({ nom: '', ville: '' });
    setEstablishmentRequestMessage('');
    setDialog('diploma');
  }

  function applyDiplomaCatalogue(result) {
    if (result.options) {
      setDiplomaOptions(result.options);
    } else {
      setFormError(result.error);
    }
  }

  async function openAddDiploma() {
    showDiplomaDialog(applyPrefill(EMPTY_DIPLOMA_FORM, null));
    setCatalogueLoading(true);
    const requestId = ++diplomaOptionsRequestRef.current;
    const result = await loadDiplomaCatalogue(EMPTY_DIPLOMA_FORM);
    if (requestId === diplomaOptionsRequestRef.current) {
      applyDiplomaCatalogue(result);
      setCatalogueLoading(false);
    }
  }

  // Tâche préparée par Bandy (prepare_new_diploma) : le dialogue s'ouvre
  // prérempli, avec les listes en cascade du niveau et du domaine proposés.
  // Rien n'est enregistré avant « Enregistrer ». location.key : une nouvelle
  // proposition rouvre le dialogue, même si la page était déjà ouverte.
  useEffect(() => {
    const fields = readPrefill(location.state);
    if (!fields || !canManageHr) {
      return undefined;
    }
    const proposition = applyPrefill(EMPTY_DIPLOMA_FORM, fields);
    const scan = readPrefillScan(location.state);
    const requestId = ++diplomaOptionsRequestRef.current;
    let cancelled = false;
    loadDiplomaCatalogue(proposition.form).then((result) => {
      if (!cancelled && requestId === diplomaOptionsRequestRef.current) {
        showDiplomaDialog(proposition, scan);
        applyDiplomaCatalogue(result);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [location.key, location.state, canManageHr]);

  async function openAssignmentDialog() {
    setActe({ signataire: '' });
    setFormError('');
    setAssignmentForm({ ...EMPTY_ASSIGNMENT_FORM, dateEffet: todayInputValue() });
    setAssignmentServices([]);
    setAssignmentPostes([]);
    setDialog('mutation');
    setAssignmentOptionsLoading(true);
    try {
      setAssignmentServices(await getServices());
    } catch (loadError) {
      setFormError(loadError.message || 'Impossible de charger les services.');
    } finally {
      setAssignmentOptionsLoading(false);
    }
  }

  async function handleAssignmentServiceChange(event) {
    const serviceId = event.target.value;
    setAssignmentForm((current) => ({ ...current, serviceId, posteId: '' }));
    setAssignmentPostes([]);
    setFormError('');
    if (!serviceId) return;

    setAssignmentOptionsLoading(true);
    const requestId = ++assignmentPostesRequestRef.current;
    try {
      const postes = await getPostesByService(serviceId);
      if (requestId === assignmentPostesRequestRef.current) {
        setAssignmentPostes(postes);
      }
    } catch (loadError) {
      if (requestId === assignmentPostesRequestRef.current) {
        setFormError(loadError.message || 'Impossible de charger les postes du service.');
      }
    } finally {
      if (requestId === assignmentPostesRequestRef.current) {
        setAssignmentOptionsLoading(false);
      }
    }
  }

  async function handleDiplomaLevelChange(event) {
    const niveauId = event.target.value;
    setDiplomaForm((current) => ({
      ...current,
      niveauId,
      domaineId: '',
      etablissementId: '',
    }));
    setDiplomaOptions((current) => ({
      ...current,
      domaines: [],
      etablissements: [],
    }));
    setFormError('');
    setDiplomaOptionsLoading(true);
    const requestId = ++diplomaOptionsRequestRef.current;
    try {
      const options = await getDiplomaOptions(niveauId ? { niveauId } : {});
      if (requestId === diplomaOptionsRequestRef.current) {
        setDiplomaOptions(normalizeDiplomaOptions(options));
      }
    } catch (loadError) {
      if (requestId === diplomaOptionsRequestRef.current) {
        setFormError(loadError.message || 'Impossible de charger les domaines du niveau.');
      }
    } finally {
      if (requestId === diplomaOptionsRequestRef.current) setDiplomaOptionsLoading(false);
    }
  }

  async function handleDiplomaDomainChange(event) {
    const domaineId = event.target.value;
    setDiplomaForm((current) => ({ ...current, domaineId, etablissementId: '' }));
    setDiplomaOptions((current) => ({ ...current, etablissements: [] }));
    setFormError('');
    setDiplomaOptionsLoading(true);
    const requestId = ++diplomaOptionsRequestRef.current;
    try {
      const options = await getDiplomaOptions({
        ...(diplomaForm.niveauId ? { niveauId: diplomaForm.niveauId } : {}),
        ...(domaineId ? { domaineId } : {}),
      });
      if (requestId === diplomaOptionsRequestRef.current) {
        setDiplomaOptions(normalizeDiplomaOptions(options));
      }
    } catch (loadError) {
      if (requestId === diplomaOptionsRequestRef.current) {
        setFormError(loadError.message || 'Impossible de charger les établissements du domaine.');
      }
    } finally {
      if (requestId === diplomaOptionsRequestRef.current) setDiplomaOptionsLoading(false);
    }
  }

  async function handleEstablishmentRequest() {
    setEstablishmentRequestMessage('');
    const nom = establishmentRequest.nom.trim();
    const ville = establishmentRequest.ville.trim();
    if (!nom || !ville) return;
    setRequestingEstablishment(true);
    try {
      await proposeEstablishment({ nom, ville });
      setEstablishmentRequest({ nom: '', ville: '' });
      setEstablishmentRequestMessage(
        'La demande a été envoyée pour validation. L’établissement ne sera disponible qu’après approbation.'
      );
    } catch (requestError) {
      setEstablishmentRequestMessage(
        requestError.message || 'Impossible de proposer cet établissement.'
      );
    } finally {
      setRequestingEstablishment(false);
    }
  }

  async function openProposal(type) {
    setActe({ signataire: '' });
    setFormError('');
    setProposal(null);
    setEffectDate(todayInputValue());
    setDialog(type);
    setProposalLoading(true);
    try {
      const proposalRequest = type === 'reclassement'
        ? getReclassementProposal(id)
        : getAvancementProposal(id);
      const diplomasRequest = type === 'reclassement'
        ? getEmployeeDiplomas(id).then(
          (result) => ({ result }),
          (loadError) => ({ loadError })
        )
        : Promise.resolve(null);
      const [result, diplomasResult] = await Promise.all([
        proposalRequest,
        diplomasRequest,
      ]);
      setProposal(result);
      setEffectDate(premiereDateEffet(type, result));
      if (diplomasResult?.result) {
        setDiplomas(diplomasResult.result);
        setDiplomasError('');
      } else if (diplomasResult?.loadError) {
        setDiplomasError(
          diplomasResult.loadError.message
            || 'Impossible de charger les diplômes.'
        );
      }
    } catch (loadError) {
      setFormError(loadError.message || 'Impossible de calculer la proposition.');
    } finally {
      setProposalLoading(false);
    }
  }

  async function handleDiplomaSave(event) {
    event.preventDefault();
    setFormError('');
    if (!diplomaForm.niveauId || !diplomaForm.domaineId
      || !diplomaForm.etablissementId || !diplomaForm.dateObtention) {
      setFormError('Le niveau, le domaine, l’établissement et la date d’obtention sont obligatoires.');
      return;
    }
    if (diplomaForm.dateObtention > todayInputValue()) {
      setFormError('La date d’obtention ne peut pas être dans le futur.');
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const created = await addEmployeeDiploma(id, {
        niveauId: Number(diplomaForm.niveauId),
        domaineId: Number(diplomaForm.domaineId),
        etablissementId: Number(diplomaForm.etablissementId),
        dateObtention: diplomaForm.dateObtention,
        mentionId: diplomaForm.mentionId ? Number(diplomaForm.mentionId) : null,
        observation: diplomaForm.observation.trim() || null,
      });
      let scanNote = '';
      if (diplomaScan && Number.isSafeInteger(created?.id)) {
        try {
          await deposerPieceScannee('DIPLOME', created.id, diplomaScan);
          scanNote = ' La pièce scannée est jointe au diplôme.';
        } catch (scanError) {
          scanNote = ` La pièce scannée n’a pas pu être jointe : ${scanError.message || 'erreur inconnue'}.`;
        }
      }
      const diplomasRefreshed = await refreshDiplomas();
      setDialog('');
      toast.succes((diplomasRefreshed
        ? 'Le diplôme a été ajouté à l’historique sans modifier la carrière.'
        : 'Le diplôme a été enregistré, mais l’historique n’a pas pu être actualisé. Rechargez la page.')
        + scanNote);
    } catch (saveError) {
      setFormError(saveError.message || 'Impossible d’ajouter le diplôme.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function handleAssignmentSave(event) {
    event.preventDefault();
    setFormError('');
    if (!assignmentForm.serviceId || !assignmentForm.posteId || !assignmentForm.dateEffet) {
      setFormError('Le service, le poste et la date d’effet sont obligatoires.');
      return;
    }
    if (assignmentForm.dateEffet < todayInputValue()) {
      setFormError('La date d’effet ne peut pas être passée : choisissez aujourd’hui ou une date à venir.');
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const result = await updateAgentAssignment(id, {
        acteurId: user?.userId,
        serviceId: assignmentForm.serviceId,
        posteId: assignmentForm.posteId,
        dateEffet: assignmentForm.dateEffet,
        observation: assignmentForm.observation,
        ...acte,
      });
      const successMessage = (result?.message || 'Affectation modifiée avec succès.')
        + await piecesOperation.envoyer({
          employeId: id, dateEffet: assignmentForm.dateEffet, origine: { decisionId: result?.decisionId },
        });
      setDialog('');
      piecesIncompletes.recharger();
      void proposerApres(id, successMessage);
      try {
        await refreshCareerData();
      } catch (refreshError) {
        console.error(refreshError);
        toast.erreur(`${successMessage} La fiche n’a pas pu être actualisée; rechargez la page.`);
      }
    } catch (saveError) {
      setFormError(saveError.message || 'Impossible de modifier l’affectation.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function handleCareerConfirmation(event) {
    event.preventDefault();
    setFormError('');
    if (!hasRequiredProposalData(dialog, proposal)) {
      setFormError(
        'La proposition ne contient pas toutes les informations nécessaires à sa confirmation.'
      );
      return;
    }
    if (!effectDate) {
      setFormError('La date d’effet est obligatoire.');
      return;
    }
    if (effectDate < todayInputValue()) {
      setFormError('La date d’effet ne peut pas être passée : choisissez aujourd’hui ou une date à venir.');
      return;
    }
    if (effectDate < premiereDateEffet(dialog, proposal)) {
      setFormError(`L’ancienneté requise sera atteinte le ${formatDate(proposal.possibleLe)} : la date d’effet ne peut pas la précéder.`);
      return;
    }
    if (effectDate < dateInputValue(proposal.situationActuelle?.dateDebut)) {
      setFormError(
        'La date d’effet doit être postérieure au début de la situation actuelle.'
      );
      return;
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      let successMessage;
      let result;
      if (dialog === 'reclassement') {
        result = await confirmReclassement(id, effectDate, acte);
        successMessage = result?.message
          || 'Le reclassement a été enregistré.';
      } else {
        result = await confirmAvancement(id, effectDate, acte);
        successMessage = result?.programmee ? result.message : 'L’avancement d’échelon a été enregistré.';
      }
      successMessage += await piecesOperation.envoyer({
        employeId: id, dateEffet: effectDate, origine: { decisionId: result?.decisionId },
      });
      setDialog('');
      setProposal(null);
      piecesIncompletes.recharger();
      void proposerApres(id, successMessage);
      try {
        await Promise.all([refreshCareerData(), refreshDiplomas(), getReclassementHistory(id).then((result) => setReclassementHistory(Array.isArray(result) ? result : []))]);
      } catch (refreshError) {
        console.error(refreshError);
        toast.erreur(
          `${successMessage} La fiche n’a pas pu être actualisée; rechargez la page.`
        );
      }
    } catch (saveError) {
      setFormError(saveError.message || 'Impossible d’enregistrer cette opération.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function closeDialog() {
    if (saving) return;
    setDialog('');
    setFormError('');
    setProposal(null);
  }

  function handleFieldChange(setter) {
    return (event) => {
      const { name, value } = event.target;
      setter((current) => ({ ...current, [name]: value }));
    };
  }

  useEffect(() => {
    if (!dialog) return undefined;

    const previouslyFocused = document.activeElement;
    const focusableSelector = [
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');
    const focusableElements = dialogRef.current?.querySelectorAll(focusableSelector);
    focusableElements?.[0]?.focus();

    function handleDialogKeyDown(event) {
      if (event.key === 'Escape') {
        if (!savingRef.current) {
          setDialog('');
          setFormError('');
          setProposal(null);
        }
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;

      const currentFocusable = dialogRef.current.querySelectorAll(focusableSelector);
      const firstElement = currentFocusable[0];
      const lastElement = currentFocusable[currentFocusable.length - 1];
      if (!firstElement || !lastElement) return;

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener('keydown', handleDialogKeyDown);
    return () => {
      document.removeEventListener('keydown', handleDialogKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [dialog]);

  if (loading) {
    return (
      <div className="career-analysis-page">
        <div className="career-analysis-loading">Chargement de l’analyse de carrière...</div>
      </div>
    );
  }

  if (error || !agent || !analysis) {
    return (
      <div className="career-analysis-page">
        <button type="button" className="career-back-button" onClick={() => navigate(`/agents/${id}`)}>
          <ArrowLeft size={17} />
          Retour au profil
        </button>
        <div className="career-analysis-error">
          <XCircle size={24} />
          <div>
            <h1>Analyse indisponible</h1>
            <p>{error || "Les données nécessaires à l'analyse ne sont pas disponibles."}</p>
          </div>
        </div>
      </div>
    );
  }

  const situation = analysis.situationActuelle || {};
  const seniority = analysis.ancienneteActuelle || {};
  const condition = analysis.ancienneteRequise || {};
  const agentName = formatName(agent);
  const photoUrl = getEmployeePhotoUrl(agent.photo);
  const sortedDiplomas = [...diplomas].sort((left, right) => {
    const leftDate = dateInputValue(left.date_obtention);
    const rightDate = dateInputValue(right.date_obtention);
    return rightDate.localeCompare(leftDate)
      || Number(right.id || 0) - Number(left.id || 0);
  });
  const latestDiploma = sortedDiplomas.find((item) => item.date_obtention);
  // L'historique de carrière et celui des reclassements se partagent un panneau.
  const ongletsHistorique = [
    { cle: 'carriere', titre: 'Carrière' },
    { cle: 'reclassements', titre: 'Reclassements', nombre: reclassementHistory.length },
    // La première affectation est la prise de poste : les suivantes sont des mutations.
    { cle: 'mutations', titre: 'Mutations', nombre: Math.max(affectations.length - 1, 0) },
    { cle: 'conges', titre: 'Congés', nombre: conges.length || null },
    { cle: 'diplomes', titre: 'Diplômes', nombre: diplomas.length || null },
  ];
  const titresHistorique = {
    carriere: 'Historique de carrière', diplomes: 'Diplômes', reclassements: 'Reclassements', mutations: 'Affectations et mutations', conges: 'Congés pris',
  };
  const ongletActif = canManageHr ? onglet : 'carriere';

  const prochaine = (simulation?.etapes || []).find((etape) => etape.nature === 'PROJETE' && etape.evenement !== 'RETRAITE');
  // Un agent parti n'accumule plus de service après son départ.
  const ancienneteService = dureeService(agent.date_embauche, finDeService(agent));
  const retraitePossible = retraite?.dateRetraite ? null : retraite?.datePossible;
  const heroFaits = [
    {
      Icone: ArrowUp, label: 'Prochaine étape', valeur: prochaine ? gradeCourt(prochaine.gradeLibelle) : '—',
      detail: prochaine
        ? `${delaiJusqua(prochaine.date) ? `Dans ${delaiJusqua(prochaine.date)}` : 'Condition remplie'} · ${formatDate(prochaine.date)}`
        : 'Plus d’avancement prévu dans ce parcours',
    },
    {
      Icone: Hourglass, label: 'Années de service', valeur: ancienneteService ? libelleDuree(ancienneteService) : '—',
      detail: agent.date_embauche && `Embauché${agent.sexe === 'F' ? 'e' : ''} le ${formatDate(agent.date_embauche)}`,
    },
    retraite?.dateRetraite
      ? { Icone: Palmtree, label: 'Retraite', valeur: formatDate(retraite.dateRetraite), detail: 'Départ enregistré' }
      : agent.date_depart
        ? { Icone: DoorOpen, label: 'Départ', valeur: formatDate(agent.date_depart), detail: 'A quitté le service' }
        : {
        Icone: Palmtree, label: 'Retraite possible', valeur: retraitePossible ? formatDate(retraitePossible) : '—',
        detail: retraitePossible && (delaiJusqua(retraitePossible) ? `Dans ${delaiJusqua(retraitePossible)}` : 'Durée de service atteinte'),
      },
    {
      Icone: Phone, label: 'Contact', texte: true, valeur: agent.telephone || agent.email_agent || '—',
      detail: [agent.telephone && agent.email_agent, agent.cin && `CIN ${formatCin(agent.cin)}`].filter(Boolean).join(' · '),
    },
  ];

  return (
    <div className="career-analysis-page rf-page">
      <section className={`career-analysis-hero ${classeTypeEmploi(agent.type_emploi)}`}>
        <div className="career-analysis-identity">
          <div className="career-analysis-avatar">
            <PersonPhoto
              src={photoUrl}
              alt={agentName ? `Photo de ${agentName}` : "Photo de l'agent"}
              initials={getEmployeeInitials(agent)}
            />
          </div>
          <div className="career-hero-texte">
            <p className="rf-eyebrow career-hero-eyebrow">Analyse de carrière</p>
            <h1><span>{agent.prenom}</span> {agent.nom}</h1>
            <p className="career-hero-poste">
              {[agent.poste || 'Poste non renseigné', agent.division || agent.service].filter(Boolean).join(' · ')}
            </p>
          </div>
          <div className="career-hero-cote">
            <span className="career-hero-matricule">{agent.matricule || '—'}</span>
            {canManageHr && (
              <TelechargerCv employeId={id} matricule={agent.matricule} className="career-hero-cv" />
            )}
            <button type="button" className="career-hero-profil" onClick={() => navigate(`/agents/${id}`)}>
              <ArrowUpRight size={16} aria-hidden="true" /> Voir le profil
            </button>
          </div>
        </div>

        {analysis.situationActuelle && <SimulationCarriere employeId={id} onSimulation={setSimulation} actualisation={actualisation} />}

        <dl className="career-hero-faits">
          {heroFaits.map(({ Icone, label, valeur, detail, texte }) => (
            <div key={label}>
              <dt><Icone size={14} aria-hidden="true" />{label}</dt>
              {/* Un numéro ou une adresse se lit en police de texte, pas comme un chiffre clé. */}
              <dd className={texte ? 'is-texte' : undefined}>{valeur}</dd>
              {detail && <dd className="career-hero-fait-detail">{detail}</dd>}
            </div>
          ))}
        </dl>
      </section>

      <div className="career-corps">
      {analysis.situationActuelle && (
        <section className="career-situation-carte" aria-labelledby="situation-titre">
          <div className="fiche-bloc-tete">
            <h2 id="situation-titre">Situation actuelle</h2>
            <TypeEmploiBadge type={agent.type_emploi} />
          </div>
          <dl className="career-situation-ruban">
            <div><dt>Catégorie</dt><dd>{situation.categorieCode || agent.categorie || '—'}</dd></div>
            <div className="is-grade">
              <dt>Grade</dt>
              <dd>{gradeLabel(situation.gradeLibelle, situation.gradeCode)}</dd>
            </div>
            <div><dt>Indice</dt><dd>{situation.indice ?? '—'}</dd></div>
            <div><dt>Corps</dt><dd>{agent.corps_libelle || agent.corps || '—'}</dd></div>
            <div><dt>Parcours</dt><dd>{situation.parcours || '—'}</dd></div>
          </dl>
          <AncienneteAnneau
            mois={seniority.moisTotal}
            requis={condition.dureeMinMois}
            eligible={analysis.eligible}
            depuis={formatDate(situation.dateDebut)}
          />
        </section>
      )}

      {!analysis.situationActuelle && (agent.date_depart || agent.date_retraite ? (
        <section className="career-empty-analysis">
          <div className="career-empty-icon"><DoorOpen size={24} /></div>
          <h2>Carrière close</h2>
          <p>
            <AgentPresence agent={agent} /> Sa carrière s’arrête à cette date : plus aucune situation n’est en cours.
            {history.length > 0 ? ' Son parcours reste consultable ci-dessous.' : ''}
          </p>
          {/* Après l'effet, les pièces de la retraite ou du départ se suivent ici. */}
          {canManageHr && (agent.date_retraite || agent.date_depart) && (() => {
            const operation = agent.date_retraite ? 'RETRAITE' : 'DEPART';
            const dateEffet = String(agent.date_retraite || agent.date_depart).slice(0, 10);
            return (
              <BoutonPieces manquantes={piecesIncompletes.manquantes(operation, dateEffet)}
                onClick={() => setDossierPieces({ operation, dateEffet })} />
            );
          })()}
        </section>
      ) : (
        <section className="career-empty-analysis">
          <div className="career-empty-icon"><History size={24} /></div>
          <h2>Aucune situation de carrière enregistrée</h2>
          <p>
            Le grade de cet agent n’a jamais été saisi. Le Service du Personnel l’établit avec
            « Reclassement » ci-dessous, qui place l’agent selon son diplôme le plus élevé.
          </p>
        </section>
      ))}

      <ActionsCarriere
        employeId={id}
        agentNom={formatName(agent)}
        agent={agent}
        analysis={analysis}
        canManageHr={canManageHr}
        dateDepartAgent={agent.date_depart}
        actualisation={actualisation}
        onChanged={() => { void refreshCareerData(); piecesIncompletes.recharger(); }}
        onAvancement={() => openProposal('avancement')}
        onMutation={openAssignmentDialog}
        onReclassement={() => openProposal('reclassement')}
      />

      <div className="career-historiques">
        <section className="career-panel career-historique-carriere" aria-labelledby="historique-carriere-titre">
          <h2 id="historique-carriere-titre" className="ui-visually-hidden">{titresHistorique[ongletActif]}</h2>
          <div className="fiche-onglets" role="tablist" aria-label="Historique affiché">
            {ongletsHistorique.filter((item) => canManageHr || item.cle === 'carriere').map((item) => (
              <button key={item.cle} type="button" role="tab" aria-selected={ongletActif === item.cle} onClick={() => setOnglet(item.cle)}>
                {item.titre}{item.nombre != null && <span>{item.nombre}</span>}
              </button>
            ))}
          </div>

          {ongletActif === 'carriere' && (history.length === 0 ? (
            <div className="career-history-empty">Aucun historique de carrière disponible.</div>
          ) : (
            <div className="career-timeline">
              {[...history].reverse().map((item, index, liste) => {
                // Le type d'emploi s'affiche là où il change : entrée, contrat, titularisation.
                const changement = item.typeEmploi && item.typeEmploi !== liste[index + 1]?.typeEmploi;
                // L'opération qui a ouvert cette période : reclassement (même date), titularisation
                // (devient fonctionnaire), sinon avancement ; la toute première période est l'entrée.
                const precedent = liste[index + 1];
                const operation = !precedent ? null
                  : reclassementHistory.some((r) => String(r.date_effet).slice(0, 10) === String(item.dateDebut).slice(0, 10)) ? 'RECLASSEMENT'
                    : item.typeEmploi === 'Fonctionnaire' && precedent.typeEmploi !== 'Fonctionnaire' ? 'TITULARISATION'
                      : 'AVANCEMENT';
                return (
                  <div className={`career-timeline-item ${classeTypeEmploi(item.typeEmploi)}`} key={item.historiqueId}>
                    <div className="career-timeline-marker" />
                    <div className="career-timeline-content">
                      <div className="career-timeline-top">
                        <strong>{gradeLabel(item.gradeLibelle, item.gradeCode)}</strong>
                        <span title={`Du ${formatDate(item.dateDebut)} ${item.dateFin ? `au ${formatDate(item.dateFin)}` : 'à aujourd’hui'}`}>{formatDate(item.dateDebut)}</span>
                      </div>
                      <p>
                        {changement && <TypeEmploiBadge type={item.typeEmploi} />}
                        {item.categorieCode && <>Catégorie {item.categorieCode} · {indiceLabel(item.indice)}</>}
                      </p>
                      {canManageHr && operation && (
                        <BoutonPieces manquantes={piecesIncompletes.manquantes(operation, item.dateDebut)}
                          onClick={() => setDossierPieces({ operation, dateEffet: item.dateDebut })} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}

          {ongletActif === 'reclassements' && (reclassementHistoryError ? (
            <div className="career-inline-error" role="alert">{reclassementHistoryError}</div>
          ) : reclassementHistory.length === 0 ? (
            <div className="career-history-empty">Aucun reclassement enregistré pour cet agent.</div>
          ) : (
            <div className="career-timeline">
              {reclassementHistory.map((item) => (
                <div className="career-timeline-item is-reclassement" key={item.id}>
                  <div className="career-timeline-marker" />
                  <div className="career-timeline-content">
                    <div className="career-timeline-top">
                      <strong>Catégorie {item.categorie_avant || '—'} → {item.categorie_apres || '—'}</strong>
                      <span>{formatDate(item.date_effet)}</span>
                    </div>
                    <p>
                      {[
                        item.diplome && `Selon le diplôme ${item.diplome}`,
                        item.grade_avant && item.grade_apres && `${item.grade_avant} → ${item.grade_apres}`,
                      ].filter(Boolean).join(' · ') || 'Reclassement enregistré'}
                    </p>
                    {canManageHr && (
                      <BoutonPieces manquantes={piecesIncompletes.manquantes('RECLASSEMENT', item.date_effet)}
                        onClick={() => setDossierPieces({ operation: 'RECLASSEMENT', dateEffet: item.date_effet })} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          ))}

          {ongletActif === 'mutations' && (affectationsError ? (
            <div className="career-inline-error" role="alert">{affectationsError}</div>
          ) : affectations.length === 0 ? (
            <div className="career-history-empty">Aucune affectation enregistrée pour cet agent.</div>
          ) : (
            <div className="career-timeline">
              {affectations.map((item, index) => {
                const precedente = affectations[index + 1];
                const nature = !precedente
                  ? 'Prise de poste'
                  : String(precedente.service_id) !== String(item.service_id) ? 'Mutation'
                    : String(precedente.division_id ?? '') !== String(item.division_id ?? '') ? 'Changement de division'
                      : 'Changement de poste';
                return (
                  <div className={`career-timeline-item is-affectation${item.date_fin ? '' : ' is-actuelle'}`} key={item.id}>
                    <div className="career-timeline-marker" />
                    <div className="career-timeline-content">
                      <div className="career-timeline-top">
                        <strong>{item.poste || 'Poste non renseigné'}</strong>
                        <span title={`Du ${formatDate(item.date_debut)} ${item.date_fin ? `au ${formatDate(item.date_fin)}` : 'à aujourd’hui'}`}>{formatDate(item.date_debut)}</span>
                      </div>
                      <p>
                        <span className="career-affectation-nature">{nature}</span>
                        {item.division ? `${item.division}, ` : ''}{item.service}{item.service_code ? ` (${item.service_code})` : ''}
                        {precedente && String(precedente.service_id) !== String(item.service_id) && (
                          <> · depuis {precedente.service}</>
                        )}
                      </p>
                      {(item.reference_acte || item.observation) && (
                        <p className="career-affectation-acte">
                          {[item.reference_acte, item.observation !== item.reference_acte ? item.observation : null]
                            .filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {canManageHr && precedente && (
                        <BoutonPieces manquantes={piecesIncompletes.manquantes('MUTATION', item.date_debut)}
                          onClick={() => setDossierPieces({ operation: 'MUTATION', dateEffet: item.date_debut })} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          {ongletActif === 'conges' && (congesError ? (
            <div className="career-inline-error" role="alert">{congesError}</div>
          ) : conges.length === 0 ? (
            <div className="career-history-empty">Aucun congé pris par cet agent.</div>
          ) : (
            <div className="career-timeline">
              {conges.map((item) => (
                <div className="career-timeline-item is-affectation" key={item.id}>
                  <div className="career-timeline-marker" />
                  <div className="career-timeline-content">
                    <div className="career-timeline-top">
                      <strong>Congé de {formatJours(item.jours)} jour{Number(item.jours) > 1 ? 's' : ''}</strong>
                      <span>{formatDate(item.date_debut)}</span>
                    </div>
                    <p>Du {formatDate(item.date_debut)} au {formatDate(item.date_fin)} · {item.reference_document || 'Saisie directe'}</p>
                    {/* Le dossier d'un congé : son premier jour, qui est la date d'effet de sa demande. */}
                    <BoutonPieces manquantes={piecesIncompletes.manquantes('CONGE', item.date_debut)}
                      onClick={() => setDossierPieces({ operation: 'CONGE', dateEffet: item.date_debut })} />
                  </div>
                </div>
              ))}
            </div>
          ))}
          {ongletActif === 'diplomes' && (
            <>
              <button type="button" className="rf-btn rf-btn-sm career-diplome-ajouter" onClick={() => openAddDiploma()}>
                <Plus size={16} />Ajouter un diplôme
              </button>
          {!canManageHr ? (
            <div className="career-history-empty">Consultation réservée au Service du Personnel.</div>
          ) : diplomasLoading ? (
            <div className="career-history-empty">Chargement des diplômes…</div>
          ) : diplomasError ? (
            <div className="career-inline-error" role="alert">
              <span>{diplomasError}</span>
              <button type="button" onClick={refreshDiplomas}>Réessayer</button>
            </div>
          ) : diplomas.length === 0 ? (
            <div className="career-history-empty">Aucun diplôme enregistré pour cet agent.</div>
          ) : (
            <div className="career-diploma-list">
              {sortedDiplomas.map((item) => (
                <article className="career-diploma-item" key={item.id}>
                  <div className="career-diploma-heading">
                    <strong>{item.intitule || 'Diplôme sans intitulé'}</strong>
                    <span>{formatDate(item.date_obtention)}</span>
                  </div>
                  {latestDiploma?.id === item.id && (
                    <small className="career-diploma-latest">Diplôme le plus récent par date d’obtention</small>
                  )}
                  <p>{item.niveau || 'Niveau non renseigné'} · {item.etablissement || 'Établissement non renseigné'}</p>
                  {item.mention && <small>Mention : {item.mention}</small>}
                  {item.domaine && <small>Spécialité : {item.domaine}</small>}
                  {item.observation && <small>{item.observation}</small>}
                  <PieceScanneeLinks cibleType="DIPLOME" cibleId={item.id} />
                </article>
              ))}
            </div>
          )}
            </>
          )}
        </section>
      </div>
      </div>

      {dossierPieces && (
        <DossierPieces
          employeId={Number(id)}
          agentNom={[formatName(agent), agent?.matricule].filter(Boolean).join(' · ')}
          operation={dossierPieces.operation}
          dateEffet={String(dossierPieces.dateEffet).slice(0, 10)}
          onClose={() => setDossierPieces(null)}
          onChange={piecesIncompletes.recharger}
        />
      )}

      {dialog && (
        <div className="fenetre-fond" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeDialog();
        }}>
          <section
            ref={dialogRef}
            className="fenetre career-dialog is-moyenne"
            role="dialog"
            aria-modal="true"
            aria-labelledby="career-dialog-title"
            tabIndex="-1"
          >
            <header className="fenetre-tete">
              <div>
                <p className="rf-eyebrow">
                  {dialog === 'mutation' ? 'Mutation'
                      : dialog === 'diploma' ? 'Diplôme'
                        : dialog === 'reclassement' ? 'Reclassement'
                          : 'Avancement d’échelon'}
                </p>
                <h2 id="career-dialog-title">{dialog === 'mutation' ? 'Muter l’agent'
                    : dialog === 'diploma' ? 'Ajouter un diplôme'
                    : dialog === 'reclassement' ? 'Préparer le reclassement'
                      : 'Vérifier l’avancement d’échelon'}</h2>
                <div className="fenetre-detail">{[formatName(agent), agent.matricule].filter(Boolean).join(' · ')}</div>
              </div>
              <button type="button" className="fenetre-fermer" aria-label="Fermer" onClick={closeDialog}><X size={18} /></button>
            </header>

            {dialog === 'mutation' && (
              <form className="career-form" onSubmit={handleAssignmentSave}>
                <div className="fenetre-corps">
                <p className="career-form-note">
                  Choisissez le service et un poste qui lui appartient.
                </p>
                {avertissementCompteMutation(agent, assignmentForm.serviceId) && (
                  <p className="compte-avertissement" role="alert">
                    {avertissementCompteMutation(agent, assignmentForm.serviceId)}
                  </p>
                )}
                {assignmentOptionsLoading && !assignmentServices.length
                  ? <p>Chargement des services…</p>
                  : (
                    <div className="career-form-grid">
                      <label className="wide">Service de destination
                        <select
                          required
                          value={assignmentForm.serviceId}
                          onChange={handleAssignmentServiceChange}
                          disabled={saving || assignmentOptionsLoading}
                        >
                          <option value="">Sélectionner un service</option>
                          {assignmentServices.map((service) => (
                            <option key={service.id} value={service.id}>{service.nom}</option>
                          ))}
                        </select>
                      </label>
                      {choixDivision.avecDivisions && (
                        <label className="wide">Division de destination
                          <select
                            required
                            value={choixDivision.division}
                            onChange={(event) => choixDivision.choisirDivision(event.target.value)}
                            disabled={saving || assignmentOptionsLoading}
                          >
                            <option value="">Sélectionner une division</option>
                            {choixDivision.divisions.map((option) => (
                              <option key={option.valeur} value={option.valeur}>{libelleDivision(option)}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="wide">Poste de destination
                        <select
                          required
                          value={assignmentForm.posteId}
                          onChange={(event) => setAssignmentForm((current) => ({
                            ...current,
                            posteId: event.target.value,
                          }))}
                          disabled={saving || assignmentOptionsLoading || !assignmentForm.serviceId
                            || (choixDivision.avecDivisions && !choixDivision.division)}
                        >
                          <option value="">
                            {!assignmentForm.serviceId
                              ? 'Choisissez d’abord un service'
                              : assignmentOptionsLoading
                                ? 'Chargement des postes…'
                                : choixDivision.avecDivisions && !choixDivision.division
                                  ? 'Choisissez d’abord une division'
                                  : 'Sélectionner un poste'}
                          </option>
                          {trierPostes(choixDivision.avecDivisions ? choixDivision.postesDeLaDivision : assignmentPostes).map((poste) => (
                            <option key={poste.id} value={poste.id} disabled={poste.libres === 0 || posteReserve(poste, agent.peut_diriger)}>
                              {libellePoste(poste)}
                              {posteReserve(poste, agent.peut_diriger) ? ` — poste de chef, pas pour un agent ${String(agent.type_emploi || '').toLowerCase()}` : ''}
                            </option>
                          ))}
                        </select>
                      </label>
                      {descenteMutation && <p className="compte-avertissement" role="alert">{descenteMutation}</p>}
                      <label>Date d’effet
                        <input
                          type="date"
                          required
                          min={todayInputValue()}
                          value={assignmentForm.dateEffet}
                          onChange={(event) => setAssignmentForm((current) => ({
                            ...current,
                            dateEffet: event.target.value,
                          }))}
                          disabled={saving}
                        />
                      </label>
                      <label className="wide">Observation (facultative)
                        <textarea
                          rows="3"
                          maxLength="2000"
                          value={assignmentForm.observation}
                          onChange={(event) => setAssignmentForm((current) => ({
                            ...current,
                            observation: event.target.value,
                          }))}
                          disabled={saving}
                        />
                      </label>
                    </div>
                  )}
                {formError && <p className="career-inline-error" role="alert">{formError}</p>}
                <SignataireChamp value={acte.signataire} onChange={(signataire) => setActe({ signataire })} disabled={saving} />
                <PiecesOperation
                  pieces={piecesOperation.pieces}
                  choix={piecesOperation.choix}
                  onChange={piecesOperation.setChoix}
                  manquantes={piecesOperation.manquantes}
                  disabled={saving}
                />
                </div>
                <div className="fenetre-pied">
                  <button type="button" className="rf-btn rf-btn-ghost" onClick={closeDialog} disabled={saving}>Annuler</button>
                  <button type="submit" className="rf-btn rf-btn-primary" disabled={saving || assignmentOptionsLoading || !assignmentServices.length}>
                    {saving ? 'Mutation…' : 'Muter l’agent'}
                  </button>
                </div>
              </form>
            )}

            {dialog === 'diploma' && (
              <form className="career-form" onSubmit={handleDiplomaSave}>
                <div className="fenetre-corps">
                {diplomaPrefilled.length > 0 && (
                  <p className="bandy-prefill-notice" role="status">
                    Champs préremplis par Band’IAkam d’après la pièce : vérifiez-les avant d’enregistrer.
                    {diplomaScan && ` La pièce « ${diplomaScan.name} » sera jointe au diplôme.`}
                  </p>
                )}
                {catalogueLoading ? <p>Chargement du catalogue…</p> : (
                  <div className="career-form-grid">
                    <label className={prefillClass('wide', 'niveauId', diplomaPrefilled)}>Niveau
                      <select name="niveauId" required value={diplomaForm.niveauId} onChange={handleDiplomaLevelChange}>
                        <option value="">Sélectionner un niveau</option>
                        {diplomaOptions.niveaux.map((item) => (
                          <option value={item.id} key={item.id}>{diplomaOptionLabel(item)}</option>
                        ))}
                      </select>
                    </label>
                    {!diplomaOptions.niveaux.length && (
                      <p className="wide career-form-note">Aucun niveau avec une offre active n’est disponible.</p>
                    )}
                    <label className={prefillClass('wide', 'domaineId', diplomaPrefilled)}>Domaine
                      <select name="domaineId" required value={diplomaForm.domaineId} onChange={handleDiplomaDomainChange} disabled={!diplomaForm.niveauId || diplomaOptionsLoading}>
                        <option value="">Sélectionner un domaine</option>
                        {diplomaOptions.domaines.map((item) => (
                          <option value={item.id} key={item.id}>{diplomaOptionLabel(item)}</option>
                        ))}
                      </select>
                    </label>
                    <label className={prefillClass('wide', 'etablissementId', diplomaPrefilled)}>Établissement de délivrance
                      <select name="etablissementId" required value={diplomaForm.etablissementId} onChange={handleFieldChange(setDiplomaForm)} disabled={!diplomaForm.domaineId || diplomaOptionsLoading}>
                        <option value="">Sélectionner un établissement</option>
                        {diplomaOptions.etablissements.map((item) => (
                          <option value={item.id} key={item.id}>{diplomaOptionLabel(item)}</option>
                        ))}
                      </select>
                    </label>
                    <label className={prefillClass('', 'dateObtention', diplomaPrefilled)}>Date d’obtention
                      <input name="dateObtention" type="date" min={dateInputValue(agent.date_naissance) || undefined} max={todayInputValue()} required value={diplomaForm.dateObtention} onChange={handleFieldChange(setDiplomaForm)} />
                    </label>
                    <label className={prefillClass('', 'mentionId', diplomaPrefilled)}>Mention
                      <select name="mentionId" value={diplomaForm.mentionId} onChange={handleFieldChange(setDiplomaForm)}>
                        <option value="">Aucune mention</option>
                        {diplomaOptions.mentions.map((item) => (
                          <option value={item.id} key={item.id}>{diplomaOptionLabel(item)}</option>
                        ))}
                      </select>
                    </label>
                    <label className={prefillClass('wide', 'observation', diplomaPrefilled)}>Observation
                      <textarea name="observation" maxLength="2000" rows="2" value={diplomaForm.observation} onChange={handleFieldChange(setDiplomaForm)} />
                    </label>
                    <div className="wide">
                      <p className="career-form-note">Établissement absent de la liste ? Soumettez-le pour validation.</p>
                      <div className="career-form-grid">
                        <label>Nom de l’établissement
                          <input value={establishmentRequest.nom} maxLength="255" onChange={(event) => setEstablishmentRequest((current) => ({ ...current, nom: event.target.value }))} />
                        </label>
                        <label>Ville
                          <VilleField
                            id="career-establishment-ville"
                            value={establishmentRequest.ville}
                            onChange={(event) => setEstablishmentRequest((current) => ({
                              ...current,
                              ville: event.target.value,
                            }))}
                            disabled={requestingEstablishment}
                          />
                        </label>
                      </div>
                      <button type="button" className="rf-btn rf-btn-ghost" onClick={handleEstablishmentRequest} disabled={requestingEstablishment || !establishmentRequest.nom.trim() || !establishmentRequest.ville.trim()}>
                        {requestingEstablishment ? 'Envoi…' : 'Proposer cet établissement'}
                      </button>
                      {establishmentRequestMessage && <p className="career-form-note" role="status">{establishmentRequestMessage}</p>}
                    </div>
                  </div>
                )}
                {formError && <p className="career-inline-error" role="alert">{formError}</p>}
                <p className="career-form-note">L’ajout du diplôme n’entraîne aucun reclassement automatique.</p>
                </div>
                <div className="fenetre-pied">
                  <button type="button" className="rf-btn rf-btn-ghost" onClick={closeDialog} disabled={saving}>Annuler</button>
                  <button type="submit" className="rf-btn rf-btn-primary" disabled={saving || catalogueLoading || !diplomaOptions.niveaux.length}>
                    {saving ? 'Enregistrement…' : 'Enregistrer le diplôme'}
                  </button>
                </div>
              </form>
            )}

            {(dialog === 'reclassement' || dialog === 'avancement') && (
              <form className="career-form" onSubmit={handleCareerConfirmation}>
                <div className="fenetre-corps">
                {proposalLoading ? <p>Vérification des données de carrière et du diplôme de référence…</p> : proposal && (
                  <>
                    {dialog === 'reclassement' ? (
                      <>
                        <div className="career-proposal-block">
                          <h3>Diplôme retenu selon l’ordre académique configuré</h3>
                          {proposal.diplomeRetenu ? (
                            <p><strong>{proposal.diplomeRetenu.intitule}</strong> · {proposal.diplomeRetenu.niveau} · ordre académique {proposal.diplomeRetenu.ordreAcademique ?? 'non renseigné'} · obtenu le {formatDate(proposal.diplomeRetenu.dateObtention)}</p>
                          ) : <p>Aucun diplôme ne peut être retenu de manière fiable.</p>}
                        </div>
                        <div className="career-proposal-block">
                          <h3>Diplôme le plus récent par date d’obtention</h3>
                          {latestDiploma ? (
                            <p><strong>{latestDiploma.intitule}</strong> · {latestDiploma.niveau || 'Niveau non renseigné'} · obtenu le {formatDate(latestDiploma.date_obtention)}</p>
                          ) : (
                            <p>{diplomasError
                              ? 'L’historique des diplômes n’a pas pu être chargé pour identifier le plus récent.'
                              : 'Aucun diplôme daté n’est disponible dans l’historique.'}</p>
                          )}
                          <p className="career-form-note">Le diplôme le plus récent n’est pas nécessairement celui retenu pour le reclassement.</p>
                        </div>
                        <div className="career-proposal-comparison">
                          <div><h3>Situation actuelle</h3><p>Catégorie {proposal.situationActuelle?.categorieCode || '—'} · {proposal.situationActuelle?.corpsLibelle || agent.corps_libelle || agent.corps || 'Corps non renseigné'}</p>
                            {proposal.situationActuelle?.gradeCode && <p>{gradeLabel(proposal.situationActuelle.gradeLibelle, proposal.situationActuelle.gradeCode)} · {indiceLabel(proposal.situationActuelle.indice)}</p>}
                          </div>
                          <div><h3>Situation proposée</h3><p>Catégorie {proposal.situationProposee?.categorieCode || '—'} · {proposal.situationProposee?.corpsLibelle || 'Corps inconnu'}</p>
                            {proposal.situationProposee?.gradeCode && <p>{gradeLabel(proposal.situationProposee.gradeLibelle, proposal.situationProposee.gradeCode)} · {indiceLabel(proposal.situationProposee.indice)}</p>}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="career-proposal-comparison">
                          <div><h3>Échelon actuel</h3><p>{proposal.situationActuelle?.classeLibelle || '—'} · échelon {proposal.situationActuelle?.echelonOrdre ?? '—'} depuis le {formatDate(proposal.situationActuelle?.dateDebut)}</p></div>
                          <div><h3>Grade suivant</h3><p>{proposal.echelonSuivant ? `${proposal.echelonSuivant.classeLibelle} · échelon ${proposal.echelonSuivant.echelonOrdre}` : 'Aucun grade suivant dans ce parcours.'}</p></div>
                        </div>
                        <p className="career-proposal-summary">Ancienneté : {formatMonths(proposal.moisEcoules)}. Condition : {proposal.dureeMinMois == null ? 'durée minimale non renseignée' : `${proposal.dureeMinMois} mois`}.</p>
                      </>
                    )}
                    {avancementProgrammable(dialog, proposal) ? (
                      <div className="career-condition satisfied">
                        <CalendarClock size={18} />
                        <strong>Programmable : ancienneté atteinte le {formatDate(proposal.possibleLe)}</strong>
                      </div>
                    ) : (
                    <div className={`career-condition ${proposal.eligible === true || proposal.resultCode === 'ALREADY_CLASSIFIED' ? 'satisfied' : 'not-satisfied'}`}>
                      {proposal.eligible === true || proposal.resultCode === 'ALREADY_CLASSIFIED' ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                      <strong>{proposal.resultCode === 'ALREADY_CLASSIFIED'
                        ? 'Aucun reclassement nécessaire'
                        : proposal.eligible === true
                          ? dialog === 'reclassement'
                            ? 'Catégorie et corps déterminés'
                            : 'Conditions remplies'
                          : 'Confirmation bloquée'}</strong>
                    </div>
                    )}
                    {proposal.resultCode === 'ALREADY_CLASSIFIED' && proposal.motifs?.[0] && (
                      <p className="career-proposal-summary">{proposal.motifs[0]}</p>
                    )}
                    {proposal.eligible !== true && proposal.resultCode !== 'ALREADY_CLASSIFIED' && !avancementProgrammable(dialog, proposal) && (
                      <ul className="career-blocking-reasons">
                        {(proposal.motifs || []).length > 0
                          ? proposal.motifs.map((reason) => <li key={reason}>{reason}</li>)
                          : <li>Les conditions ne sont pas toutes remplies.</li>}
                      </ul>
                    )}
                    {proposal.eligible === true && !hasRequiredProposalData(dialog, proposal) && (
                      <p className="career-inline-error" role="alert">
                        La réponse ne contient pas toutes les informations nécessaires. La confirmation est désactivée.
                      </p>
                    )}
                    {hasRequiredProposalData(dialog, proposal) && (proposal.eligible !== false || avancementProgrammable(dialog, proposal)) && (
                      <>
                        <label className="career-effect-date">Date d’effet
                          <input type="date" min={premiereDateEffet(dialog, proposal)} required value={effectDate} onChange={(event) => setEffectDate(event.target.value)} />
                          <small>Aujourd’hui : appliquée tout de suite. Date à venir : programmée, appliquée automatiquement ce jour-là, avec un rappel un mois puis une semaine avant.</small>
                        </label>
                        <SignataireChamp value={acte.signataire} onChange={(signataire) => setActe({ signataire })} disabled={saving} />
                        <PiecesOperation
                          pieces={piecesOperation.pieces}
                          choix={piecesOperation.choix}
                          onChange={piecesOperation.setChoix}
                          manquantes={piecesOperation.manquantes}
                          disabled={saving}
                        />
                      </>
                    )}
                  </>
                )}
                {formError && <p className="career-inline-error" role="alert">{formError}</p>}
                </div>
                <div className="fenetre-pied">
                  <button type="button" className="rf-btn rf-btn-ghost" onClick={closeDialog} disabled={saving}>Fermer</button>
                  {hasRequiredProposalData(dialog, proposal) && (
                    <button type="submit" className="rf-btn rf-btn-primary" disabled={saving || proposalLoading}>
                      <CheckCircle2 size={16} />{saving ? 'Confirmation…' : 'Confirmer l’opération'}
                    </button>
                  )}
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
