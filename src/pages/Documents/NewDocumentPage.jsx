import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarClock, Check, Save } from 'lucide-react';
import PersonPhoto from '../../components/agents/PersonPhoto';
import { classeTypeEmploi } from '../../utils/typeEmploi';
import { getEmployeeInitials, getEmployeePhotoUrl } from '../../utils/employee';
import { useLocation, useNavigate } from 'react-router-dom';
import Fenetre from '../../components/ui/Fenetre';
import { applyPrefill, prefillClass, readPrefill } from '../../utils/bandyPrefill';
import DocumentPdfPreview from './DocumentPdfPreview';
import { canOpenPdf } from '../../utils/documentPdf';

import { getAgents } from '../../api/agents';
import { estParti } from '../../utils/presenceAgent';
import { getDirections } from '../../api/directions';
import {
  createDocumentRequest,
  getDestinataires,
  getDocumentTypes,
} from '../../api/documents';
import Combobox from '../../components/ui/Combobox';
import useValidationImmediate from '../../hooks/useValidationImmediate';
import { getPostesByService } from '../../api/postes';
import { libelleDivision, libellePoste, placePourAgent, posteReserve, trierPostes } from '../../utils/postes';
import useDivisionPoste from '../../hooks/useDivisionPoste';
import useAvertissementMutation from '../../hooks/useAvertissementMutation';
import { getServices } from '../../api/services';
import {
  getAvancementProposal, getConges, getPremierJourConge, getReclassementProposal, getRetraiteAnalyse, getTitularisation,
} from '../../api/carrieres';
import { formatJour, formatJours, joursConge } from '../../utils/documentCycle';
import { avertissementCompteDepart, avertissementCompteMutation } from '../../utils/compteAgent';

/** La fonction à laquelle ce type de demande s'adresse par défaut (réglée dans l'administration). */
function destinataireParDefaut(types, typeId) {
  return types.find((type) => String(type.id) === String(typeId))?.destinataireFonction || '';
}

function todayInputValue() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

/**
 * La demande telle qu'elle part au serveur : la même pour la création et
 * pour l'aperçu PDF, qui montre donc exactement ce qui serait créé.
 */
function documentRequest(formData, type) {
  const motif = formData.motif.trim();
  const donnees = type?.code === 'CONGE'
    ? { dateDebut: formData.dateDebut, dateFin: formData.dateFin, motif: motif || null }
    : type?.code === 'AVANCEMENT'
      ? { motif: motif || null, dateEffetSouhaitee: formData.dateEffetSouhaitee || null }
      : type?.code === 'RETRAITE'
        ? { dateDepartSouhaitee: formData.dateDepartSouhaitee || null, motif: motif || null }
      : type?.code === 'TITULARISATION' || type?.code === 'RECLASSEMENT'
        ? {
            dateEffetSouhaitee: formData.dateEffetSouhaitee || null,
            motif: motif || null,
          }
      : type?.code === 'MUTATION'
        ? {
            directionSouhaiteeId: formData.directionSouhaiteeId ? Number(formData.directionSouhaiteeId) : null,
            serviceSouhaiteId: formData.serviceSouhaiteId ? Number(formData.serviceSouhaiteId) : null,
            posteSouhaiteId: formData.posteSouhaiteId ? Number(formData.posteSouhaiteId) : null,
            dateEffetSouhaitee: formData.dateEffetSouhaitee || null,
            motif,
          }
        : {};
  return {
    typeDocumentId: Number(formData.typeDocumentId),
    employeId: Number(formData.employeId),
    destinataire: formData.destinataire.trim(),
    donnees,
  };
}

/** « Demande de mutation » : le dernier mot en vert, comme les autres titres. */
function titreDemande(libelle) {
  const mots = String(libelle || 'Nouveau document').split(' ');
  const dernier = mots.pop();
  return <>{mots.join(' ')} <span>{dernier}</span></>;
}

/** Une demande ouverte depuis l'analyse de carrière d'un agent : type et agent fixés. */
function readDemandeCarriere(locationState) {
  const demande = locationState?.demandeCarriere;
  return demande && demande.typeCode && demande.employeId ? demande : null;
}

/** Le jour suivant une date AAAA-MM-JJ. */
function lendemain(date) {
  const jour = new Date(`${String(date).slice(0, 10)}T00:00:00Z`);
  jour.setUTCDate(jour.getUTCDate() + 1);
  return jour.toISOString().slice(0, 10);
}

/**
 * Une nouvelle demande, en trois étapes : type et agent, saisie, récapitulatif.
 * Page (adresse /documents/nouveau, où Band'IAkam envoie ses formulaires préremplis)
 * ou fenêtre (enFenetre) ouverte depuis une autre page, qu'on ne quitte pas.
 * etat : ce que la page reçoit par l'adresse (demandeCarriere, bandyPrefill).
 * onCreee(resultat) : la demande vient d'être créée (fenêtre seulement).
 */
