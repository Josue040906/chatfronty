import PosteMission from '../../components/agents/PosteMission';
import ChefsAgent from '../../components/agents/ChefsAgent';
import DepartAgent from '../../components/agents/DepartAgent';
import FicheLaterale from '../../components/agents/FicheLaterale';
import EmailsAgent from '../../components/messages/EmailsAgent';
import { Fragment, useEffect, useState } from 'react';
import { classeTypeEmploi } from '../../utils/typeEmploi';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Ellipsis,
  Award,
  Cake,
  ChartNoAxesColumn,
  Hourglass,
  Palmtree,
  AlertCircle,
  Pencil,
  ImagePlus,
  DoorOpen,
} from 'lucide-react';

import {
  getAgentById,
  updateAgent,
  uploadAgentPhoto,
} from '../../api/agents';
import {
  getEmployeePhotoUrl,
  getEmployeeInitials,
} from '../../utils/employee';
import AgentPresence from '../../components/agents/AgentPresence';
import TypeEmploiBadge from '../../components/agents/TypeEmploiBadge';
import PersonPhoto from '../../components/agents/PersonPhoto';
import Fenetre from '../../components/ui/Fenetre';
import LocaliteField from '../../components/forms/LocaliteField';
import PhoneField from '../../components/forms/PhoneField';
import VilleField from '../../components/forms/VilleField';
import { isPhoneNumberValid } from '../../utils/phone';
import { applyPrefill, prefillClass, readPrefill, readPrefillScan } from '../../utils/bandyPrefill';
import { deposerPieceScannee } from '../../api/piecesScannees';
import PieceScanneeLinks from '../../components/PieceScanneeLinks';
import { useToast } from '../../components/ui/toastContext';
import { formatJour } from '../../utils/documentCycle';
import { getRetraiteAnalyse } from '../../api/carrieres';
import { nommerPage } from '../../utils/filAriane';
import { ageAgent, delaiJusqua, dureeService, finDeService, formatCin, libelleDuree } from '../../utils/agentFaits';
import useValidationImmediate from '../../hooks/useValidationImmediate';
import { erreurEmail } from '../../utils/validationAgent';
import ProfilComplementaireSection from '../../components/agents/ProfilComplementaireSection';
import TelechargerCv from '../../components/agents/TelechargerCv';
import { getProfilComplementaire, saveProfilComplementaire } from '../../api/profilComplementaire';
import { lirePropositionComplement } from '../../utils/profilComplementaire';
function formatName(agent) {
  return `${agent.prenom || ''} ${agent.nom || ''}`.trim();
}

const CHAMPS_DOSSIER = {
  cin: 'le numéro de CIN',
  telephone: 'le téléphone',
  adresse: 'l’adresse',
  date_naissance: 'la date de naissance',
  lieu_naissance: 'le lieu de naissance',
  photo: 'la photo',
};

