import PosteMission from '../../components/agents/PosteMission';
import ChefsAgent from '../../components/agents/ChefsAgent';
import { useEffect, useState } from 'react';
import {
  CalendarDays,
  ImagePlus,
  Lock,
  Mail,
  ShieldCheck,
  Upload,
  UserRound,
} from 'lucide-react';

import {
  getProfil,
  updateProfil,
  uploadProfilPhoto,
} from '../../api/profil';
import { getEmployeePhotoUrl } from '../../utils/employee';
import EmployeePhoto from '../../components/EmployeePhoto';
import { changerMotDePasse } from '../../api/utilisateurs';
import LocaliteField from '../../components/forms/LocaliteField';
import PhoneField from '../../components/forms/PhoneField';
import VilleField from '../../components/forms/VilleField';
import { isPhoneNumberValid } from '../../utils/phone';
import { gradeLabel } from '../../utils/parcours';
import { erreurEmail } from '../../utils/validationAgent';
import ProfilComplementaireSection from '../../components/agents/ProfilComplementaireSection';
import TelechargerCv from '../../components/agents/TelechargerCv';
import { getMonProfilComplementaire, saveMonProfilComplementaire } from '../../api/profilComplementaire';

function formatDate(value) {
  if (!value) {
    return '—';
  }

  const datePart = String(value).slice(0, 10);
  const [year, month, day] = datePart.split('-');

  if (!year || !month || !day) {
    return '—';
  }

  return `${day}/${month}/${year}`;
}

function formatName(profil) {
  return `${profil?.prenom || ''} ${profil?.nom || ''}`.trim();
}

function toDateInput(value) {
  return value ? String(value).slice(0, 10) : '';
}

function toPersonalForm(profil = {}) {
  return {
    nom: profil.nom || '',
    prenom: profil.prenom || '',
    sexe: profil.sexe || '',
    cin: profil.cin || '',
    dateNaissance: toDateInput(profil.date_naissance),
    lieuNaissance: profil.lieu_naissance || '',
    adresse: profil.adresse || '',
    localiteResidenceId: profil.localite_residence_id || '',
    effacerLocaliteResidence: false,
    telephone: profil.telephone || '',
    // L'adresse e-mail de l'agent, distincte de celle du compte de connexion.
    email: profil.email_agent || '',
  };
}

/** Un champ modifiable : libellé au-dessus, icône facultative dans la case. */
function Champ({ label, icon: Icon, large = false, children }) {
  return (
    <div className={`rf-field${large ? ' rf-field-full' : ''}${Icon ? ' champ-icone' : ''}`}>
      <label>
        <span>{label}</span>
        {Icon && <Icon size={16} aria-hidden="true" />}
        {children}
      </label>
    </div>
  );
}

