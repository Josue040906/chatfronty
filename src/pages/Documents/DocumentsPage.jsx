import LienAgent from '../../components/agents/LienAgent';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeftRight,
  ArrowUp,
  BadgeCheck,
  GraduationCap,
  CalendarDays,
  ChevronRight,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Palmtree,
  Plus,
  Search,
  Undo2,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import { getAgents } from '../../api/agents';
import useUrlFilter from '../../hooks/useUrlFilter';
import {
  getDocumentRequestPdf,
  getDocumentRequests,
  appliquerDocument,
  archiverDocument,
  desarchiverDocument,
  getDocumentTypes,
} from '../../api/documents';
import PieceScanneeLinks from '../../components/PieceScanneeLinks';
import { canOpenPdf } from '../../utils/documentPdf';
import {
  APPLICABLE,
  BLOQUE,
  DOCUMENT_STATUSES,
  STATUTS_TERMINES,
  decisionLabel,
  documentActions,
  documentEffect,
  documentPhase,
  estArchive,
  formatJour,
  messageAccord,
} from '../../utils/documentCycle';
import { DemandeEffet, DemandeFrise } from '../../components/documents/DemandeSuivi';
import ReponseDemande from '../../components/documents/ReponseDemande';
import NewDocumentPage from './NewDocumentPage';

import AnnulerDemande from '../../components/documents/AnnulerDemande';
import { useToast } from '../../components/ui/toastContext';
import { useMessageAgent } from '../../components/messages/messageAgentContext';

// Les types de demande qui sont des opérations avec des pièces justificatives.
const OPERATIONS_PIECES = ['CONGE', 'MUTATION', 'AVANCEMENT', 'RETRAITE', 'TITULARISATION', 'RECLASSEMENT'];

/** L'icône d'une ligne dit la nature de la demande. */
const ICONES_TYPE = {
  CONGE: CalendarDays, MUTATION: ArrowLeftRight, AVANCEMENT: ArrowUp, TITULARISATION: BadgeCheck, RECLASSEMENT: GraduationCap, RETRAITE: Palmtree,
};

function formatDate(value) {
  if (!value) return '—';

  const dateText = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    const [year, month, day] = dateText.split('-');
    return `${day}/${month}/${year}`;
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return dateText.slice(0, 10);

  return date.toLocaleDateString('fr-FR');
}

