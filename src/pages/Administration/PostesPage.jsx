import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BriefcaseBusiness,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import {
  createPoste,
  deletePoste,
  getPostes,
  updatePoste,
} from '../../api/postes';

import { getServices } from '../../api/services';
import { getDivisions } from '../../api/divisions';
import { enregistrerExigences, getExigences } from '../../api/postes';
import ExigencesPosteEditeur from '../../components/organisation/ExigencesPosteEditeur';
import AfficherPlus, { useAfficherPlus } from '../../components/ui/AfficherPlus';
import { canManageReferentiels } from '../../utils/roles';

const EMPTY_FORM = {
  intitule: '',
  description: '',
  serviceId: '',
  divisionId: '',
  nombrePlaces: '1',
};

export default function PostesPage({ user }) {
  // Lecture pour tout compte SPERS actif ; écriture réservée au chef (API : 403 sinon).
  const canManage = canManageReferentiels(user);
  const navigate = useNavigate();

  const [postes, setPostes] = useState([]);
  const [services, setServices] = useState([]);
  const [divisions, setDivisions] = useState([]);

  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingPoste, setEditingPoste] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  // Les exigences du poste modifié (null : pas encore chargées, ou création d'un poste).
  const [exigences, setExigences] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] = useState(null);

  async function loadData() {
    try {
      const [postesData, servicesData, divisionsData] = await Promise.all([
        getPostes(),
        getServices(),
        getDivisions(),
      ]);

      setError('');
      setPostes(postesData);
      setServices(servicesData);
      setDivisions(divisionsData);
    } catch (err) {
      console.error(err);
      setError(
        err.message ||
          'Impossible de charger les données des postes.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, []);

  function resetForm() {
    setForm(EMPTY_FORM);
    setFormError('');
    setEditingPoste(null);
  }

  function openCreateForm() {
    setSuccess('');
    setError('');
    resetForm();
    setShowForm(true);
  }

  function openEditForm(poste) {
    setSuccess('');
    setError('');
    setFormError('');

    setEditingPoste(poste);
    setExigences(null);
    getExigences(poste.id)
      .then((liste) => setExigences(liste.map(({ type, valeur, niveau, indispensable }) => ({
        type, valeur: valeur || '', niveau: niveau || '', indispensable: Boolean(indispensable),
      }))))
      .catch(() => setExigences([]));

    setForm({
      intitule: poste.intitule || '',
      description: poste.description || '',
      nombrePlaces: String(poste.nombre_places ?? 1),
      serviceId: poste.service_id
        ? String(poste.service_id)
        : '',
      divisionId: poste.division_id ? String(poste.division_id) : '',
    });

    setShowForm(true);
  }

  function closeForm() {
    if (saving) {
      return;
    }

    setShowForm(false);
    resetForm();
  }

  // Un seul choix : la division (le service suit), ou le service lui-même pour un poste de chef.
  const rattachement = form.divisionId ? `d:${form.divisionId}` : form.serviceId ? `s:${form.serviceId}` : '';
  function choisirRattachement(event) {
    const [genre, id] = event.target.value.split(':');
    const division = genre === 'd' ? divisions.find((item) => String(item.id) === id) : null;
    setForm((current) => ({
      ...current,
      serviceId: division ? String(division.service_id) : id || '',
      divisionId: division ? id : '',
    }));
  }
  const serviceChoisiADesDivisions = !form.divisionId && form.serviceId
    && divisions.some((division) => String(division.service_id) === form.serviceId);

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
      // Changer de service retire la division, qui appartient à l'ancien service.
      ...(name === 'serviceId' && value !== current.serviceId ? { divisionId: '' } : {}),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setFormError('');
    setSuccess('');
    setError('');

    const intitule = form.intitule.trim();
    const description = form.description.trim();
    const serviceId = Number(form.serviceId);

    if (!intitule) {
      setFormError("L'intitulé du poste est obligatoire.");
      return;
    }

    if (intitule.length > 150) {
      setFormError(
        "L'intitulé du poste ne doit pas dépasser 150 caractères."
      );
      return;
    }

    if (!form.serviceId || !Number.isInteger(serviceId)) {
      setFormError('Veuillez choisir la division du poste.');
      return;
    }

    try {
      setSaving(true);

      if (editingPoste) {
        await updatePoste(editingPoste.id, {
          intitule,
          description,
          serviceId,
          divisionId: form.divisionId ? Number(form.divisionId) : null,
          nombrePlaces: Number(form.nombrePlaces) || 1,
        });
        if (exigences) {
          await enregistrerExigences(editingPoste.id, exigences);
        }

        setSuccess('Le poste a été modifié avec succès.');
      } else {
        await createPoste({
          intitule,
          description,
          serviceId,
          divisionId: form.divisionId ? Number(form.divisionId) : null,
          nombrePlaces: Number(form.nombrePlaces) || 1,
        });

        setSuccess('Le poste a été créé avec succès.');
      }

      setShowForm(false);
      resetForm();

      await loadData();
    } catch (err) {
      console.error(err);

      setFormError(
        err.message ||
          'Une erreur est survenue lors de l’enregistrement.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(poste) {
    const confirmed = window.confirm(
      `Voulez-vous vraiment supprimer le poste « ${poste.intitule} » ?`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(poste.id);
      setSuccess('');
      setError('');

      await deletePoste(poste.id);

      setSuccess('Le poste a été supprimé avec succès.');

      await loadData();
    } catch (err) {
      console.error(err);

      setError(
        err.message ||
          'Impossible de supprimer ce poste.'
      );
    } finally {
      setDeletingId(null);
    }
  }

  const filteredPostes = useMemo(() => postes.filter((poste) => {
    const value = search.trim().toLowerCase();

    if (!value) {
      return true;
    }

    return (
      poste.intitule?.toLowerCase().includes(value) ||
      poste.description?.toLowerCase().includes(value) ||
      poste.code_service?.toLowerCase().includes(value) ||
      poste.service?.toLowerCase().includes(value) ||
      poste.division?.toLowerCase().includes(value) ||
      poste.direction?.toLowerCase().includes(value)
    );
  }), [postes, search]);
  const pagination = useAfficherPlus(filteredPostes);

  return (
    <div className="administration-page rf-page">
      <header className="administration-page-header">
        <div>
          <button
            type="button"
            className="administration-back-button"
            onClick={() => navigate('/administration')}
          >
            <ArrowLeft size={17} />
            Administration
          </button>

          <span className="administration-eyebrow">
            ORGANISATION
          </span>

          <h1>Postes</h1>

          <p>
            Consultez et gérez les postes définis dans
            l'organisation du MEF.
          </p>
        </div>

        <div className="administration-header-icon">
          <BriefcaseBusiness
            size={24}
            strokeWidth={1.7}
          />
        </div>
      </header>

      <div className="administration-toolbar">
        <div className="administration-search">
          <Search size={17} />

          <input
            type="search"
            placeholder="Rechercher un poste..."
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
          />
        </div>

        {canManage && (
          <button
            type="button"
            className="administration-primary-button"
            onClick={openCreateForm}
          >
            <Plus size={17} />
            Nouveau poste
          </button>
        )}
      </div>

      {success && (
        <div className="adm-succes"
        >
          <Check size={17} />
          {success}
        </div>
      )}

      {!loading && error && (
        <div
          className="administration-state administration-state-error"
        >
          {error}
        </div>
      )}

      {loading && (
        <div className="administration-state">
          Chargement des postes...
        </div>
      )}

      {!loading &&
        !error &&
        filteredPostes.length === 0 && (
          <div className="administration-state">
            {search.trim()
              ? 'Aucun poste ne correspond à votre recherche.'
              : 'Aucun poste trouvé.'}
          </div>
        )}

      {!loading &&
        filteredPostes.length > 0 && (
          <div className="administration-list">
            {pagination.visibles.map((poste) => (
              <article
                key={poste.id}
                className="administration-list-card"
              >
                <div className="administration-list-icon">
                  <BriefcaseBusiness
                    size={20}
                    strokeWidth={1.7}
                  />
                </div>

                <div className="administration-list-content">
                  <h2>
                    {poste.intitule ||
                      'Poste sans intitulé'}
                  </h2>

                  <p>
                    {poste.description ||
                      'Aucune description disponible.'}
                  </p>

                  <span className="administration-list-meta">
                    {poste.nombre_places ?? 1} place{(poste.nombre_places ?? 1) > 1 ? 's' : ''}
                  </span>

                  {poste.division && (
                    <span className="administration-list-meta">{poste.division}</span>
                  )}
                  {poste.service && (
                    <span className="administration-list-meta">
                      {poste.code_service
                        ? `${poste.code_service} — ${poste.service}`
                        : poste.service}
                    </span>
                  )}

                  {poste.direction && (
                    <span className="administration-list-meta">
                      {poste.direction}
                    </span>
                  )}
                </div>

                <div className="adm-actions"
                >
                  {canManage && (
                    <button className="adm-icon-btn"
                      type="button"
                      title="Modifier"
                      onClick={() =>
                        openEditForm(poste)
                      }
                    >
                      <Pencil size={16} />
                    </button>
                  )}

                  {canManage && (
                    <button className="adm-icon-btn is-danger"
                      type="button"
                      title="Supprimer"
                      disabled={deletingId === poste.id}
                      onClick={() =>
                        handleDelete(poste)
                      }
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      {!loading && filteredPostes.length > 0 && (
        <AfficherPlus pagination={pagination} libelle="postes" />
        )}

      {showForm && (
        <div
          role="dialog"
          className="adm-backdrop"
          aria-modal="true"
          aria-labelledby="poste-form-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeForm();
            }
          }}
        >
          <div
            className="adm-modal"
          >
            <div className="adm-modal-tete"
            >
              <div>
                <span className="administration-eyebrow">
                  ORGANISATION
                </span>

                <h2
                  id="poste-form-title"
                >
                  {editingPoste
                    ? 'Modifier le poste'
                    : 'Nouveau poste'}
                </h2>

                <p
                >
                  {editingPoste
                    ? 'Modifiez les informations du poste.'
                    : 'Ajoutez un nouveau poste à l’organisation.'}
                </p>
              </div>

              <button className="rf-icon-btn"
                type="button"
                aria-label="Fermer"
                onClick={closeForm}
                disabled={saving}
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="adm-champs"
              >
                {formError && (
                  <div className="adm-erreur"
                  >
                    {formError}
                  </div>
                )}

                <label className="adm-champ"
                >
                  <span
                  >
                    Intitulé du poste
                  </span>

                  <input
                    type="text"
                    name="intitule"
                    value={form.intitule}
                    onChange={handleChange}
                    maxLength={150}
                    placeholder="Ex. Gestionnaire de dossiers"
                    required
                  />

                  <span className="adm-champ-compteur"
                  >
                    {form.intitule.length}/150
                  </span>
                </label>

                <label className="adm-champ">
                  <span>Rattachement</span>
                  <select
                    name="rattachement"
                    value={rattachement}
                    onChange={choisirRattachement}
                    required
                  >
                    <option value="">Sélectionner une division</option>
                    {services.map((service) => {
                      const divisionsDuService = divisions
                        .filter((division) => String(division.service_id) === String(service.id))
                        .sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'fr'));
                      return (
                        <optgroup key={service.id} label={service.code ? `${service.code} — ${service.nom}` : service.nom}>
                          {divisionsDuService.map((division) => (
                            <option key={division.id} value={`d:${division.id}`}>{division.nom}</option>
                          ))}
                          <option value={`s:${service.id}`}>
                            {divisionsDuService.length > 0
                              ? 'Le service lui-même (chef de service, directeur)'
                              : 'Le service (aucune division)'}
                          </option>
                        </optgroup>
                      );
                    })}
                  </select>
                  {serviceChoisiADesDivisions && (
                    <small className="adm-champ-aide">
                      Ce service a des divisions : un poste d’agent s’enregistre dans sa division.
                      Rattachez au service seulement le poste du chef de service ou du directeur.
                    </small>
                  )}
                </label>

                <label className="adm-champ">
                  <span>
                    Nombre de places
                  </span>
                  <input
                    type="number"
                    name="nombrePlaces"
                    min="1"
                    max="500"
                    value={form.nombrePlaces}
                    onChange={handleChange}
                    required
                  />
                </label>

                <label className="adm-champ"
                >
                  <span
                  >
                    Description
                  </span>

                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    rows={4}
                    placeholder="Décrivez brièvement le rôle et les missions du poste..."
                  />
                </label>
                {editingPoste && (
                  exigences
                    ? <ExigencesPosteEditeur exigences={exigences} onChange={setExigences} disabled={saving} />
                    : <p className="rf-note">Chargement des exigences…</p>
                )}
              </div>

              <div className="adm-modal-actions"
              >
                <button className="rf-btn"
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="administration-primary-button"
                >
                  <Check size={17} />

                  {saving
                    ? 'Enregistrement...'
                    : editingPoste
                      ? 'Enregistrer les modifications'
                      : 'Créer le poste'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