export default function NewDocumentPage({ enFenetre = false, etat = null, onClose, onCreee }) {
  const navigate = useNavigate();
  const [types, setTypes] = useState([]);
  const [destinataires, setDestinataires] = useState([]);
  const [agents, setAgents] = useState([]);
  const [directions, setDirections] = useState([]);
  const [services, setServices] = useState([]);
  const [postes, setPostes] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [loadingPostes, setLoadingPostes] = useState(false);
  const [mutationOptionsError, setMutationOptionsError] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retraite, setRetraite] = useState(null);
  const [soldeConge, setSoldeConge] = useState(null);
  const [titularisation, setTitularisation] = useState(null);
  // Le reclassement proposé selon le diplôme le plus élevé : { employeId, proposition } ou { employeId, erreur }.
  const [reclassement, setReclassement] = useState(null);
  // Le premier jour où l'avancement est possible : { employeId, jour }.
  const [avancement, setAvancement] = useState(null);
  // Le premier jour où le solde couvre la durée demandée : { cle, jour }.
  const [congePossible, setCongePossible] = useState(null);
  const location = useLocation();
  const etatRecu = enFenetre ? etat : location.state;
  const [demandeCarriere] = useState(() => readDemandeCarriere(etatRecu));
  // 1 : type et agent, 2 : saisie, 3 : récapitulatif. Une demande préparée ailleurs commence à la saisie.
  const [etape, setEtape] = useState(demandeCarriere ? 2 : 1);
  // Tâche préparée par Bandy : les champs proposés remplissent le formulaire
  // vide dès son ouverture et restent surlignés ; rien n'est créé avant
  // « Enregistrer ».
  const [proposition] = useState(() => applyPrefill({
    typeDocumentId: '',
    employeId: '',
    destinataire: '',
    dateDebut: '',
    dateFin: '',
    motif: '',
    directionSouhaiteeId: '',
    serviceSouhaiteId: '',
    posteSouhaiteId: '',
    dateEffetSouhaitee: '',
    dateDepartSouhaitee: '',
  }, readPrefill(etatRecu)));
  const prefilled = proposition.changed;
  const [formData, setFormData] = useState(proposition.form);
  // La division ne fait que filtrer les postes : c'est le poste choisi qui la donne.
  const choixDivision = useDivisionPoste(
    postes, formData.posteSouhaiteId,
    (posteSouhaiteId) => setFormData((current) => ({ ...current, posteSouhaiteId })),
  );

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      try {
        const [documentTypes, employees, postesDecision] = await Promise.all([
          getDocumentTypes(),
          getAgents(),
          // Les suggestions du destinataire : sans elles, le champ reste libre.
          getDestinataires().catch(() => []),
        ]);

        if (cancelled) return;

        setTypes(documentTypes);
        setAgents(employees);
        setDestinataires(postesDecision);
        const typeCarriere = demandeCarriere
          ? documentTypes.find((type) => type.code === demandeCarriere.typeCode)
          : null;
        setFormData((current) => {
          const typeDocumentId = typeCarriere
            ? String(typeCarriere.id)
            : current.typeDocumentId || String(documentTypes[0]?.id || '');
          return {
            ...current,
            typeDocumentId,
            employeId: demandeCarriere ? String(demandeCarriere.employeId) : current.employeId,
            // Un destinataire déjà proposé (Band'IAkam) est gardé ; sinon, celui du type.
            destinataire: current.destinataire || destinataireParDefaut(documentTypes, typeDocumentId),
          };
        });
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError(
            err?.message ||
              'Impossible de charger les types de document et les agents.'
          );
        }
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    }

    loadOptions();
    return () => {
      cancelled = true;
    };
  }, [demandeCarriere]);

  const selectedType = useMemo(
    () => types.find((type) => String(type.id) === formData.typeDocumentId),
    [formData.typeDocumentId, types]
  );
  const isLeaveRequest = selectedType?.code === 'CONGE';
  const isAdvancementRequest = selectedType?.code === 'AVANCEMENT';
  const isMutationRequest = selectedType?.code === 'MUTATION';
  const isRetirementRequest = selectedType?.code === 'RETRAITE';
  const isTitularisationRequest = selectedType?.code === 'TITULARISATION';
  const isReclassementRequest = selectedType?.code === 'RECLASSEMENT';
  const selectedAgent = agents.find(
    (agent) => String(agent.id) === formData.employeId
  );
  // L'agent descendrait-il de niveau sur le poste souhaité ? L'API le dit avant la création.
  const descenteMutation = useAvertissementMutation(isMutationRequest ? formData.employeId : null, formData.posteSouhaiteId);
  // Une affectation, c'est un poste : une mutation sans poste ne changerait rien.
  const posteObligatoire = isMutationRequest;
  const aVenir = isAdvancementRequest || isMutationRequest || isTitularisationRequest || isReclassementRequest;
  // Mutation vers un poste complet dont un titulaire part : pas avant son départ.
  const posteVise = isMutationRequest ? postes.find((poste) => String(poste.id) === formData.posteSouhaiteId) : null;
  const placeVisee = posteVise ? placePourAgent(posteVise, formData.employeId) : null;
  // Chaque champ est vérifié dès qu'on le quitte ; les mêmes messages bloquent l'enregistrement.
  // Une demande à la suite d'une autre : sa date doit venir après celle de l'autre.
  const suite = demandeCarriere?.suite || null;
  const premierJour = suite ? lendemain(suite.apres) : isAdvancementRequest
    ? (String(avancement?.employeId) === formData.employeId ? avancement?.jour : null)
    : isMutationRequest ? placeVisee?.le || null
    : isTitularisationRequest && titularisation && !titularisation.possible ? titularisation.programmable?.des || null : null;
  const regles = {
    destinataire: (v) => (v.destinataire.trim() ? '' : 'Le destinataire du document est obligatoire.'),
    dateDebut: (v) => (isLeaveRequest && !v.dateDebut ? 'La date de début du congé est obligatoire.' : ''),
    dateFin: (v) => {
      if (!isLeaveRequest) return '';
      if (!v.dateFin) return 'La date de fin du congé est obligatoire.';
      return v.dateDebut && v.dateFin < v.dateDebut ? 'La date de fin ne peut pas précéder la date de début.' : '';
    },
    dateEffetSouhaitee: (v) => {
      if (!aVenir) return '';
      if (!v.dateEffetSouhaitee) return 'La date d’effet est obligatoire : la demande prendra effet ce jour-là.';
      if (v.dateEffetSouhaitee < todayInputValue()) {
        return 'La date d’effet ne peut pas être passée : une demande vise l’avenir.';
      }
      if (!premierJour || v.dateEffetSouhaitee >= premierJour) return '';
      if (suite) return `Choisissez une date après le ${formatJour(suite.apres)}.`;
      return isMutationRequest
        ? `Le poste se libère le ${formatJour(premierJour)} : choisissez ce jour ou un jour suivant.`
        : `Les conditions seront remplies le ${formatJour(premierJour)} : choisissez ce jour ou un jour suivant.`;
    },
    dateDepartSouhaitee: (v) => (isRetirementRequest
      && (!v.dateDepartSouhaitee || v.dateDepartSouhaitee < todayInputValue())
      ? 'Indiquez une date de départ à venir.' : ''),
    posteSouhaiteId: (v) => (posteObligatoire && !v.posteSouhaiteId
      ? 'Choisissez le poste souhaité.' : ''),
    motif: (v) => (isMutationRequest && !v.motif.trim() ? 'Le motif de la mutation est obligatoire.' : ''),
  };
  const { erreur, verifier, champProps } = useValidationImmediate(formData, regles);
  const aide = (champ) => (erreur(champ)
    ? <small id={`${champ}-erreur`} className="rf-field-error">{erreur(champ)}</small>
    : null);
  const filteredServices = formData.directionSouhaiteeId
    ? services.filter(
        (service) =>
          String(service.direction_id) === formData.directionSouhaiteeId
      )
    : services;

  useEffect(() => {
    if (!isMutationRequest) return undefined;

    let cancelled = false;

    Promise.all([getDirections(), getServices()])
      .then(([directionRows, serviceRows]) => {
        if (cancelled) return;
        setDirections(directionRows);
        setServices(serviceRows);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          setMutationOptionsError(
            err?.message ||
              'Impossible de charger les référentiels de mutation.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isMutationRequest]);

  useEffect(() => {
    if (!isMutationRequest || !formData.serviceSouhaiteId) {
      return undefined;
    }

    let cancelled = false;

    getPostesByService(formData.serviceSouhaiteId)
      .then((posteRows) => {
        if (!cancelled) setPostes(posteRows);
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          setMutationOptionsError(
            err?.message || 'Impossible de charger les postes du service.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPostes(false);
      });

    return () => {
      cancelled = true;
    };
  }, [formData.serviceSouhaiteId, isMutationRequest]);

  // Une demande à la suite : la date proposée est le lendemain de l'autre demande.
  useEffect(() => {
    if (suite) proposerDate('dateEffetSouhaitee', lendemain(suite.apres));
  }, [suite]);

  /** Remplit une date encore vide avec le premier jour possible (aujourd'hui au plus tôt). */
  function proposerDate(champ, date) {
    if (!date) return;
    const jour = String(date).slice(0, 10);
    const premier = jour < todayInputValue() ? todayInputValue() : jour;
    setFormData((current) => (current[champ] ? current : { ...current, [champ]: premier }));
  }

  useEffect(() => {
    if (!isRetirementRequest || !formData.employeId) return undefined;
    let cancelled = false;
    getRetraiteAnalyse(formData.employeId)
      .then((result) => {
        if (cancelled) return;
        setRetraite(result);
        if (result?.datePossible && !result.dateRetraite) proposerDate('dateDepartSouhaitee', result.datePossible);
      })
      .catch(() => { if (!cancelled) setRetraite(null); });
    return () => { cancelled = true; };
  }, [formData.employeId, isRetirementRequest]);

  // Titularisation : les grades de fonctionnaire de l'agent, le proposé d'abord choisi.
  useEffect(() => {
    if (!isTitularisationRequest || !formData.employeId) return undefined;
    let cancelled = false;
    getTitularisation(formData.employeId)
      .then((result) => {
        if (cancelled) return;
        setTitularisation(result);
        proposerDate('dateEffetSouhaitee', result?.possible ? todayInputValue() : result?.programmable?.des);
      })
      .catch(() => { if (!cancelled) setTitularisation(null); });
    return () => { cancelled = true; };
  }, [formData.employeId, isTitularisationRequest]);

  // Reclassement : la catégorie que donne le diplôme le plus élevé ; effet proposé dès aujourd'hui.
  useEffect(() => {
    if (!isReclassementRequest || !formData.employeId) return undefined;
    let cancelled = false;
    const { employeId } = formData;
    getReclassementProposal(employeId)
      .then((proposition) => {
        if (cancelled) return;
        setReclassement({ employeId, proposition });
        if (proposition?.eligible) proposerDate('dateEffetSouhaitee', todayInputValue());
      })
      .catch((err) => { if (!cancelled) setReclassement({ employeId, erreur: err?.message || '' }); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.employeId, isReclassementRequest]);

  // Avancement : la date d'effet proposée est le premier jour où l'ancienneté est atteinte.
  useEffect(() => {
    if (!isAdvancementRequest || !formData.employeId) return undefined;
    let cancelled = false;
    const { employeId } = formData;
    getAvancementProposal(employeId)
      .then((result) => {
        if (cancelled || !result?.possibleLe) return;
        const jour = String(result.possibleLe).slice(0, 10);
        setAvancement({ employeId, jour });
        proposerDate('dateEffetSouhaitee', jour);
      })
      .catch(() => {});
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formData.employeId, isAdvancementRequest]);

  // Congé trop long pour le solde : le premier jour où la même durée devient possible.
  const joursDemandes = isLeaveRequest ? joursConge(formData.dateDebut, formData.dateFin) : null;
  const congeRefuse = Boolean(joursDemandes && soldeConge
    && (Number(soldeConge.solde) < joursDemandes || formData.dateDebut.slice(0, 4) !== formData.dateFin.slice(0, 4)));
  const cleConge = `${formData.employeId}:${joursDemandes}`;
  useEffect(() => {
    if (!congeRefuse || !formData.employeId) return undefined;
    let cancelled = false;
    getPremierJourConge(formData.employeId, joursDemandes)
      .then((jour) => { if (!cancelled) setCongePossible({ cle: cleConge, jour }); })
      .catch(() => { if (!cancelled) setCongePossible(null); });
    return () => { cancelled = true; };
  }, [congeRefuse, cleConge, formData.employeId, joursDemandes]);

  function choisirPremierConge(jour) {
    const fin = new Date(`${jour}T00:00:00Z`);
    fin.setUTCDate(fin.getUTCDate() + joursDemandes - 1);
    setFormData((current) => ({ ...current, dateDebut: jour, dateFin: fin.toISOString().slice(0, 10) }));
  }

  // Congé : le solde au premier jour demandé, recalculé à chaque changement.
  useEffect(() => {
    if (!isLeaveRequest || !formData.employeId || !formData.dateDebut) return undefined;
    let cancelled = false;
    getConges(formData.employeId, formData.dateDebut)
      .then((result) => { if (!cancelled) setSoldeConge(result); })
      .catch(() => { if (!cancelled) setSoldeConge(null); });
    return () => { cancelled = true; };
  }, [formData.employeId, formData.dateDebut, isLeaveRequest]);

  function handleChange(event) {
    const { name, value } = event.target;
    setFormData((current) => {
      const suivant = { ...current, [name]: value };
      // Un autre agent ou un autre type a son propre premier jour possible.
      if (name === 'employeId' || name === 'typeDocumentId') {
        suivant.dateEffetSouhaitee = '';
        suivant.dateDepartSouhaitee = '';
      }
      // Mutation vers un poste qui se libère : la date d'effet proposée est le jour du départ.
      if (name === 'posteSouhaiteId' && !current.dateEffetSouhaitee) {
        const poste = postes.find((ligne) => String(ligne.id) === value);
        const le = poste ? placePourAgent(poste, current.employeId).le : null;
        if (le) suivant.dateEffetSouhaitee = le;
      }
      // Changer de type change le destinataire proposé, sauf s'il a été choisi à la main.
      if (name === 'typeDocumentId'
        && (!current.destinataire || current.destinataire === destinataireParDefaut(types, current.typeDocumentId))) {
        suivant.destinataire = destinataireParDefaut(types, value);
      }
      return suivant;
    });
    setError('');
    setMutationOptionsError('');
    if (name === 'typeDocumentId') {
      setPostes([]);
      setLoadingPostes(false);
    }
  }

  function handleDirectionChange(event) {
    setFormData((current) => ({
      ...current,
      directionSouhaiteeId: event.target.value,
      serviceSouhaiteId: '',
      posteSouhaiteId: '',
    }));
    setPostes([]);
    setLoadingPostes(false);
    setError('');
    setMutationOptionsError('');
  }

  function handleServiceChange(event) {
    const value = event.target.value;
    const service = services.find(
      (item) => String(item.id) === value
    );
    setFormData((current) => ({
      ...current,
      directionSouhaiteeId: service?.direction_id
        ? String(service.direction_id)
        : current.directionSouhaiteeId,
      serviceSouhaiteId: value,
      posteSouhaiteId: '',
    }));
    setPostes([]);
    setLoadingPostes(Boolean(value));
    setError('');
    setMutationOptionsError('');
  }

  function changerEtape(suivante) {
    setError('');
    setEtape(suivante);
    // Chaque étape commence en haut : de la page, ou de la fenêtre.
    if (enFenetre) document.querySelector('.nouvelle-demande .fenetre-corps')?.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    if (etape === 1 && formData.typeDocumentId && formData.employeId) {
      changerEtape(2);
      return;
    }

    if (!formData.typeDocumentId || !formData.employeId) {
      setError('Sélectionnez un type de document et un agent.');
      return;
    }

    if (!verifier()) {
      const premier = Object.keys(regles).find((champ) => regles[champ](formData));
      document.getElementById(premier)?.focus();
      return;
    }

    if (isMutationRequest) {
      if (!formData.posteSouhaiteId) {
        setError('Choisissez le service et le poste souhaités.');
        return;
      }
    }

    if (etape < 3) {
      changerEtape(3);
      return;
    }

    try {
      setSaving(true);
      const result = await createDocumentRequest(documentRequest(formData, selectedType));
      if (enFenetre) {
        onCreee?.(result);
        return;
      }
      // La liste affiche la nouvelle demande, ouverte avec sa lettre : pas d'écran intermédiaire.
      navigate('/documents', {
        state: { demandeCreee: { id: result?.id, reference: result?.referenceDocument } },
      });
    } catch (err) {
      console.error(err);
      setError(
        err?.message ||
          'Une erreur est survenue lors de la création du document.'
      );
    } finally {
      setSaving(false);
    }
  }

  const hasMotif = isLeaveRequest || isAdvancementRequest || isMutationRequest || isRetirementRequest
    || isTitularisationRequest || isReclassementRequest;
  const hasDetails = isLeaveRequest || isMutationRequest || isAdvancementRequest || isRetirementRequest
    || isTitularisationRequest || isReclassementRequest;
  // Le reclassement n'est pas au choix : la catégorie du diplôme le plus élevé, au même indice.
  const analyseReclassement = String(reclassement?.employeId) === formData.employeId ? reclassement : null;
  const propositionReclassement = analyseReclassement?.proposition;
  const situationReclassement = (situation) => (situation
    ? [situation.categorieCode && `Catégorie ${situation.categorieCode}`, situation.corpsLibelle,
      situation.gradeCode && `${situation.gradeCode}${situation.indice != null ? ` · indice ${situation.indice}` : ''}`]
      .filter(Boolean).join(' · ')
    : '');
  // Le grade de titularisation n'est pas au choix : indice égal, sinon le premier supérieur.
  const gradeTitularisation = titularisation?.suggestion;
  const retraiteApplicable = retraite?.datePossible && formData.dateDepartSouhaitee
    ? (formData.dateDepartSouhaitee < retraite.datePossible ? retraite.datePossible : formData.dateDepartSouhaitee)
    : null;
  const selectedAgentName = selectedAgent
    ? [selectedAgent.prenom, selectedAgent.nom].filter(Boolean).join(' ')
    : '';
  const selectedDirection = directions.find(
    (direction) => String(direction.id) === formData.directionSouhaiteeId
  );
  const selectedService = services.find(
    (service) => String(service.id) === formData.serviceSouhaiteId
  );
  const selectedPoste = postes.find(
    (poste) => String(poste.id) === formData.posteSouhaiteId
  );
  const postesProposes = choixDivision.avecDivisions && choixDivision.division
    ? choixDivision.postesDeLaDivision
    : postes;
  const notFilled = <span className="new-document-empty">Non renseigné</span>;
  const summaryRows = [
    ['Agent', selectedAgentName || notFilled],
    ['Destinataire', formData.destinataire || notFilled],
    ...(isLeaveRequest
      ? [
          ['Date de début', formData.dateDebut ? formatJour(formData.dateDebut) : notFilled],
          ['Date de fin', formData.dateFin ? formatJour(formData.dateFin) : notFilled],
        ]
      : []),
    ...(isMutationRequest
      ? [
          ['Direction souhaitée', selectedDirection?.nom || notFilled],
          ['Service souhaité', selectedService?.nom || notFilled],
          ...(selectedPoste?.division ? [['Division souhaitée', selectedPoste.division]] : []),
          ['Poste souhaité', selectedPoste?.intitule || notFilled],
          ['Date d’effet', formData.dateEffetSouhaitee ? formatJour(formData.dateEffetSouhaitee) : notFilled],
        ]
      : []),
    // À la suite d'une autre demande : le grade de départ n'est pas encore connu ici (voir la lettre).
    ...(suite && (isAdvancementRequest || isTitularisationRequest || isReclassementRequest)
      ? [
          ['Suite de', `Demande ${suite.reference}`],
          ['Date d’effet', formData.dateEffetSouhaitee ? formatJour(formData.dateEffetSouhaitee) : notFilled],
        ]
      : []),
    ...(isAdvancementRequest && !suite
      ? [['Date d’effet', formData.dateEffetSouhaitee ? formatJour(formData.dateEffetSouhaitee) : notFilled]]
      : []),
    ...(isTitularisationRequest && !suite
      ? [
          ['Situation actuelle', titularisation?.situationActuelle?.gradeCode
            ? `${titularisation.typeEmploi} · ${titularisation.situationActuelle.gradeCode} · indice ${titularisation.situationActuelle.indice}`
            : notFilled],
          ['Grade visé', gradeTitularisation
            ? `${gradeTitularisation.code} · indice ${gradeTitularisation.indice}` : notFilled],
          ['Date d’effet', formData.dateEffetSouhaitee ? formatJour(formData.dateEffetSouhaitee) : notFilled],
        ]
      : []),
    ...(isReclassementRequest && !suite
      ? [
          ['Diplôme retenu', propositionReclassement?.diplomeRetenu?.intitule || notFilled],
          ['Situation actuelle', situationReclassement(propositionReclassement?.situationActuelle) || notFilled],
          ['Situation demandée', situationReclassement(propositionReclassement?.situationProposee) || notFilled],
          ['Date d’effet', formData.dateEffetSouhaitee ? formatJour(formData.dateEffetSouhaitee) : notFilled],
        ]
      : []),
    ...(isRetirementRequest
      ? [
          ['Départ souhaité', formData.dateDepartSouhaitee ? formatJour(formData.dateDepartSouhaitee) : notFilled],
          ['Applicable le', retraiteApplicable ? formatJour(retraiteApplicable) : notFilled],
        ]
      : []),
  ];

  const typeSelect = (
    <div className={prefillClass('rf-field', 'typeDocumentId', prefilled)}>
      <label htmlFor="typeDocumentId">Type de document <b>*</b></label>
      <select
        id="typeDocumentId"
        name="typeDocumentId"
        value={formData.typeDocumentId}
        onChange={handleChange}
        disabled={loadingOptions || saving || types.length === 0 || Boolean(demandeCarriere)}
        required
      >
        <option value="">
          {loadingOptions ? 'Chargement des types...' : 'Sélectionner un type'}
        </option>
        {types.map((type) => (
          <option key={type.id} value={type.id}>{type.libelle}</option>
        ))}
      </select>
    </div>
  );

  const motifField = (
    <div className={prefillClass('rf-field new-document-motif', 'motif', prefilled)}>
      <label htmlFor="motif">
        {isMutationRequest ? 'Motif *' : isLeaveRequest ? 'Motif' : 'Motif (facultatif)'}
      </label>
      <textarea
        id="motif"
        {...champProps('motif')}
        name="motif"
        value={formData.motif}
        onChange={handleChange}
        rows={4}
        maxLength={isLeaveRequest ? undefined : 2000}
        disabled={saving}
        required={isMutationRequest}
        placeholder={
          isAdvancementRequest
            ? 'Vous pouvez préciser le motif de la demande.'
            : undefined
        }
      />
      {aide('motif')}
      {!isLeaveRequest && <small>{formData.motif.length}/2000 caractères</small>}
    </div>
  );

  const messages = (
    <>
    {error && <p className="rf-error" role="alert">{error}</p>}
    {isMutationRequest && mutationOptionsError && (
      <p className="rf-error" role="alert">{mutationOptionsError}</p>
    )}

    {prefilled.length > 0 && (
      <p className="bandy-prefill-notice" role="status">
        {demandeCarriere?.origine === 'postes'
          ? 'Les champs surlignés en vert viennent de la Gestion des postes. Vérifiez-les, puis enregistrez : aucune demande n’est créée avant.'
          : 'Band’IAkam a prérempli les champs surlignés en vert. Vérifiez-les, puis enregistrez : aucun document n’est créé avant.'}
      </p>
    )}
    </>
  );
  const champs = (
    <>
      {etape === 1 && (
        <>
          <p className="rf-eyebrow">Type et agent</p>
          <div className="rf-grid">
            {typeSelect}
        <div className={prefillClass('rf-field', 'employeId', prefilled)}>
          <label htmlFor="employeId">Agent concerné <b>*</b></label>
          <select
            id="employeId"
            name="employeId"
            value={formData.employeId}
            onChange={handleChange}
            disabled={loadingOptions || saving || Boolean(demandeCarriere)}
            required
          >
            <option value="">
              {loadingOptions ? 'Chargement des agents...' : 'Sélectionner un agent'}
            </option>
            {/* Un ancien agent n'a plus de demande possible ; celui déjà choisi reste affiché. */}
            {agents.filter((agent) => !estParti(agent) || String(agent.id) === String(formData.employeId)).map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.matricule ? `${agent.matricule} — ` : ''}
                {[agent.prenom, agent.nom].filter(Boolean).join(' ')}
              </option>
            ))}
          </select>
        </div>
          </div>
      {!hasMotif && selectedType && (
        <p className="rf-note new-document-note">
          {selectedType.description ||
            'Aucun champ supplémentaire n’est demandé pour ce type.'}
        </p>
      )}

      {!loadingOptions && types.length === 0 && (
        <p className="rf-note new-document-note">
          Aucun type de document actif n’est proposé pour l’instant.
        </p>
      )}

        </>
      )}

      {etape === 2 && (
        <>
          {selectedAgent && (
            <div className="new-document-agent">
              <span className={`rf-avatar avatar-type ${classeTypeEmploi(selectedAgent.type_emploi)}`}>
                <PersonPhoto src={getEmployeePhotoUrl(selectedAgent.photo)} alt="" initials={getEmployeeInitials(selectedAgent)} />
              </span>
              <span className="tableau-textes">
                <strong>{selectedAgentName} · {selectedAgent.matricule}</strong>
                <small>
                  Situation actuelle : {[selectedAgent.poste || 'Poste non renseigné', selectedAgent.division || selectedAgent.service].filter(Boolean).join(' · ')}
                </small>
              </span>
              {!demandeCarriere && <button type="button" onClick={() => changerEtape(1)}>Changer</button>}
            </div>
          )}

          {hasDetails && <p className="rf-eyebrow">{isMutationRequest ? 'Destination souhaitée'
                  : isTitularisationRequest ? 'Grade de fonctionnaire'
                  : isReclassementRequest ? 'Reclassement'
                  : isAdvancementRequest ? 'Prise d’effet'
                    : isRetirementRequest ? 'Départ' : 'Période'}</p>}
          <div className="rf-grid">
            {isLeaveRequest && (
              <>
                <div className={prefillClass('rf-field', 'dateDebut', prefilled)}>
                  <label htmlFor="dateDebut">Date de début <b>*</b></label>
                  <input
                    id="dateDebut"
                    {...champProps('dateDebut')}
                    name="dateDebut"
                    type="date"
                    value={formData.dateDebut}
                    onChange={handleChange}
                    disabled={saving}
                    required
                  />
                  {aide('dateDebut')}
                </div>
                <div className={prefillClass('rf-field', 'dateFin', prefilled)}>
                  <label htmlFor="dateFin">Date de fin <b>*</b></label>
                  <input
                    id="dateFin"
                    {...champProps('dateFin')}
                    name="dateFin"
                    type="date"
                    value={formData.dateFin}
                    onChange={handleChange}
                    disabled={saving}
                    required
                  />
                  {aide('dateFin')}
                </div>
                {(() => {
                  const jours = joursConge(formData.dateDebut, formData.dateFin);
                  if (!jours || !soldeConge || !formData.employeId) return null;
                  const reste = Number(soldeConge.solde) - jours;
                  const deuxAnnees = formData.dateDebut.slice(0, 4) !== formData.dateFin.slice(0, 4);
                  return (
                    <div className={`new-document-conge${reste < 0 || deuxAnnees ? ' is-insuffisant' : ''}`} role="status">
                      <span><strong>{jours}</strong> jour{jours > 1 ? 's' : ''} demandé{jours > 1 ? 's' : ''}</span>
                      <span>
                        <strong>{formatJours(soldeConge.solde)}</strong> disponibles au {formatJour(formData.dateDebut)}
                      </span>
                      <span>
                        {deuxAnnees
                          ? 'Un congé ne peut pas chevaucher deux années : les droits repartent à zéro au 1er janvier.'
                          : reste < 0
                          ? `Il manque ${formatJours(-reste)} jours à cette date.`
                          : `Reste ${formatJours(reste)} jours après ce congé.`}
                      </span>
                      {congeRefuse && congePossible?.cle === cleConge && (congePossible.jour ? (
                        <button type="button" className="rf-btn rf-btn-sm" onClick={() => choisirPremierConge(congePossible.jour)}>
                          <CalendarClock size={15} aria-hidden="true" />
                          Programmer au {formatJour(congePossible.jour)}, premier jour possible
                        </button>
                      ) : (
                        <span>Cette durée ne sera pas possible d’ici la fin de l’année prochaine : réduisez-la.</span>
                      ))}
                    </div>
                  );
                })()}
              </>
            )}

            {suite && (isAdvancementRequest || isTitularisationRequest || isReclassementRequest) && (
              <p className="new-document-retraite" role="status">
                <span>Le grade de départ sera celui que donnera la demande {suite.reference}. Il est indiqué dans l’aperçu de la lettre.</span>
              </p>
            )}

            {isTitularisationRequest && !suite && (
              titularisation && !titularisation.possible ? (
                <p className="new-document-retraite" role="alert">{titularisation.raison}</p>
              ) : (
                <p className="new-document-retraite" role="status">
                  <strong>
                    Grade de fonctionnaire : {gradeTitularisation
                      ? `${gradeTitularisation.code} — ${gradeTitularisation.libelle}, indice ${gradeTitularisation.indice}`
                      : '…'}
                  </strong>
                  <span>Indice égal à l’indice actuel, sinon le premier indice supérieur.</span>
                </p>
              )
            )}

            {isReclassementRequest && !suite && (
              !analyseReclassement ? (
                <p className="new-document-retraite" role="status"><span>Analyse des diplômes…</span></p>
              ) : propositionReclassement?.eligible ? (
                <p className="new-document-retraite" role="status">
                  <strong>
                    Vers : {situationReclassement(propositionReclassement.situationProposee) || '…'}
                  </strong>
                  <span>
                    Selon le diplôme « {propositionReclassement.diplomeRetenu?.intitule || '—'} ».
                    Depuis : {situationReclassement(propositionReclassement.situationActuelle) || '—'}.
                  </span>
                </p>
              ) : (
                <p className="new-document-retraite" role="alert">
                  {propositionReclassement
                    ? 'Aucun reclassement n’est nécessaire : la situation de l’agent correspond déjà à ses diplômes.'
                    : analyseReclassement.erreur || 'Le reclassement proposé n’a pas pu être calculé.'}
                </p>
              )
            )}

            {(isAdvancementRequest || isMutationRequest || isTitularisationRequest || isReclassementRequest) && (
              <div className={prefillClass('rf-field', 'dateEffetSouhaitee', prefilled)}>
                <label htmlFor="dateEffetSouhaitee">Date d’effet <b>*</b></label>
                <input
                  id="dateEffetSouhaitee"
                  {...champProps('dateEffetSouhaitee')}
                  name="dateEffetSouhaitee"
                  type="date"
                  value={formData.dateEffetSouhaitee}
                  onChange={handleChange}
                  min={premierJour && premierJour > todayInputValue() ? premierJour : todayInputValue()}
                  disabled={saving}
                  required
                />
                {aide('dateEffetSouhaitee')}
                {premierJour && premierJour > todayInputValue() && !erreur('dateEffetSouhaitee') && (
                  <small>
                    {suite
                      ? `Suite de la demande ${suite.reference}, qui prend effet le ${formatJour(suite.apres)}`
                      : isMutationRequest ? `Le poste se libère le ${formatJour(premierJour)}` : `Conditions remplies le ${formatJour(premierJour)}`}.
                    {' '}La demande se prépare dès maintenant et s’applique à sa date.
                  </small>
                )}
              </div>
            )}

            {isRetirementRequest && (
              <>
                <div className={prefillClass('rf-field', 'dateDepartSouhaitee', prefilled)}>
                  <label htmlFor="dateDepartSouhaitee">Départ souhaité <b>*</b></label>
                  <input
                    id="dateDepartSouhaitee"
                    {...champProps('dateDepartSouhaitee')}
                    name="dateDepartSouhaitee"
                    type="date"
                    value={formData.dateDepartSouhaitee}
                    onChange={handleChange}
                    min={retraite?.datePossible > todayInputValue() ? retraite.datePossible : todayInputValue()}
                    disabled={saving}
                    required
                  />
                  {aide('dateDepartSouhaitee')}
                </div>
                {retraite && (
                  <div className="new-document-retraite" role="status">
                    <strong>{retraite.anneesRequises ?? '—'} ans de service exigés</strong>
                    <span>
                      {retraite.dateRetraite
                        ? `Déjà parti à la retraite le ${formatJour(retraite.dateRetraite)}.`
                        : retraite.datePossible
                          ? retraite.possible
                            ? `Atteints depuis le ${formatJour(retraite.datePossible)}.`
                            : `Atteints le ${formatJour(retraite.datePossible)}, dans ${retraite.joursRestants} jours.`
                          : 'Date d’embauche inconnue : la durée de service ne peut pas être calculée.'}
                    </span>
                  </div>
                )}
                {avertissementCompteDepart(selectedAgent) && (
                  <p className="compte-avertissement" role="alert">{avertissementCompteDepart(selectedAgent)}</p>
                )}
              </>
            )}

            {isMutationRequest && (
              <>
                <div className={prefillClass('rf-field', 'directionSouhaiteeId', prefilled)}>
                  <label htmlFor="directionSouhaiteeId">Direction souhaitée</label>
                  <select
                    id="directionSouhaiteeId"
                    name="directionSouhaiteeId"
                    value={formData.directionSouhaiteeId}
                    onChange={handleDirectionChange}
                    disabled={saving}
                  >
                    <option value="">Ne pas préciser</option>
                    {directions.map((direction) => (
                      <option key={direction.id} value={direction.id}>
                        {direction.nom}
                      </option>
                    ))}
                  </select>
                </div>
                <div className={prefillClass('rf-field', 'serviceSouhaiteId', prefilled)}>
                  <label htmlFor="serviceSouhaiteId">
                    Service souhaité
                  </label>
                  <select
                    id="serviceSouhaiteId"
                    name="serviceSouhaiteId"
                    value={formData.serviceSouhaiteId}
                    onChange={handleServiceChange}
                    disabled={saving}
                  >
                    <option value="">Ne pas préciser</option>
                    {filteredServices.map((service) => (
                      <option key={service.id} value={service.id}>{service.nom}</option>
                    ))}
                  </select>
                </div>
                {choixDivision.avecDivisions && (
                  <div className="rf-field">
                    <label htmlFor="divisionSouhaitee">Division souhaitée</label>
                    <select
                      id="divisionSouhaitee"
                      value={choixDivision.division}
                      onChange={(event) => choixDivision.choisirDivision(event.target.value)}
                      disabled={saving || loadingPostes}
                    >
                      <option value="">Toutes les divisions du service</option>
                      {choixDivision.divisions.map((option) => (
                        <option key={option.valeur} value={option.valeur}>{libelleDivision(option)}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className={prefillClass('rf-field', 'posteSouhaiteId', prefilled)}>
                  <label htmlFor="posteSouhaiteId">
                    {posteObligatoire ? 'Poste souhaité *' : 'Poste souhaité'}
                  </label>
                  <select
                    id="posteSouhaiteId"
                    {...champProps('posteSouhaiteId')}
                    name="posteSouhaiteId"
                    value={formData.posteSouhaiteId}
                    onChange={handleChange}
                    disabled={saving || loadingPostes || !formData.serviceSouhaiteId}
                    required={posteObligatoire}
                    aria-describedby={posteObligatoire ? 'posteSouhaiteId-aide' : undefined}
                  >
                    <option value="">
                      {formData.serviceSouhaiteId
                        ? loadingPostes
                          ? 'Chargement des postes...'
                          : posteObligatoire ? 'Choisissez un poste' : 'Ne pas préciser'
                        : 'Choisissez d’abord un service'}
                    </option>
                    {trierPostes(postesProposes).map((poste) => (
                      <option
                        key={poste.id}
                        value={poste.id}
                        disabled={posteReserve(poste, selectedAgent?.peut_diriger) || Boolean(placePourAgent(poste, formData.employeId).complet)}
                      >
                        {choixDivision.avecDivisions && !choixDivision.division && poste.division
                          ? `${libellePoste(poste)} · ${poste.division}`
                          : libellePoste(poste)}
                        {posteReserve(poste, selectedAgent?.peut_diriger)
                          ? ` — poste de chef, pas pour un agent ${String(selectedAgent.type_emploi || '').toLowerCase()}` : ''}
                      </option>
                    ))}
                  </select>
                  {aide('posteSouhaiteId')}
                  {posteObligatoire && (
                    <small id="posteSouhaiteId-aide">
                      Obligatoire : une affectation, c’est un poste.
                    </small>
                  )}
                </div>
                {avertissementCompteMutation(selectedAgent, formData.serviceSouhaiteId) && (
                  <p className="compte-avertissement" role="alert">
                    {avertissementCompteMutation(selectedAgent, formData.serviceSouhaiteId)}
                  </p>
                )}
                {descenteMutation && <p className="compte-avertissement" role="alert">{descenteMutation}</p>}
              </>
            )}
          </div>

          {hasMotif && motifField}

          <p className="rf-eyebrow">Destinataire</p>
          <div className="rf-grid">
        <div className={prefillClass('rf-field rf-field-full', 'destinataire', prefilled)}>
          <label htmlFor="destinataire">Destinataire <b>*</b></label>
          <Combobox
            id="destinataire"
            name="destinataire"
            value={formData.destinataire}
            onChange={(destinataire) => setFormData((current) => ({ ...current, destinataire }))}
            options={destinataires.map((poste) => ({
              value: poste.fonction,
              detail: poste.titulaire ? `Titulaire actuel : ${poste.titulaire}` : 'Poste vacant',
            }))}
            maxLength={255}
            placeholder="Ex. Chef du Service du Personnel"
            disabled={saving}
            required
            {...champProps('destinataire')}
          />
          {aide('destinataire')}
        </div>
          </div>
          <p className="rf-note">
            La lettre passe sous couvert du supérieur de l’agent et porte la signature du Directeur Général. Voir l’aperçu.
          </p>
        </>
      )}

      {etape === 3 && (
        <>
          <p className="rf-eyebrow">Votre demande</p>
          <dl className="rf-dl new-document-summary">
            {[['Document', selectedType?.libelle || notFilled], ...summaryRows, ...(hasMotif ? [['Motif', formData.motif.trim() || notFilled]] : [])]
              .map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
              ))}
          </dl>
          <p className="rf-note">Rien n’est enregistré avant « Créer la demande ».</p>
        </>
      )}
    </>
  );
  const ETAPES = ['Type et agent', 'Votre saisie', 'Récapitulatif'];
  // « Retour » à la première étape : la fenêtre se ferme, la page revient à l'écran précédent.
  const retourAuDebut = () => (enFenetre ? onClose?.() : navigate(-1));
  const boutons = (
    <>
              <button type="button" className="rf-btn rf-btn-ghost" disabled={saving}
                onClick={() => (etape === 1 || (etape === 2 && demandeCarriere) ? retourAuDebut() : changerEtape(etape - 1))}>
                <ArrowLeft size={16} aria-hidden="true" />
                Retour
              </button>
              <button type="submit" className="rf-btn rf-btn-primary" disabled={loadingOptions || saving || types.length === 0}>
                {etape === 3 ? <Save size={16} aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}
                {saving ? 'Création…' : etape === 1 ? 'Continuer' : etape === 2 ? 'Voir le récapitulatif' : 'Créer la demande'}
              </button>
    </>
  );

  if (enFenetre) {
    return (
      <Fenetre
        surtitre="Nouvelle demande"
        titre={selectedType?.libelle || 'Nouveau document'}
        taille="grande"
        className={`nouvelle-demande${demandeCarriere?.origine === 'postes' ? ' prefill-postes' : ''}`}
        occupee={saving}
        onClose={onClose}
        onSubmit={handleSubmit}
        cote={(
          <ol className="fenetre-etapes" aria-label="Étapes">
            {ETAPES.map((titre, index) => {
              const numero = index + 1;
              const etatEtape = numero < etape ? 'is-faite' : numero === etape ? 'is-active' : '';
              return (
                <li key={titre} className={etatEtape} aria-current={numero === etape ? 'step' : undefined}>
                  <span aria-hidden="true">{numero < etape ? <Check size={14} /> : numero}</span>
                  <div><strong>{titre}</strong><small>Étape {numero}</small></div>
                </li>
              );
            })}
          </ol>
        )}
        pied={boutons}
      >
      {messages}
          {champs}
        {etape === 3 && canOpenPdf(selectedType) && (
          <div className="nouvelle-demande-apercu">
            <p className="rf-eyebrow">Aperçu</p>
            <DocumentPdfPreview request={formData.typeDocumentId && formData.employeId ? documentRequest(formData, selectedType) : null} />
          </div>
        )}
      </Fenetre>
    );
  }

  return (
    <div className={`rf-page new-document-screen${demandeCarriere?.origine === 'postes' ? ' prefill-postes' : ''}`}>
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Nouveau document</p>
          <h1 className="rf-title">{titreDemande(selectedType?.libelle)}</h1>
        </div>
      </header>

      <ol className="etapes" aria-label="Étapes">
        {['Type et agent', 'Votre saisie', 'Récapitulatif'].map((titre, index) => {
          const numero = index + 1;
          const etat = numero < etape ? 'is-faite' : numero === etape ? 'is-active' : '';
          return (
            <li key={titre} className={etat} aria-current={numero === etape ? 'step' : undefined}>
              <span aria-hidden="true">{numero < etape ? <Check size={14} /> : numero}</span>
              <div><small>Étape {numero}</small><strong>{titre}</strong></div>
            </li>
          );
        })}
      </ol>

      {messages}
      <div className="new-document-layout">
        <form className="rf-card new-document-form" onSubmit={handleSubmit}>
          {champs}
          <div className="new-document-pied">
              <button type="button" className="rf-btn rf-btn-ghost" disabled={saving}
                onClick={() => (etape === 1 || (etape === 2 && demandeCarriere) ? retourAuDebut() : changerEtape(etape - 1))}>
                <ArrowLeft size={16} aria-hidden="true" />
                Retour
              </button>
              <button type="submit" className="rf-btn rf-btn-primary" disabled={loadingOptions || saving || types.length === 0}>
                {etape === 3 ? <Save size={16} aria-hidden="true" /> : <ArrowRight size={16} aria-hidden="true" />}
                {saving ? 'Création…' : etape === 1 ? 'Continuer' : etape === 2 ? 'Voir le récapitulatif' : 'Créer la demande'}
              </button>
          </div>
        </form>

        <aside className="new-document-apercu" aria-label="Aperçu du document">
          <header><p>Aperçu</p><span className="point-statut">Brouillon</span></header>
          {canOpenPdf(selectedType) ? (
            <DocumentPdfPreview
              request={formData.typeDocumentId && formData.employeId ? documentRequest(formData, selectedType) : null}
            />
          ) : (
            <p className="rf-note">Le PDF est généré par le serveur après la création du document.</p>
          )}
          <small>Le PDF définitif est généré par le serveur à la création du document.</small>
        </aside>
      </div>
    </div>
  );
}