function formatDateLong(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDate(value);
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

const statusFilters = [
  { code: 'TOUS', label: 'Tous' },
  { code: APPLICABLE, label: 'À appliquer' },
  // Créées ou acceptées, mais devenues impossibles (agent parti, poste pris…) : à annuler.
  { code: BLOQUE, label: 'Impossibles' },
  ...DOCUMENT_STATUSES,
];
const statusCodes = statusFilters.map((chip) => chip.code);

const documentFieldLabels = {
  dateDebut: 'Date de début',
  dateFin: 'Date de fin',
  motif: 'Motif',
  classeLibelle: 'Classe',
  echelonOrdre: 'Échelon',
  dureeMinAnnees: 'Durée minimale (années)',
  situationActuelle: 'Situation actuelle',
  situationDemandee: 'Situation demandée',
  suiteDe: 'Suite de',
  sousCouvertDe: 'Sous couvert de',
  directeurGeneral: 'Signée par le Directeur Général',
  diplome: 'Diplôme',
  dateDepartSouhaitee: 'Départ souhaité',
  // Constaté par Bandy sur la pièce scannée d'où vient la demande, à vérifier.
  constatsPiece: 'Constats sur la pièce scannée',
};

const FIELD_ORDER = Object.keys(documentFieldLabels);
const SITUATIONS = ['situationActuelle', 'situationDemandee'];

function fieldRank(key) {
  const rank = FIELD_ORDER.indexOf(key);
  return rank === -1 ? FIELD_ORDER.length : rank;
}

function formatDocumentValue(key, value) {
  if (value == null || value === '') return '—';
  if (key === 'suiteDe' && typeof value === 'object') {
    return `Demande ${value.reference || ''}, effet le ${formatDate(value.dateEffet)}`;
  }
  // Une donnée composée (le diplôme, par exemple) : ses valeurs à la suite, sans les identifiants.
  if (typeof value === 'object') {
    return Object.entries(value)
      .filter(([cle, valeur]) => !cle.endsWith('Id') && valeur != null && valeur !== '')
      .map(([, valeur]) => (/^\d{4}-\d{2}-\d{2}/.test(String(valeur)) ? formatDate(valeur) : String(valeur)))
      .join(' · ') || '—';
  }
  if (
    (key === 'dateDebut' ||
      key === 'dateFin' ||
      key === 'dateEffetSouhaitee' ||
      key === 'dateDepartSouhaitee') &&
    typeof value === 'string'
  ) {
    return formatDate(value);
  }
  return String(value);
}

function DocumentDonnees({ document, type }) {
  return (
    <>
      {Object.entries(document.donnees || {})
        // La date d'effet a sa propre ligne ; avant → après est montré par la carte d'effet.
        .filter(([key]) => key !== 'dateEffetSouhaitee'
          && !(documentEffect(document, type?.code)?.apres && SITUATIONS.includes(key)))
        // Ordre de lecture : celui des libellés connus (début avant fin), puis le reste.
        .sort(([left], [right]) => fieldRank(left) - fieldRank(right))
        .flatMap(
        ([key, value]) => {
          const selectedType = type;
          const label =
            documentFieldLabels[key] ||
            key.replace(/([A-Z])/g, ' $1');

          if (
            (key === 'situationActuelle' ||
              key === 'situationDemandee') &&
            value &&
            typeof value === 'object'
          ) {
            const situation = value;
            let display;
            if (selectedType?.code === 'MUTATION') {
              const fields = [
                ['Direction', situation.direction],
                ['Service', situation.service],
                ['Poste', situation.poste],
              ];
              display = fields
                .filter(([, fieldValue]) => fieldValue)
                .map(([fieldLabel, fieldValue]) =>
                  `${fieldLabel} : ${fieldValue}`
                )
                .join(' · ') || 'Non renseignée';
            } else {
              const classLabel =
                situation.classeLibelle || 'Classe non précisée';
              const echelon = situation.echelonOrdre;
              display = echelon == null
                ? classLabel
                : `${classLabel} — échelon ${echelon}`;
            }

            return [
              <div key={key}>
                <dt>{label}</dt>
                <dd>{display}</dd>
              </div>,
            ];
          }

          return [
            <div key={key}>
              <dt>{label}</dt>
              <dd>{formatDocumentValue(key, value)}</dd>
            </div>,
          ];
        }
      )}
    </>
  );
}

function openPdfTab(popup, blob) {
  const url = URL.createObjectURL(blob);

  if (popup) {
    popup.opener = null;
    popup.location = url;
  } else {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.click();
  }

  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * La liste des documents, ou celle des archives (archives) : les demandes
 * terminées qu'on y a rangées. Un document archivé garde son statut (appliqué,
 * refusé ou annulé) et peut ressortir des archives ; les deux listes se partagent
 * les mêmes filtres et le même volet de détail.
 */
export default function DocumentsPage({ user, archives = false }) {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState([]);
  const [types, setTypes] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const toast = useToast();
  const { proposerApres } = useMessageAgent();
  const [search, setSearch] = useState(() => new URLSearchParams(window.location.search).get('agent') || '');
  // Les filtres portés par l'adresse sont ceux de la liste des demandes de l'API
  // (statut, type, employe, du, au) : Band'IAkam ouvre ainsi la liste qu'il vient
  // de consulter, avec les mêmes filtres. « agent » remplit la recherche ;
  // « document » ouvre une demande précise.
  const [params, setParams] = useSearchParams();
  const [typeParam, setTypeParam] = useUrlFilter('type', null, 'TOUS');
  const [employeFilter] = useUrlFilter('employe', null, '');
  const periodeDu = params.get('du') || '';
  const periodeAu = params.get('au') || '';
  const agentDemande = params.get('agent') || '';
  const documentDemande = params.get('document') || '';
  const [statusFilter, setStatusFilter] = useUrlFilter('statut', statusCodes, 'TOUS');
  // Les archives demandées par l'adresse (?archives=OUI, ou l'ancien ?statut=ARCHIVE),
  // par exemple depuis Band'IAkam, s'ouvrent dans la page des archives.
  useEffect(() => {
    const statutArchive = params.get('statut') === 'ARCHIVE';
    if (archives || !(statutArchive || String(params.get('archives')).toUpperCase() === 'OUI')) return;
    const suite = new URLSearchParams(params);
    if (statutArchive) suite.delete('statut');
    suite.delete('archives');
    const requete = suite.toString();
    navigate(`/archives${requete ? `?${requete}` : ''}`, { replace: true });
  }, [archives, navigate, params]);
  const statutsVisibles = archives
    ? DOCUMENT_STATUSES.filter(({ code }) => STATUTS_TERMINES.includes(code))
    : DOCUMENT_STATUSES;
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [openingPdfId, setOpeningPdfId] = useState(null);
  const [cycle, setCycle] = useState({ running: '', message: '', error: '' });
  const location = useLocation();
  // La demande qu'on vient de créer : la liste l'ouvre aussitôt, avec sa lettre.
  const [demandeCreee] = useState(() => location.state?.demandeCreee || null);
  // La fenêtre « Nouvelle demande », ouverte sans quitter la liste.
  const [nouvelle, setNouvelle] = useState(false);
  // Le dossier de pièces d'une demande acceptée, ouvert depuis son volet.
  const demandeCreeeOuverte = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      try {
        const [documentRows, documentTypes, employees] = await Promise.all([
          getDocumentRequests(),
          getDocumentTypes(),
          getAgents(),
        ]);

        if (cancelled) return;
        setDocuments(documentRows);
        setTypes(documentTypes);
        setAgents(employees);
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setError(
            err?.message || 'Impossible de charger les documents.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadDocuments();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!demandeCreee) return;
    toast.succes(`Demande ${demandeCreee.reference || ''} enregistrée : sa lettre est ouverte, prête à faire signer.`);
    // L'état de navigation est consommé : un rechargement ne rouvre pas le message.
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (loading || !demandeCreee || demandeCreeeOuverte.current) return;
    demandeCreeeOuverte.current = true;
    const creee = documents.find((item) => item.id === demandeCreee.id);
    if (creee) selectDocument(creee);
  }, [loading, documents, demandeCreee]);

  /** La demande vient d'être créée dans la fenêtre : la liste la montre, ouverte avec sa lettre. */
  async function demandeAjoutee(resultat) {
    setNouvelle(false);
    toast.succes(`Demande ${resultat?.referenceDocument || ''} enregistrée : sa lettre est ouverte, prête à faire signer.`);
    try {
      const lignes = await getDocumentRequests();
      setDocuments(lignes);
      const creee = lignes.find((item) => item.id === resultat?.id);
      if (creee) selectDocument(creee);
    } catch {
      // La liste se mettra à jour au prochain chargement.
    }
  }

  // Le type de l'adresse est un code (CONGE) ou un identifiant ; la liste déroulante garde l'identifiant.
  const typeFilter = useMemo(() => {
    if (typeParam === 'TOUS') return 'TOUS';
    const type = types.find((item) => item.code === typeParam || String(item.id) === typeParam);
    return type ? String(type.id) : 'TOUS';
  }, [typeParam, types]);

  function setTypeFilter(id) {
    setTypeParam(id === 'TOUS' ? 'TOUS' : types.find((item) => String(item.id) === id)?.code || id);
  }

  const retirerParametres = useCallback((noms) => {
    setParams((current) => {
      const updated = new URLSearchParams(current);
      noms.forEach((nom) => updated.delete(nom));
      return updated;
    }, { replace: true });
  }, [setParams]);

  // Un agent désigné par son nom ou son matricule remplit la recherche, aussi
  // quand Band'IAkam change l'adresse alors que la page est déjà ouverte.
  const [agentVu, setAgentVu] = useState(agentDemande);
  if (agentDemande !== agentVu) {
    setAgentVu(agentDemande);
    if (agentDemande) setSearch(agentDemande);
  }

  const typeById = useMemo(
    () => new Map(types.map((type) => [String(type.id), type])),
    [types]
  );
  const agentById = useMemo(
    () => new Map(agents.map((agent) => [String(agent.id), agent])),
    [agents]
  );

  // Les documents de cette liste : hors archives, ou archivés.
  const documentsDeLaListe = useMemo(
    () => documents.filter((item) => estArchive(item) === archives),
    [archives, documents]
  );

  const filteredDocuments = useMemo(() => {
    // Chaque mot doit figurer : « Mialy Razanadrakoto » trouve l'agent dans un ordre ou dans l'autre.
    const words = search.trim().toLocaleLowerCase('fr').split(/\s+/).filter(Boolean);

    return documentsDeLaListe.filter((item) => {
      const typeMatches =
        typeFilter === 'TOUS' || String(item.typeDocumentId) === typeFilter;
      if (!typeMatches) return false;
      if (employeFilter && String(item.employeId) !== employeFilter) return false;
      if (periodeDu || periodeAu) {
        const jour = String(item.dateDocument || item.dateCreation || '').slice(0, 10);
        if (!jour || (periodeDu && jour < periodeDu) || (periodeAu && jour > periodeAu)) return false;
      }
      if (statusFilter === APPLICABLE || statusFilter === BLOQUE) {
        if (documentPhase(item).code !== statusFilter) return false;
      } else if (statusFilter !== 'TOUS' && item.statut !== statusFilter) {
        return false;
      }
      if (words.length === 0) return true;

      const type = typeById.get(String(item.typeDocumentId));
      const agent = agentById.get(String(item.employeId));
      const searchable = [
        item.referenceDocument,
        item.destinataire,
        item.objet,
        type?.libelle,
        agent?.matricule,
        agent?.nom,
        agent?.prenom,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('fr');

      return words.every((word) => searchable.includes(word));
    });
  }, [agentById, documentsDeLaListe, employeFilter, periodeAu, periodeDu, search, statusFilter, typeById, typeFilter]);

  // L'agent et la période choisis depuis Band'IAkam, dits en clair au-dessus de la liste.
  const filtreAgent = employeFilter ? agentById.get(employeFilter) : null;
  const nomFiltre = employeFilter
    ? (filtreAgent ? `${filtreAgent.prenom || ''} ${filtreAgent.nom || ''}`.trim() : 'l’agent choisi')
    : '';
  const periodeFiltre = periodeDu && periodeAu ? `du ${formatDate(periodeDu)} au ${formatDate(periodeAu)}`
    : periodeDu ? `depuis le ${formatDate(periodeDu)}` : periodeAu ? `jusqu’au ${formatDate(periodeAu)}` : '';
  const filtreActif = nomFiltre || periodeFiltre
    ? ['Demandes', nomFiltre && `de ${nomFiltre}`, periodeFiltre].filter(Boolean).join(' ')
    : '';

  const statusCounts = useMemo(() => {
    const counts = { TOUS: documentsDeLaListe.length };
    documentsDeLaListe.forEach((item) => {
      counts[item.statut] = (counts[item.statut] || 0) + 1;
      const phase = documentPhase(item).code;
      if (phase === APPLICABLE || phase === BLOQUE) {
        counts[phase] = (counts[phase] || 0) + 1;
      }
    });
    return counts;
  }, [documentsDeLaListe]);
  const nombreArchives = useMemo(() => documents.filter(estArchive).length, [documents]);

  async function telechargerPdf(documentData) {
    setOpeningPdfId(documentData.id);
    try {
      const lien = document.createElement('a');
      lien.href = URL.createObjectURL(await getDocumentRequestPdf(documentData.id));
      lien.download = `${documentData.referenceDocument || 'document'}.pdf`;
      lien.click();
      window.setTimeout(() => URL.revokeObjectURL(lien.href), 60_000);
    } catch (err) {
      toast.erreur(err?.message || 'Le PDF n’a pas pu être téléchargé.');
    } finally {
      setOpeningPdfId(null);
    }
  }

  async function handleOpenPdf(documentData) {
    const type = typeById.get(String(documentData.typeDocumentId));
    if (!canOpenPdf(type)) {
      toast.erreur(
        'Aucun modèle PDF n’existe encore pour ce type de document.'
      );
      return;
    }

    const popup = window.open('', '_blank');
    setOpeningPdfId(documentData.id);

    try {
      const pdf = await getDocumentRequestPdf(documentData.id);
      openPdfTab(popup, pdf);
    } catch (err) {
      console.error(err);
      popup?.close();
      toast.erreur(
        err?.message || 'Le PDF de ce document ne peut pas être ouvert.'
      );
    } finally {
      setOpeningPdfId(null);
    }
  }


  /** Une étape du cycle de vie ; le statut affiché suit la réponse de l'API. */
  async function runCycle(documentData, etape, appel, changements, message) {
    setCycle((current) => ({ ...current, running: etape, message: '', error: '' }));
    try {
      await appel(documentData.id);
      const update = (item) => (item.id === documentData.id ? { ...item, ...changements } : item);
      setDocuments((current) => current.map(update));
      setSelectedDocument((current) => (current ? update(current) : current));
      setCycle({ running: '', message: '', error: '' });
      void proposerApres(documentData.employeId, message);
    } catch (err) {
      setCycle({ running: '', message: '', error: '' });
      toast.erreur(err?.message || 'Action impossible.');
    }
  }

  /** Après une réponse saisie : la liste est relue, le détail suit. */
  async function reponseEnregistree(documentData, decision, complement = '', effet = null, resultat = null) {
    try {
      const lignes = await getDocumentRequests();
      setDocuments(lignes);
      setSelectedDocument(lignes.find((item) => item.id === documentData.id) || null);
    } catch {
      const statut = decision;
      setSelectedDocument((current) => (current ? { ...current, statut } : current));
    }
    setCycle({ running: '', error: '', message: '', repondre: false });
    void proposerApres(documentData.employeId, decision === 'ACCEPTE'
      ? `${messageAccord(documentData.referenceDocument, effet, resultat)}${complement}`
      : 'Refus enregistré : la demande ne prendra pas effet.');
  }

  function closeDetail() {
    setSelectedDocument(null);
  }

  /** Range le document aux archives, ou l'en ressort : il passe dans l'autre liste. */
  async function changerArchivage(documentData, ranger) {
    const etape = ranger ? 'archiver' : 'desarchiver';
    setCycle((current) => ({ ...current, running: etape, message: '', error: '' }));
    try {
      await (ranger ? archiverDocument : desarchiverDocument)(documentData.id);
      const archivage = ranger ? { le: new Date().toISOString() } : null;
      setDocuments((current) => current.map((item) => (item.id === documentData.id ? { ...item, archivage } : item)));
      setSelectedDocument(null);
      setCycle({ running: '', message: '', error: '' });
      const reference = documentData.referenceDocument || '';
      toast.succes(ranger
        ? `Document ${reference} rangé aux archives, avec son statut.`
        : `Document ${reference} sorti des archives : il est de retour dans les documents.`);
    } catch (err) {
      setCycle({ running: '', message: '', error: '' });
      toast.erreur(err?.message || 'Action impossible.');
    }
  }

  /** Ouvre le détail d'un document . */
  function selectDocument(documentData) {
    setCycle({ running: '', message: '', error: '' });
    setSelectedDocument(documentData);
  }

  // Sur un petit écran, le détail s'ouvre sous la liste : on y descend, sinon rien ne semble se passer.
  useEffect(() => {
    const volet = selectedDocument?.id && document.querySelector('.documents-aside');
    if (volet && volet.getBoundingClientRect().top > window.innerHeight - 120) volet.scrollIntoView({ block: 'start' });
  }, [selectedDocument?.id]);

  // Une demande désignée par l'adresse (par exemple depuis Band'IAkam) s'ouvre une fois la liste chargée.
  useEffect(() => {
    if (loading || !documentDemande) return;
    const demande = documents.find((item) => String(item.id) === documentDemande);
    if (demande && estArchive(demande) !== archives) {
      navigate(`${archives ? '/documents' : '/archives'}?document=${encodeURIComponent(documentDemande)}`, { replace: true });
      return;
    }
    if (demande) selectDocument(demande);
    else toast.erreur('Cette demande n’est pas dans la liste.');
    retirerParametres(['document']);
  }, [archives, loading, documentDemande, documents, navigate]);

  function getAgentName(documentData) {
    const agent = agentById.get(String(documentData.employeId));
    if (!agent) return 'Agent non retrouvé';

    const fullName = `${agent.prenom || ''} ${agent.nom || ''}`.trim();
    return fullName || agent.matricule || '—';
  }

  const selectedType = selectedDocument
    ? typeById.get(String(selectedDocument.typeDocumentId))
    : null;

  return (
    <div className="rf-page documents-screen">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Documents</p>
          <h1 className="rf-title">{archives ? 'Archives' : 'Documents administratifs'}</h1>
          <p className="rf-lead">
            {archives
              ? 'Les demandes terminées rangées aux archives. Chacune garde son issue (appliquée, refusée ou annulée) et peut en ressortir.'
              : 'Demandes, décisions et attestations, de la création à l’application dans le dossier de l’agent.'}
          </p>
        </div>
        {archives ? (
          <Link className="rf-btn" to="/documents">
            <FileText size={16} aria-hidden="true" />
            Retour aux documents
          </Link>
        ) : (
          <div className="documents-head-actions">
            <Link className="rf-btn" to="/archives">
              <Archive size={16} aria-hidden="true" />
              Archives{nombreArchives > 0 ? ` (${nombreArchives})` : ''}
            </Link>
            <button
              type="button"
              className="rf-btn rf-btn-primary"
              onClick={() => setNouvelle(true)}
            >
              <FilePlus2 size={16} aria-hidden="true" />
              Nouveau document
            </button>
          </div>
        )}
      </header>

      {error && (
        <p className="rf-error" role="alert">{error}</p>
      )}

      <div className="rf-toolbar documents-outils">
        <label className="rf-search">
          <Search size={18} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher un document, un agent, une référence..."
          />
        </label>
        {statusFilters.filter((chip) => (archives ? ['TOUS'] : ['TOUS', APPLICABLE, BLOQUE]).includes(chip.code)).map((chip) => (
          <button key={chip.code} type="button" className="rf-chip" aria-pressed={statusFilter === chip.code}
            onClick={() => setStatusFilter(chip.code)}>
            {chip.label}
            <span>{statusCounts[chip.code] || 0}</span>
          </button>
        ))}
        <label className={`rf-chip puce-choix${statutsVisibles.some(({ code }) => code === statusFilter) ? ' is-actif' : ''}`}>
          <select
            value={statutsVisibles.some(({ code }) => code === statusFilter) ? statusFilter : 'TOUS'}
            onChange={(event) => setStatusFilter(event.target.value)}
            aria-label="Filtrer par statut"
          >
            <option value="TOUS">Tous les statuts</option>
            {statutsVisibles.map(({ code, label }) => (
              <option key={code} value={code}>{label} ({statusCounts[code] || 0})</option>
            ))}
          </select>
        </label>
        <label className={`rf-chip puce-choix${typeFilter !== 'TOUS' ? ' is-actif' : ''}`}>
          <select
            value={typeFilter}
            onChange={(event) => setTypeFilter(event.target.value)}
            aria-label="Filtrer par type de document"
          >
            <option value="TOUS">Tous les types</option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {type.libelle}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filtreActif && (
        <p className="documents-filtre-actif">
          <span>{filtreActif}</span>
          <button type="button" onClick={() => retirerParametres(['employe', 'du', 'au'])}>
            <X size={14} aria-hidden="true" />
            Retirer ce filtre
          </button>
        </p>
      )}

      <div className="documents-layout">
        <section aria-labelledby="documents-recent" className="documents-main">
          <div className="documents-section-head">
            <h2 id="documents-recent">Documents récents</h2>
            <span>
              {filteredDocuments.length}{' '}
              {filteredDocuments.length === 1 ? 'document' : 'documents'}
            </span>
          </div>

          {loading ? (
            <p className="rf-note">Chargement des documents...</p>
          ) : filteredDocuments.length === 0 ? (
            <div className="rf-card documents-empty">
              <FileText size={42} />
              <h3>
                {documentsDeLaListe.length === 0
                  ? (archives ? 'Aucun document aux archives' : 'Aucun document créé')
                  : 'Aucun document trouvé'}
              </h3>
              <p>
                {archives && documentsDeLaListe.length === 0
                  ? 'Une demande appliquée, refusée ou annulée peut y être rangée depuis son détail.'
                  : documentsDeLaListe.length === 0
                  ? 'Les documents créés apparaîtront ici.'
                  : 'Modifiez votre recherche ou les filtres.'}
              </p>
              <button
                type="button"
                className="rf-btn rf-btn-primary"
                onClick={() => setNouvelle(true)}
              >
                <Plus size={18} />
                Créer un document
              </button>
            </div>
          ) : (
            <div className="rf-list documents-liste">
              <div className="documents-columns" aria-hidden="true">
                <span />
                <span>Document</span>
                <span>Référence</span>
                <span>Date d’effet</span>
                <span>Statut</span>
                <span />
              </div>
              {filteredDocuments.map((item) => {
                const type = typeById.get(String(item.typeDocumentId));
                const phase = documentPhase(item);
                const Icone = ICONES_TYPE[type?.code] || FileText;

                return (
                  <div
                    key={item.id}
                    className={`rf-row documents-row${
                      selectedDocument?.id === item.id ? ' is-selected' : ''
                    }${demandeCreee?.id === item.id ? ' is-nouvelle' : ''}`}
                    onClick={(event) => {
                      // Le nom de l'agent et « Voir » gardent leur propre geste.
                      if (!event.target.closest('a, button')) selectDocument(item);
                    }}
                  >
                    <span className="rf-tile">
                      <Icone size={18} />
                    </span>
                    <span className="documents-row-objet">
                      <span className="documents-row-title">
                        {type?.libelle || 'Type supprimé'}
                      </span>
                      <span className="documents-row-agent">
                        {item.employeId
                          ? <LienAgent id={item.employeId} nom={getAgentName(item)} variante="texte" />
                          : getAgentName(item)}
                      </span>
                    </span>
                    <span className="documents-row-ref rf-mono">{item.referenceDocument || '—'}</span>
                    <span
                      className="documents-row-date rf-mono"
                      title={`Créé le ${formatDateLong(item.dateCreation || item.dateDocument)}`}
                    >
                      {item.dateEffet ? formatJour(item.dateEffet) : '—'}
                    </span>
                    <span
                      className={`point-statut is-${phase.code.toLowerCase()}`}
                      title={item.empechement
                        || (item.dateEffet ? `Date d’effet : ${formatJour(item.dateEffet)}` : undefined)}
                    >
                      {phase.label}
                      {phase.code === 'EN_ATTENTE' && <small> · J-{phase.jours}</small>}
                    </span>
                    <span className="documents-row-actions">
                      <button
                        type="button"
                        className="documents-row-voir"
                        aria-label={`Voir ${item.referenceDocument || type?.libelle || 'le document'}`}
                        onClick={() => selectDocument(item)}
                      >
                        <ChevronRight size={16} aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {selectedDocument && (
          <aside
            className="rf-card rf-aside documents-aside"
            aria-labelledby="documents-details"
          >
            <div className="documents-aside-head">
              <div>
                <p className="documents-aside-ref">
                  <span className={`point-statut is-${documentPhase(selectedDocument).code.toLowerCase()}`}>
                    {documentPhase(selectedDocument).label}
                  </span>
                  <span className="rf-mono">{selectedDocument.referenceDocument || 'Sans référence'}</span>
                </p>
                <h2 id="documents-details">{selectedType?.libelle || 'Type supprimé'} de {getAgentName(selectedDocument)}</h2>
              </div>
              <button
                type="button"
                className="rf-icon-btn documents-aside-close"
                aria-label="Fermer les détails"
                onClick={closeDetail}
              >
                <X size={16} />
              </button>
            </div>
            {selectedDocument.archivage && (
              <p className="documents-archivage">
                <Archive size={15} aria-hidden="true" />
                Rangé aux archives le {formatJour(selectedDocument.archivage.le)}
                {selectedDocument.archivage.parNom ? ` par ${selectedDocument.archivage.parNom}` : ''}
              </p>
            )}
            <DemandeEffet document={selectedDocument} typeCode={selectedType?.code} />
            <h3 className="documents-aside-titre">Avancement de la demande</h3>
            <DemandeFrise document={selectedDocument} />
            {selectedDocument.empechement && (
              <p className="demande-empechement" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  <strong>Cette demande ne peut plus produire son effet.</strong>
                  {selectedDocument.empechement} Annulez-la ; une nouvelle demande pourra être faite si besoin.
                </span>
              </p>
            )}
            {selectedDocument.decision && (
              <div className={`demande-decision is-${String(selectedDocument.statut).toLowerCase()}`}>
                <p>{decisionLabel(selectedDocument.decision)}</p>
                {selectedDocument.decision.motif && <p>Motif : {selectedDocument.decision.motif}</p>}
              </div>
            )}
            <details className="documents-infos">
            <summary>Informations de la demande</summary>
            <dl className="rf-dl">
              <div>
                <dt>Destinataire</dt>
                <dd>{selectedDocument.destinataire || '—'}</dd>
              </div>
              <div>
                <dt>Date de création</dt>
                <dd>
                  {formatDateLong(
                    selectedDocument.dateCreation ||
                      selectedDocument.dateDocument
                  )}
                </dd>
              </div>
              <div>
                <dt>Date d’effet</dt>
                <dd>{selectedDocument.dateEffet ? formatJour(selectedDocument.dateEffet) : '—'}</dd>
              </div>
              <DocumentDonnees
                document={selectedDocument}
                type={selectedType}
              />
            </dl>
            </details>

            <PieceScanneeLinks cibleType="DOCUMENT" cibleId={selectedDocument.id} />
            {['ACCEPTE', 'APPLIQUE'].includes(selectedDocument.statut) && OPERATIONS_PIECES.includes(selectedType?.code)
              && selectedDocument.employeId && (
              // Les pièces justificatives d'une opération se suivent à un seul endroit : la carrière de l'agent.
              <p className="rf-note">
                Ses pièces justificatives se suivent dans{' '}
                <Link to={`/carrieres/${selectedDocument.employeId}/analyse`}>la carrière de l’agent</Link>.
              </p>
            )}

            {!canOpenPdf(selectedType) && (
              <p className="rf-note">
                Aucun modèle PDF n’existe encore pour ce type de document.
              </p>
            )}
            {canOpenPdf(selectedType) && (
              <div className="documents-apercu">
                <span className="documents-apercu-feuille" aria-hidden="true"><i /><i /><i /><i /></span>
                <span><strong>Aperçu du document</strong><small>PDF généré par le serveur</small></span>
                <button type="button" className="rf-btn rf-btn-sm" onClick={() => handleOpenPdf(selectedDocument)}
                  disabled={openingPdfId === selectedDocument.id}>
                  <Eye size={15} aria-hidden="true" />
                  {openingPdfId === selectedDocument.id ? 'Ouverture…' : 'Ouvrir'}
                </button>
              </div>
            )}

            {(() => {
              const actions = documentActions(selectedDocument, user);
              if (!actions.repondre && !actions.appliquer && !actions.appliquerPlusTard
                && !actions.annuler && !actions.archiver && !actions.desarchiver && !canOpenPdf(selectedType)) {
                return null;
              }
              return (
                <div className="documents-aside-cycle">
                  {cycle.repondre ? (
                    <ReponseDemande
                      intitule={`${selectedType?.libelle || 'Demande'} de ${getAgentName(selectedDocument)} · ${selectedDocument.referenceDocument || ''}`}
                      document={selectedDocument}
                      typeCode={selectedType?.code}
                      employeId={selectedDocument.employeId}
                      onDone={(decision, effet, complement, resultat) => reponseEnregistree(selectedDocument, decision, complement, effet, resultat)}
                      onCancel={() => setCycle((current) => ({ ...current, repondre: false }))}
                    />
                  ) : cycle.annuler ? (
                    <AnnulerDemande
                      id={selectedDocument.id}
                      reference={selectedDocument.referenceDocument}
                      acceptee={selectedDocument.statut === 'ACCEPTE'}
                      empechement={selectedDocument.empechement}
                      onDone={() => {
                        const update = (item) => (item.id === selectedDocument.id
                          ? { ...item, statut: 'ANNULE', empechement: null } : item);
                        setDocuments((current) => current.map(update));
                        setSelectedDocument((current) => (current ? update(current) : current));
                        setCycle({ running: '', error: '', message: '' });
                        toast.succes(`Demande ${selectedDocument.referenceDocument || ''} annulée : elle ne prendra pas effet.`);
                      }}
                      onCancel={() => setCycle((current) => ({ ...current, annuler: false }))}
                    />
                  ) : cycle.confirmer ? (
                    <div className="demande-confirmation" role="group" aria-label="Confirmer l’application">
                      <p>
                        <strong>Appliquer {selectedDocument.referenceDocument} ?</strong>
                        L’effet présenté ci-dessus sera produit maintenant ; la demande ne pourra plus servir.
                      </p>
                      <div className="documents-aside-actions">
                        <button
                          type="button"
                          className="rf-btn rf-btn-primary"
                          disabled={Boolean(cycle.running)}
                          onClick={() => runCycle(selectedDocument, 'appliquer', appliquerDocument, { statut: 'APPLIQUE' },
                            'Demande appliquée : son effet est produit ; le chef et l’auteur en sont notifiés.')}
                        >
                          {cycle.running === 'appliquer' ? 'Application…' : 'Confirmer'}
                        </button>
                        <button
                          type="button"
                          className="rf-btn"
                          disabled={Boolean(cycle.running)}
                          onClick={() => setCycle((current) => ({ ...current, confirmer: false }))}
                        >
                          Revenir
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="documents-aside-actions">
                      {actions.repondre && (
                        <button
                          type="button"
                          className="rf-btn rf-btn-primary"
                          disabled={Boolean(cycle.running)}
                          onClick={() => setCycle({ running: '', message: '', error: '', repondre: true })}
                        >
                          Saisir la réponse
                        </button>
                      )}
                      {(actions.appliquer || actions.appliquerPlusTard) && (
                        <button
                          type="button"
                          className={`rf-btn rf-btn-primary${actions.appliquer ? ' demande-appliquer-pret' : ''}`}
                          disabled={!actions.appliquer || Boolean(cycle.running)}
                          title={actions.appliquerPlusTard ? 'SYGPERS l’appliquera seul ce jour-là : rien à faire.' : undefined}
                          onClick={() => setCycle({ running: '', message: '', error: '', confirmer: true })}
                        >
                          {actions.appliquer ? 'Appliquer' : `S’applique seule le ${formatJour(selectedDocument.dateEffet)}`}
                        </button>
                      )}
                      {canOpenPdf(selectedType) && (
                        <button type="button" className="rf-btn" onClick={() => telechargerPdf(selectedDocument)}
                          disabled={openingPdfId === selectedDocument.id}>
                          <Download size={16} aria-hidden="true" />
                          Télécharger
                        </button>
                      )}
                      {actions.annuler && (
                        <button
                          type="button"
                          className="rf-btn rf-btn-danger"
                          disabled={Boolean(cycle.running)}
                          onClick={() => setCycle({ running: '', message: '', error: '', annuler: true })}
                        >
                          <Undo2 size={16} aria-hidden="true" />
                          Annuler
                        </button>
                      )}
                      {actions.archiver && (
                        <button
                          type="button"
                          className="rf-btn"
                          disabled={Boolean(cycle.running)}
                          onClick={() => changerArchivage(selectedDocument, true)}
                        >
                          <Archive size={16} aria-hidden="true" />
                          {cycle.running === 'archiver' ? 'Archivage…' : 'Archiver'}
                        </button>
                      )}
                      {actions.desarchiver && (
                        <button
                          type="button"
                          className="rf-btn"
                          disabled={Boolean(cycle.running)}
                          onClick={() => changerArchivage(selectedDocument, false)}
                        >
                          <ArchiveRestore size={16} aria-hidden="true" />
                          {cycle.running === 'desarchiver' ? 'Sortie…' : 'Ressortir des archives'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

          </aside>
        )}
      </div>
      {nouvelle && (
        <NewDocumentPage enFenetre onClose={() => setNouvelle(false)} onCreee={demandeAjoutee} />
      )}
    </div>
  );
}