export default function AgentProfilePage({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [agent, setAgent] = useState(null);
  const [departOuvert, setDepartOuvert] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(false);
  // Champs proposés par Bandy et différents de la valeur actuelle.
  const [prefilled, setPrefilled] = useState([]);
  // La pièce (CIN…) d'où viennent les champs proposés par Bandy : jointe à la fiche une fois enregistrée.
  const [scan, setScan] = useState(null);
  const [scanRefresh, setScanRefresh] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const toast = useToast();

  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');

  const [form, setForm] = useState({
    nom: '',
    prenom: '',
    sexe: '',
    adresse: '',
    localiteResidenceId: '',
    effacerLocaliteResidence: false,
    cin: '',
    telephone: '',
    email: '',
    dateNaissance: '',
    lieuNaissance: '',
    photo: '',
  });
  const [retraite, setRetraite] = useState(null);
  // Langues, compétences et formations proposées par Band'IAkam (tâche préparée) : celles de cette navigation.
  const propositionComplement = lirePropositionComplement(readPrefill(location.state));
  // Une proposition de compétences ouvre son onglet : la fenêtre à vérifier s'y trouve.
  const [onglet, setOnglet] = useState(propositionComplement ? 'competences' : 'dossier');
  const [nombreDocuments, setNombreDocuments] = useState(0);
  const chemin = useLocation().pathname;
  const nomAgent = agent ? formatName(agent) : '';
  useEffect(() => { if (nomAgent) nommerPage(chemin, nomAgent); }, [chemin, nomAgent]);
  const [cleProposition, setCleProposition] = useState(location.key);
  if (cleProposition !== location.key) {
    setCleProposition(location.key);
    setOnglet(propositionComplement ? 'competences' : 'dossier');
  }
  const { erreur, verifier, champProps } = useValidationImmediate(form, {
    email: (valeurs) => erreurEmail(valeurs.email),
  });

  useEffect(() => {
    let cancelled = false;

    async function loadAgent() {
      setLoading(true);
      setError('');

      try {
        const result = await getAgentById(id);

        if (!cancelled) {
          setAgent(result);
          // Tâche préparée par Bandy : le formulaire s'ouvre prérempli,
          // rien n'est enregistré avant « Enregistrer ».
          const proposition = applyPrefill(
            initializeForm(result),
            readPrefill(location.state)
          );
          setForm(proposition.form);
          setPrefilled(proposition.changed);
          setScan(proposition.changed.length > 0 ? readPrefillScan(location.state) : null);
          if (proposition.changed.length > 0) {
            setEditing(true);
          }
        }
      } catch (err) {
        console.error(err);

        if (!cancelled) {
          setError(
            "Impossible de charger le profil de l'agent."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadAgent();

    return () => {
      cancelled = true;
    };
    // location.key : une nouvelle proposition de Bandy recharge la fiche,
    // même si elle était déjà ouverte.
  }, [id, location.key, location.state]);

  useEffect(() => {
    let actif = true;
    getRetraiteAnalyse(id)
      .then((resultat) => { if (actif) setRetraite(resultat); })
      .catch(() => { if (actif) setRetraite(null); });
    return () => { actif = false; };
  }, [id]);

  useEffect(() => {
    return () => {
      if (photoPreview) {
        URL.revokeObjectURL(photoPreview);
      }
    };
  }, [photoPreview]);

  function initializeForm(data) {
    return {
      nom: data.nom || '',
      prenom: data.prenom || '',
      sexe: data.sexe || '',
      adresse: data.adresse || '',
      localiteResidenceId: data.localite_residence_id || '',
      effacerLocaliteResidence: false,
      cin: data.cin || '',
      telephone: data.telephone || '',
      email: data.email_agent || '',
      dateNaissance: data.date_naissance
        ? data.date_naissance.substring(0, 10)
        : '',
      lieuNaissance: data.lieu_naissance || '',
      photo: data.photo || '',
    };
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function handlePhotoChange(event) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ];

    if (!allowedTypes.includes(file.type)) {
      setSaveError(
        'Format non autorisé. Utilisez JPG, PNG ou WEBP.'
      );

      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setSaveError(
        'La photo ne doit pas dépasser 5 Mo.'
      );

      event.target.value = '';
      return;
    }

    setSaveError('');
    setPhotoFile(file);

    const previewUrl = URL.createObjectURL(file);

    setPhotoPreview((currentPreview) => {
      if (currentPreview) {
        URL.revokeObjectURL(currentPreview);
      }

      return previewUrl;
    });
  }

  // Ce que l'API juge manquant au dossier (même définition que le filtre « Dossiers incomplets »).
  const manquants = String(agent?.champs_manquants || '').split(',').filter(Boolean)
    .map((champ) => CHAMPS_DOSSIER[champ] || champ);

  function openEditModal() {
    setForm(initializeForm(agent));
    setPrefilled([]);
    setScan(null);
    setPhotoFile(null);
    setPhotoPreview('');
    setSaveError('');
    setEditing(true);
  }

  function closeEditModal() {
    if (saving) return;

    setForm(initializeForm(agent));
    setPrefilled([]);
    setScan(null);
    setPhotoFile(null);

    setPhotoPreview((currentPreview) => {
      if (currentPreview) {
        URL.revokeObjectURL(currentPreview);
      }

      return '';
    });

    setSaveError('');
    setEditing(false);
  }

  async function handleSave() {
    if (!verifier(['email'])) {
      document.getElementById('email')?.focus();
      return;
    }
    if (!isPhoneNumberValid(form.telephone)) {
      setSaveError(
        'Le numéro de téléphone est invalide. Vérifiez le pays, l’indicatif et le nombre de chiffres.'
      );
      return;
    }

    setSaving(true);
    setSaveError('');

    try {
      /*
       * 1. On sauvegarde d'abord les informations textuelles.
       * La photo actuelle reste inchangée dans cette requête.
       */
      await updateAgent(id, {
         acteurId: user?.userId,
        ...form,
      });

      /*
       * 2. Si une nouvelle photo a été sélectionnée,
       * on l'envoie séparément au backend.
       */
      if (photoFile) {
         await uploadAgentPhoto(id, photoFile, user?.userId);
      }

      // La pièce lue par Bandy (CIN…) est jointe à la fiche, pour qui vérifiera.
      let scanNote = '';
      if (scan) {
        try {
          await deposerPieceScannee('AGENT', id, scan);
          scanNote = ' La pièce scannée est jointe à la fiche.';
          setScanRefresh((value) => value + 1);
        } catch (scanError) {
          scanNote = ` La pièce scannée n’a pas pu être jointe : ${scanError.message || 'erreur inconnue'}.`;
        }
        setScan(null);
      }

      /*
       * 3. On recharge les données depuis PostgreSQL
       * pour avoir la photo et les informations réellement
       * enregistrées.
       */
      const refreshedAgent = await getAgentById(id);

      setAgent(refreshedAgent);
      setForm(initializeForm(refreshedAgent));

      setPhotoFile(null);

      setPhotoPreview((currentPreview) => {
        if (currentPreview) {
          URL.revokeObjectURL(currentPreview);
        }

        return '';
      });

      setEditing(false);

      toast.succes(
        `Les informations de l'agent ont été enregistrées.${scanNote}`
      );
    } catch (err) {
      console.error(err);

      setSaveError(
        err?.message ||
        "Impossible d'enregistrer les modifications."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rf-page">
        <p className="rf-note" role="status">Chargement du profil...</p>
      </div>
    );
  }

  if (error || !agent) {
    return (
      <div className="rf-page">
        <button type="button" className="rf-back" onClick={() => navigate('/agents')}>
          <ArrowLeft size={18} />
          Retour aux agents
        </button>

        <div className="rf-card agents-empty" role="alert">
          <AlertCircle size={28} />
          <h1>Profil introuvable</h1>
          <p>{error || "Cet agent n'existe pas ou n'est plus disponible."}</p>
        </div>
      </div>
    );
  }

  const photoUrl = getEmployeePhotoUrl(agent.photo);
  const displayedPhoto = photoPreview || photoUrl;
  const age = ageAgent(agent.date_naissance);
  // Un agent parti n'accumule plus de service après son départ.
  const service = dureeService(agent.date_embauche, finDeService(agent));
  const sexe = agent.sexe === 'M' ? 'Masculin' : agent.sexe === 'F' ? 'Féminin' : agent.sexe;
  const naissance = [agent.date_naissance && formatJour(agent.date_naissance), agent.lieu_naissance]
    .filter(Boolean).join(' à ');
  const retraitePossible = retraite?.dateRetraite ? null : retraite?.datePossible;
  const depart = agent.date_depart || retraite?.dateRetraite;
  const delaiRetraite = retraitePossible ? delaiJusqua(retraitePossible) : '';
  const faits = [
    { Icone: Cake, label: 'Âge', valeur: age != null ? `${age} ans` : '—',
      detail: naissance && `${agent.sexe === 'F' ? 'Née' : 'Né'} le ${naissance}` },
    { Icone: Hourglass, label: 'Années de service', valeur: service ? libelleDuree(service) : '—',
      detail: agent.date_embauche && `${agent.sexe === 'F' ? 'Embauchée' : 'Embauché'} le ${formatJour(agent.date_embauche)}` },
    { Icone: Award, label: 'Grade', valeur: (agent.grade_libelle || agent.grade_code || '—').replace(/échelon$/, 'éch.'),
      detail: [agent.indice != null && `Indice ${agent.indice}`, agent.categorie && `catégorie ${agent.categorie}`].filter(Boolean).join(' · ') },
    { Icone: Palmtree, label: depart ? (retraite?.dateRetraite ? 'À la retraite depuis' : 'Départ') : 'Retraite possible',
      valeur: formatJour(depart || retraitePossible), detail: !depart && delaiRetraite ? `Dans ${delaiRetraite}` : '' },
  ];
  const sections = [
    {
      cle: 'identite', titre: 'Identité',
      items: [
        ['Nom', agent.nom],
        ['Prénom', agent.prenom],
        ['Sexe', sexe],
        ['Date de naissance', agent.date_naissance && formatJour(agent.date_naissance)],
        ['Lieu de naissance', agent.lieu_naissance],
        ['CIN', formatCin(agent.cin), 'mono'],
      ],
    },
    {
      cle: 'contact', titre: 'Contact et adresse',
      items: [
        ['Téléphone', agent.telephone],
        ['E-mail', agent.email_agent],
        ['Adresse', agent.adresse],
      ],
    },
    {
      cle: 'poste', titre: 'Poste actuel',
      items: [],
    },
  ];
  const estPersonnel = ['SPERS_AGENT', 'SPERS_CHEF'].includes(user?.role);
  const onglets = [
    ['dossier', 'Dossier'],
    ['competences', 'Profil complémentaire'],
    ...(estPersonnel ? [['emails', 'E-mails']] : []),
  ];
  const openCareer = () => navigate(`/carrieres/${agent.id}/analyse`);

  return (
    <div className="rf-page agent-fiche">
      <header className="fiche-tete">
        <div className={`rf-profile-photo avatar-type ${classeTypeEmploi(agent.type_emploi)}`}>
          <PersonPhoto
            src={photoUrl}
            alt={`Photo de ${formatName(agent)}`}
            initials={getEmployeeInitials(agent)}
          />
        </div>
        <div className="fiche-identite">
          <p className="rf-eyebrow">
            Dossier de l’agent
            <span className="rf-mono">{agent.matricule || 'Matricule non renseigné'}</span>
          </p>
          <h1><span>{agent.prenom}</span> {agent.nom}</h1>
          <div className="fiche-affectation">
            <TypeEmploiBadge type={agent.type_emploi} grand />
            <AgentPresence agent={agent} />
            <p>{[agent.poste || 'Poste non renseigné', agent.division, agent.service].filter(Boolean).join(' · ')}</p>
          </div>
        </div>
        <div className="fiche-actions">
          {estPersonnel && !agent.date_depart && (
            <details className="menu-plus">
              <summary className="rf-btn" aria-label="Autres actions"><Ellipsis size={16} aria-hidden="true" /></summary>
              <button type="button" onClick={(event) => {
                event.currentTarget.closest('details').open = false;
                setDepartOuvert(true);
              }}>
                <DoorOpen size={16} aria-hidden="true" />
                Enregistrer un départ
              </button>
            </details>
          )}
          <TelechargerCv employeId={agent.id} matricule={agent.matricule} className="rf-btn" />
          <button type="button" className="rf-btn" onClick={openEditModal}>
            <Pencil size={16} />
            Modifier
          </button>
          <a
            href={`/carrieres/${agent.id}/analyse`}
            className="rf-btn rf-btn-primary"
            onClick={(event) => {
              event.preventDefault();
              openCareer();
            }}
          >
            <ChartNoAxesColumn size={16} />
            Analyser la carrière
          </a>
        </div>
      </header>

      <dl className="rf-card fiche-faits">
        {faits.map(({ Icone, label, valeur, detail, long }) => (
          <div key={label}>
            <dt><Icone size={14} aria-hidden="true" />{label}</dt>
            <dd className={long && String(valeur).length > 14 ? 'is-long' : undefined}>{valeur}</dd>
            {detail && <dd className="fiche-fait-detail">{detail}</dd>}
          </div>
        ))}
      </dl>

      <div className="fiche-onglets" role="tablist" aria-label="Parties du dossier">
        {onglets.map(([cle, titre], index) => (
          <Fragment key={cle}>
          <button
            type="button"
            role="tab"
            id={`fiche-onglet-${cle}`}
            aria-controls={`fiche-${cle}`}
            aria-selected={onglet === cle}
            onClick={() => setOnglet(cle)}
          >
            {titre}
          </button>
          {/* La carrière et les documents ont leur propre page : l'onglet y mène. */}
          {index === 0 && (
            <>
              <Link to={`/carrieres/${agent.id}/analyse`}>Carrière</Link>
              <Link to={`/documents?employe=${agent.id}`}>Documents{nombreDocuments > 0 && <span>{nombreDocuments}</span>}</Link>
            </>
          )}
          </Fragment>
        ))}
      </div>

      <div className="fiche-colonnes" id="fiche-dossier" role="tabpanel" aria-labelledby="fiche-onglet-dossier" hidden={onglet !== 'dossier'}>
        <div className="fiche-principal">
          {manquants.length > 0 && (
            <section className="fiche-incomplet" aria-labelledby="profil-incomplet-titre">
              <AlertCircle size={18} aria-hidden="true" />
              <div>
                <h2 id="profil-incomplet-titre">Dossier incomplet</h2>
                <p>Il manque : {manquants.join(', ')}.</p>
              </div>
              <button type="button" className="rf-btn rf-btn-sm" onClick={openEditModal}>Compléter</button>
            </section>
          )}
          {sections.map(({ cle, titre, items }) => (
            <section className="rf-card fiche-bloc" aria-labelledby={`profil-${cle}`} key={cle}>
              <div className="fiche-bloc-tete">
                <h2 id={`profil-${cle}`}>{titre}</h2>
                {cle === 'identite' && (
                  <button type="button" className="fiche-bloc-modifier" onClick={openEditModal}><Pencil size={15} aria-hidden="true" />Modifier</button>
                )}
              </div>
              {cle === 'poste' && (
                <PosteMission
                  poste={agent.poste}
                  service={agent.service}
                  direction={agent.direction}
                  division={agent.division}
                  descriptionPoste={agent.description_poste}
                  descriptionService={agent.description_service}
                  descriptionDivision={agent.description_division}
                  lieuTravail={agent.lieu_travail}
                />
              )}
              {items.length > 0 && <dl className="fiche-champs">
                {items.map(([label, valeur, genre]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd className={genre === 'mono' ? 'rf-mono-plain' : undefined}>{valeur || '—'}</dd>
                  </div>
                ))}
              </dl>}
              {cle === 'identite' && (
                <PieceScanneeLinks cibleType="AGENT" cibleId={agent.id} refreshKey={scanRefresh} />
              )}
            </section>
          ))}
        </div>
        <aside className="fiche-cote">
          <ChefsAgent chefs={agent.chefs} dirige={agent.dirige} titre="Supérieurs hiérarchiques" />
          <FicheLaterale key={agent.id} agentId={agent.id} onNombre={setNombreDocuments} />
        </aside>
      </div>

      <div id="fiche-competences" role="tabpanel" aria-labelledby="fiche-onglet-competences" hidden={onglet !== 'competences'}>
        <ProfilComplementaireSection
          key={propositionComplement ? location.key : 'profil-complementaire'}
          cle={`agent-${agent.id}`}
          proposition={propositionComplement}
          ouvrirProposition={prefilled.length === 0}
          charger={() => getProfilComplementaire(agent.id)}
          enregistrer={(donnees) => saveProfilComplementaire(agent.id, donnees)}
          peutModifier={estPersonnel}
        />
      </div>

      {estPersonnel && (
        <div id="fiche-emails" role="tabpanel" aria-labelledby="fiche-onglet-emails" hidden={onglet !== 'emails'}>
          <EmailsAgent agentId={agent.id} />
        </div>
      )}

      {departOuvert && (
        <DepartAgent
          agent={agent}
          onClose={() => setDepartOuvert(false)}
          onDone={async (message) => {
            setDepartOuvert(false);
            toast.succes(message);
            setAgent(await getAgentById(id));
          }}
        />
      )}

      {editing && (
        <Fenetre
          titre="Modifier les informations"
          detail={`${formatName(agent)} · ${agent.matricule}`}
          occupee={saving}
          onClose={closeEditModal}
          pied={(
            <>
              <button type="button" className="rf-btn rf-btn-ghost" onClick={closeEditModal} disabled={saving}>Annuler</button>
              <button type="button" className="rf-btn rf-btn-primary" onClick={handleSave} disabled={saving}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </button>
            </>
          )}
        >
              {saveError && (
                <p className="rf-error" role="alert">{saveError}</p>
              )}

              {prefilled.length > 0 && (
                <p className="bandy-prefill-notice" role="status">
                  Band’IAkam a prérempli les champs surlignés en vert. Vérifiez-les,
                  puis enregistrez : rien n’est modifié avant.
                  {scan && ` La pièce « ${scan.name} » sera jointe à la fiche.`}
                </p>
              )}

              <div className="rf-dialog-grid">
                <div className={prefillClass('rf-field', 'nom', prefilled)}>
                  <label htmlFor="nom">Nom</label>
                  <input id="nom" name="nom" type="text" value={form.nom} onChange={handleChange} disabled={saving} />
                </div>

                <div className={prefillClass('rf-field', 'prenom', prefilled)}>
                  <label htmlFor="prenom">Prénom</label>
                  <input id="prenom" name="prenom" type="text" value={form.prenom} onChange={handleChange} disabled={saving} />
                </div>

                <div className={prefillClass('rf-field', 'sexe', prefilled)}>
                  <label htmlFor="sexe">Sexe</label>
                  <select id="sexe" name="sexe" value={form.sexe} onChange={handleChange} disabled={saving}>
                    <option value="">Sélectionner</option>
                    <option value="F">Féminin</option>
                    <option value="M">Masculin</option>
                  </select>
                </div>

                <div className={prefillClass('rf-field', 'telephone', prefilled)}>
                  <label htmlFor="telephone">Téléphone</label>
                  <PhoneField
                    value={form.telephone}
                    onChange={(telephone) =>
                      setForm((current) => ({ ...current, telephone }))
                    }
                    disabled={saving}
                  />
                </div>

                <div className="rf-field">
                  <label htmlFor="email">E-mail</label>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    maxLength={150}
                    autoComplete="off"
                    placeholder="nom@mef.gov.mg"
                    disabled={saving}
                    {...champProps('email')}
                  />
                  {erreur('email') && <small id="email-erreur" className="rf-field-error">{erreur('email')}</small>}
                </div>

                <div className={prefillClass('rf-field', 'cin', prefilled)}>
                  <label htmlFor="cin">CIN</label>
                  <input id="cin" name="cin" type="text" value={form.cin} onChange={handleChange} disabled={saving} />
                </div>

                <div className={prefillClass('rf-field', 'dateNaissance', prefilled)}>
                  <label htmlFor="dateNaissance">Date de naissance</label>
                  <input id="dateNaissance" name="dateNaissance" type="date" value={form.dateNaissance} max={new Date().toISOString().slice(0, 10)} onChange={handleChange} disabled={saving} />
                </div>

                <div className={prefillClass('rf-field rf-field-full', 'lieuNaissance', prefilled)}>
                  <label htmlFor="lieuNaissance">Lieu de naissance</label>
                  <VilleField
                    id="lieuNaissance"
                    name="lieuNaissance"
                    value={form.lieuNaissance}
                    onChange={handleChange}
                    disabled={saving}
                  />
                </div>

                <div className={prefillClass('rf-field rf-field-full', 'adresse', prefilled)}>
                  <span className="rf-label">Adresse</span>
                  <LocaliteField
                    selectedId={form.localiteResidenceId}
                    currentAddress={form.adresse}
                    onChange={(localiteResidenceId, adresse) =>
                      setForm((current) => ({
                        ...current,
                        localiteResidenceId: localiteResidenceId || '',
                        effacerLocaliteResidence: !localiteResidenceId,
                        adresse,
                      }))
                    }
                    disabled={saving}
                  />
                </div>

                <div className="rf-field rf-field-full">
                  <span className="rf-label">Photo de l’agent</span>
                  <label htmlFor="agent-photo-input" className="rf-upload">
                    <span className="rf-upload-icon">
                      {displayedPhoto ? (
                        <PersonPhoto
                          src={displayedPhoto}
                          alt={`Aperçu de ${formatName(agent)}`}
                          initials={<ImagePlus size={20} />}
                        />
                      ) : (
                        <ImagePlus size={20} />
                      )}
                    </span>
                    <span>
                      <strong>
                        {photoFile ? photoFile.name : 'Choisir une image'}
                      </strong>
                      <small>JPG, PNG ou WEBP · 5 Mo maximum</small>
                    </span>
                    <input
                      id="agent-photo-input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handlePhotoChange}
                      disabled={saving}
                    />
                  </label>
                </div>
              </div>

        </Fenetre>
      )}
    </div>
  );
}