export default function ProfilPage({ user, onUserUpdated }) {
  const [profil, setProfil] = useState(null);
  const [loading, setLoading] = useState(Boolean(user?.userId));
  const [error, setError] = useState(
    user?.userId ? '' : 'Utilisateur non identifié.'
  );

  const [motDePasseOuvert, setMotDePasseOuvert] = useState(false);
  const [form, setForm] = useState(toPersonalForm);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoSaving, setPhotoSaving] = useState(false);

  const [ancienMotDePasse, setAncienMotDePasse] = useState('');
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('');
  const [confirmationMotDePasse, setConfirmationMotDePasse] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadProfil() {
      setLoading(true);
      setError('');

      try {
        const result = await getProfil(user?.userId);

        if (!cancelled) {
          setProfil(result);
          setForm(toPersonalForm(result));
        }
      } catch (err) {
        console.error(err);

        if (!cancelled) {
          setError(
            err?.message ||
            'Impossible de charger votre profil.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    if (user?.userId) {
      loadProfil();
    }

    return () => {
      cancelled = true;
    };
  }, [user?.userId]);

  useEffect(() => {
    return () => {
      if (photoPreview) {
        URL.revokeObjectURL(photoPreview);
      }
    };
  }, [photoPreview]);

  function handlePersonalChange(event) {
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

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedTypes.includes(file.type)) {
      setSaveError('Format non autorisé. Utilisez JPG, PNG ou WEBP.');
      event.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setSaveError('La photo ne doit pas dépasser 5 Mo.');
      event.target.value = '';
      return;
    }

    setSaveError('');
    setSaveMessage('');
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    event.target.value = '';
  }

  async function handleSaveProfil() {
    const emailInvalide = erreurEmail(form.email);
    if (emailInvalide) {
      setSaveError(emailInvalide);
      return;
    }
    if (!isPhoneNumberValid(form.telephone)) {
      setSaveError(
        'Le numéro de téléphone est invalide. Vérifiez le pays, l’indicatif et le nombre de chiffres.'
      );
      return;
    }

    setSaving(true);
    setSaveMessage('');
    setSaveError('');

    try {
      await updateProfil(user?.userId, form);
      const refreshedProfil = await getProfil(user?.userId);

      setProfil(refreshedProfil);
      setForm(toPersonalForm(refreshedProfil));
      setSaveMessage('Vos informations personnelles ont été mises à jour.');
    } catch (err) {
      console.error(err);

      setSaveError(
        err?.message ||
        'Impossible de modifier vos informations personnelles.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePhoto() {
    if (!photoFile) {
      return;
    }

    setPhotoSaving(true);
    setSaveMessage('');
    setSaveError('');

    try {
      const result = await uploadProfilPhoto(user?.userId, photoFile);

      setProfil((current) => ({
        ...current,
        photo: result?.photo || current.photo,
      }));
      if (result?.photo) {
        onUserUpdated?.({ photo: result.photo });
      }
      setPhotoFile(null);
      setPhotoPreview('');
      setSaveMessage('Votre photo de profil a été mise à jour.');
    } catch (err) {
      console.error(err);

      setSaveError(
        err?.message ||
        'Impossible de modifier votre photo de profil.'
      );
    } finally {
      setPhotoSaving(false);
    }
  }

    async function handleChangePassword() {
  setPasswordSaving(true);
  setPasswordMessage('');
  setPasswordError('');

  if (!ancienMotDePasse || !nouveauMotDePasse || !confirmationMotDePasse) {
    setPasswordError(
      'Tous les champs du mot de passe sont obligatoires.'
    );
    setPasswordSaving(false);
    return;
  }

  if (nouveauMotDePasse !== confirmationMotDePasse) {
    setPasswordError(
      'La confirmation du nouveau mot de passe ne correspond pas.'
    );
    setPasswordSaving(false);
    return;
  }

  try {
    const result = await changerMotDePasse(
      user?.userId,
      ancienMotDePasse,
      nouveauMotDePasse
    );

    setPasswordMessage(
      result?.message ||
      'Mot de passe modifié avec succès.'
    );

    setAncienMotDePasse('');
    setNouveauMotDePasse('');
    setConfirmationMotDePasse('');
  } catch (err) {
    console.error(err);

    setPasswordError(
      err?.message ||
      'Impossible de modifier votre mot de passe.'
    );
  } finally {
    setPasswordSaving(false);
  }
}
  function handleCancelEdit() {
    setForm(toPersonalForm(profil));
    setSaveMessage('');
    setSaveError('');
  }
  if (loading) {
    return (
      <div className="profil-page">
        <div className="profil-loading">
          Chargement de votre profil...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="profil-page">
        <section className="profil-error">
          <ShieldCheck size={24} />

          <div>
            <h1>Mon profil</h1>
            <p>{error}</p>
          </div>
        </section>
      </div>
    );
  }

  if (!profil) {
    return null;
  }

  const photoUrl = getEmployeePhotoUrl(profil.photo);
  const displayedPhoto = photoPreview || photoUrl;
  const nomComplet = formatName(profil);

  return (
    <div className="profil-page rf-page">
      <section className="rf-card profil-entete">
        <div className="profil-avatar-wrapper">
          <div className="profil-avatar">
            {displayedPhoto ? (
              <EmployeePhoto
                src={displayedPhoto}
                alt={`Photo de ${nomComplet}`}
              />
            ) : (
              <span className="profil-avatar-initials" aria-hidden="true">
                {`${profil.prenom?.[0] || ''}${profil.nom?.[0] || ''}`.toUpperCase() || <UserRound size={38} />}
              </span>
            )}
          </div>

          <label
            htmlFor="profil-photo-input"
            className="profil-photo-button"
            aria-label="Choisir une photo de profil"
            title="Choisir une photo de profil"
          >
            <ImagePlus size={15} />
          </label>

          <input
            id="profil-photo-input"
            className="profil-photo-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handlePhotoChange}
            disabled={photoSaving || saving}
          />
        </div>

        <div className="profil-entete-texte">
          <p className="rf-eyebrow">Mon profil</p>
          <h1>{nomComplet || 'Agent'}</h1>
          <p>
            <span className="rf-tag">{profil.poste || 'Poste non renseigné'}</span>
            Compte lié au matricule <code>{profil.matricule || 'non renseigné'}</code>
          </p>
        </div>
        {profil.id && <TelechargerCv employeId={profil.id} matricule={profil.matricule} className="rf-btn" />}
      </section>

      {photoFile && (
        <div className="profil-photo-pending">
          <span>{photoFile.name}</span>
          <div>
            <button
              type="button"
              className="profil-cancel-button"
              onClick={() => {
                setPhotoFile(null);
                setPhotoPreview('');
                setSaveError('');
              }}
              disabled={photoSaving}
            >
              Annuler
            </button>
            <button
              type="button"
              className="profil-save-button"
              onClick={handleSavePhoto}
              disabled={photoSaving}
            >
              <Upload size={14} />
              {photoSaving ? 'Envoi...' : 'Enregistrer la photo'}
            </button>
          </div>
        </div>
      )}

      <div className="profil-colonnes">
        <div className="profil-colonne">
          <form className="rf-card profil-bloc" onSubmit={(event) => { event.preventDefault(); handleSaveProfil(); }}>
            <div className="profil-bloc-tete">
              <div>
                <h2>Identité et coordonnées</h2>
                <p>Ce que vous pouvez modifier vous-même</p>
              </div>
            </div>
            <div className="rf-grid">
              <Champ label="Nom"><input name="nom" value={form.nom} maxLength={100} onChange={handlePersonalChange} disabled={saving} /></Champ>
              <Champ label="Prénom"><input name="prenom" value={form.prenom} maxLength={100} onChange={handlePersonalChange} disabled={saving} /></Champ>
              <Champ label="Date de naissance" icon={CalendarDays}>
                <input name="dateNaissance" type="date" value={form.dateNaissance} onChange={handlePersonalChange} disabled={saving} />
              </Champ>
              <div className="rf-field">
                <label htmlFor="profil-lieu-naissance">Lieu de naissance</label>
                <VilleField id="profil-lieu-naissance" name="lieuNaissance" value={form.lieuNaissance}
                  onChange={handlePersonalChange} disabled={saving} />
              </div>
              <Champ label="Sexe">
                <select name="sexe" value={form.sexe} onChange={handlePersonalChange} disabled={saving}>
                  <option value="">Sélectionner</option>
                  <option value="F">Féminin</option>
                  <option value="M">Masculin</option>
                </select>
              </Champ>
              <Champ label="CIN"><input name="cin" value={form.cin} maxLength={30} onChange={handlePersonalChange} disabled={saving} /></Champ>
              <div className="rf-field" role="group" aria-label="Téléphone">
                <span className="champ-libelle">Téléphone</span>
                <PhoneField value={form.telephone} disabled={saving}
                  onChange={(telephone) => setForm((current) => ({ ...current, telephone }))} />
              </div>
              <Champ label="Adresse e-mail" icon={Mail}>
                <input name="email" type="email" value={form.email} maxLength={150} onChange={handlePersonalChange} disabled={saving} />
              </Champ>
              <div className="rf-field rf-field-full" role="group" aria-label="Adresse">
                <span className="champ-libelle">Adresse</span>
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
            </div>
            {saveMessage && <p className="profil-save-message" role="status">{saveMessage}</p>}
            {saveError && <p className="profil-save-error" role="alert">{saveError}</p>}
            <div className="profil-bloc-pied">
              <button type="button" className="rf-btn rf-btn-ghost" onClick={handleCancelEdit} disabled={saving}>Annuler</button>
              <button type="submit" className="rf-btn rf-btn-primary" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
            </div>
          </form>

          <section className="rf-card profil-bloc">
            <div className="profil-bloc-tete">
              <h2>Informations administratives</h2>
              <span className="profil-lecture"><Lock size={14} aria-hidden="true" /> Lecture seule</span>
            </div>
            <dl className="rf-dl">
              {[
                ['Matricule', profil.matricule, true],
                ['Type d’emploi', profil.type_emploi],
                ['Catégorie', profil.categorie],
                ['Corps', profil.corps],
                ['Grade', gradeLabel(profil.grade_libelle, profil.grade_code)],
                ['Classe', profil.classe],
                ['Échelon', profil.echelon],
                ['Indice', profil.indice, true],
                ['Date d’embauche', formatDate(profil.date_embauche), true],
                ['Direction', profil.direction],
                ['Service', profil.service],
                ['Division', profil.division],
                ['Poste', profil.poste],
                ['Lieu de travail', profil.lieu_travail],
              ].map(([label, valeur, code]) => (
                <div key={label}><dt>{label}</dt><dd className={code ? 'is-code' : undefined}>{valeur ?? '—'}</dd></div>
              ))}
            </dl>
            <PosteMission
              poste={profil.poste}
              service={profil.service}
              direction={profil.direction}
              division={profil.division}
              descriptionPoste={profil.description_poste}
              descriptionService={profil.description_service}
              descriptionDivision={profil.description_division}
            />
          </section>

      <ProfilComplementaireSection
        cle="moi"
        charger={getMonProfilComplementaire}
        enregistrer={saveMonProfilComplementaire}
        peutModifier
      />

        </div>

        <div className="profil-colonne">
          <div className="rf-card profil-superieurs">
            <ChefsAgent chefs={profil.chefs} dirige={profil.dirige} titre="Mes supérieurs" />
          </div>

          <section className="rf-card profil-bloc">
            <div className="profil-bloc-tete"><h2>Informations de connexion</h2></div>
            <dl className="rf-dl is-colonne">
              <div><dt>Adresse de connexion</dt><dd>{profil.email || '—'}</dd></div>
              <div><dt>Compte lié</dt><dd>{nomComplet} · {profil.matricule}</dd></div>
            </dl>
            <button type="button" className="rf-btn profil-mot-de-passe" aria-expanded={motDePasseOuvert}
              onClick={() => setMotDePasseOuvert((ouvert) => !ouvert)}>
              <Lock size={16} aria-hidden="true" /> Modifier mon mot de passe
            </button>
            {motDePasseOuvert && (
              <form onSubmit={(event) => { event.preventDefault(); handleChangePassword(); }}>
  <div className="profil-password-form">

    <div className="profil-password-field">
      <label htmlFor="ancien-mot-de-passe">
        Mot de passe actuel
      </label>

      <input
        id="ancien-mot-de-passe"
        type="password"
        value={ancienMotDePasse}
        onChange={(event) => setAncienMotDePasse(event.target.value)}
        autoComplete="current-password"
        disabled={passwordSaving}
      />
    </div>

    <div className="profil-password-field">
      <label htmlFor="nouveau-mot-de-passe">
        Nouveau mot de passe
      </label>

      <input
        id="nouveau-mot-de-passe"
        type="password"
        value={nouveauMotDePasse}
        onChange={(event) => setNouveauMotDePasse(event.target.value)}
        autoComplete="new-password"
        disabled={passwordSaving}
      />
    </div>

    <div className="profil-password-field">
      <label htmlFor="confirmation-mot-de-passe">
        Confirmer le nouveau mot de passe
      </label>

      <input
        id="confirmation-mot-de-passe"
        type="password"
        value={confirmationMotDePasse}
        onChange={(event) => setConfirmationMotDePasse(event.target.value)}
        autoComplete="new-password"
        disabled={passwordSaving}
      />
    </div>

  </div>

  {passwordMessage && (
    <div className="profil-save-message">
      {passwordMessage}
    </div>
  )}

  {passwordError && (
    <div className="profil-save-error">
      {passwordError}
    </div>
  )}

                <button type="submit" className="rf-btn rf-btn-primary" disabled={passwordSaving}>
                  {passwordSaving ? 'Modification…' : 'Enregistrer le mot de passe'}
                </button>
              </form>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
