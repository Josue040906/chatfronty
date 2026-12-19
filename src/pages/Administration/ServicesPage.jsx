import { useEffect, useState } from 'react';
import {
  Check,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';

import {
  getServices,
  createService,
  updateService,
  deleteService,
} from '../../api/services';

import { getStructure } from '../../api/organisation';
import { getDirections } from '../../api/directions';
import { canManageReferentiels } from '../../utils/roles';

const EMPTY_FORM = {
  code: '',
  nom: '',
  description: '',
  directionId: '',
};

export default function ServicesPage({ user }) {
  // Lecture pour tout compte SPERS actif ; écriture réservée au chef (API : 403 sinon).
  const canManage = canManageReferentiels(user);

  const [services, setServices] = useState([]);
  const [directions, setDirections] = useState([]);
  // Par service : son chef en poste et son nombre de divisions (facultatif à l'affichage).
  const [organisation, setOrganisation] = useState(new Map());

  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const [deletingId, setDeletingId] = useState(null);

  async function loadData() {
    try {
      const [servicesData, directionsData] = await Promise.all([
        getServices(),
        getDirections(),
      ]);

      setError('');
      setServices(servicesData);
      setDirections(directionsData);
    } catch (err) {
      console.error(err);
      setError(
        err?.message ||
          'Impossible de charger les services.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
    getStructure().then((structure) => setOrganisation(new Map(structure
      .flatMap((direction) => direction.services)
      .map((service) => [String(service.id), {
        divisions: service.divisions.length,
        chef: [service.chef?.agent?.prenom, service.chef?.agent?.nom].filter(Boolean).join(' '),
      }])))).catch(() => {});
  }, []);

  function openCreateModal() {
    setEditingService(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setSuccess('');
    setModalOpen(true);
  }

  function openEditModal(service) {
    setEditingService(service);

    setForm({
      code: service.code || service.code_service || '',
      nom: service.nom || '',
      description: service.description || '',
      directionId:
        service.direction_id !== null &&
        service.direction_id !== undefined
          ? String(service.direction_id)
          : '',
    });

    setFormError('');
    setSuccess('');
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) {
      return;
    }

    setModalOpen(false);
    setEditingService(null);
    setForm(EMPTY_FORM);
    setFormError('');
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  }

  function validateForm() {
    const code = form.code.trim();
    const nom = form.nom.trim();

    if (!code) {
      return 'Le code du service est obligatoire.';
    }

    if (code.length > 50) {
      return 'Le code du service ne doit pas dépasser 50 caractères.';
    }

    if (!nom) {
      return 'Le nom du service est obligatoire.';
    }

    if (nom.length > 200) {
      return 'Le nom du service ne doit pas dépasser 200 caractères.';
    }

    if (
      form.directionId &&
      !Number.isInteger(Number(form.directionId))
    ) {
      return 'La direction sélectionnée est invalide.';
    }

    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setFormError('');
    setSuccess('');

    const validationError = validateForm();

    if (validationError) {
      setFormError(validationError);
      return;
    }

    const payload = {
      code: form.code.trim(),
      nom: form.nom.trim(),
      description: form.description.trim() || null,
      directionId: form.directionId
        ? Number(form.directionId)
        : null,
    };

    try {
      setSaving(true);

      if (editingService) {
        await updateService(editingService.id, payload);

        setSuccess('Service modifié avec succès.');
      } else {
        await createService(payload);

        setSuccess('Service créé avec succès.');
      }

      await loadData();

      setModalOpen(false);
      setEditingService(null);
      setForm(EMPTY_FORM);
      setFormError('');
    } catch (err) {
      console.error(err);

      setFormError(
        err?.message ||
          `Impossible de ${
            editingService ? 'modifier' : 'créer'
          } le service.`
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(service) {
    const confirmed = window.confirm(
      `Voulez-vous vraiment supprimer le service « ${
        service.nom || service.code || 'ce service'
      } » ?`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(service.id);
      setError('');
      setSuccess('');

      await deleteService(service.id);

      setSuccess('Service supprimé avec succès.');

      await loadData();
    } catch (err) {
      console.error(err);

      setError(
        err?.message ||
          'Impossible de supprimer ce service.'
      );
    } finally {
      setDeletingId(null);
    }
  }

  const filteredServices = services.filter((service) => {
    const value = search.trim().toLowerCase();

    if (!value) {
      return true;
    }

    return (
      service.code?.toLowerCase().includes(value) ||
      service.code_service?.toLowerCase().includes(value) ||
      service.nom?.toLowerCase().includes(value) ||
      service.description?.toLowerCase().includes(value) ||
      service.direction?.toLowerCase().includes(value)
    );
  });

  return (
    <div className="administration-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Paramétrage · Organisation</p>
          <h1 className="rf-title">Services</h1>
        </div>
        {canManage && (
          <button type="button" className="rf-btn rf-btn-primary" onClick={openCreateModal}>
            <Plus size={16} aria-hidden="true" />
            Nouveau service
          </button>
        )}
      </header>

      <label className="rf-search referentiel-recherche">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          placeholder="Rechercher un service…"
          aria-label="Rechercher un service"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>

      {success && (
  <div className="adm-succes"
  >
    <Check size={17} />
    {success}
  </div>
)}

      {loading && (
        <div className="administration-state">
          Chargement des services...
        </div>
      )}

      {!loading && error && (
        <div className="administration-state administration-state-error">
          {error}
        </div>
      )}

      {!loading &&
        !error &&
        filteredServices.length === 0 && (
          <div className="administration-state">
            Aucun service trouvé.
          </div>
        )}

      {!loading &&
        !error &&
        filteredServices.length > 0 && (
          <div className="rf-list tableau referentiel is-services">
            <div className="tableau-tete" aria-hidden="true"><span>Code</span><span>Service</span><span>Divisions</span></div>
            {filteredServices.map((service) => {
              const details = organisation.get(String(service.id));
              return (
                <button
                  type="button"
                  key={service.id}
                  className={`tableau-ligne${editingService?.id === service.id ? ' is-selected' : ''}`}
                  disabled={!canManage || deletingId === service.id}
                  onClick={() => openEditModal(service)}
                  aria-label={`Modifier ${service.nom}`}
                >
                  <span className="rf-mono referentiel-code">{service.code || service.code_service || '—'}</span>
                  <span className="tableau-textes">
                    <strong>{service.nom || 'Service sans nom'}</strong>
                    <small>{service.direction || 'Non rattaché'} · {details?.chef || 'Non désigné'}</small>
                  </span>
                  <span className="rf-mono">{details?.divisions ?? '—'}</span>
                </button>
              );
            })}
          </div>
        )}

      {modalOpen && (
        <div
          className="adm-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div className="adm-modal" role="dialog" aria-modal="true" aria-labelledby="service-form-title">
            <div className="adm-modal-head">
              <div>
                <p className="rf-eyebrow">{editingService ? `Service · ${editingService.code || ''}` : 'Organisation'}</p>
                <h2 id="service-form-title">{editingService ? 'Modifier le service' : 'Nouveau service'}</h2>
              </div>
              <button type="button" className="rf-icon-btn" aria-label="Fermer" onClick={closeModal} disabled={saving}>
                <X size={18} />
              </button>
            </div>

            {formError && (
              <div
                className="administration-state administration-state-error"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="adm-champs"
              >
                <label>
                  <span
                  >
                    Nom du service
                  </span>

                  <input
                    type="text"
                    name="nom"
                    value={form.nom}
                    onChange={handleChange}
                    maxLength={200}
                    placeholder="Nom du service"
                    disabled={saving}
                  />
                </label>

                <label>
                  <span
                  >
                    Code
                  </span>

                  <input
                    type="text"
                    name="code"
                    value={form.code}
                    onChange={handleChange}
                    maxLength={50}
                    placeholder="Ex. DRH-SERV"
                    disabled={saving}
                  />
                </label>

                <label>
                  <span
                  >
                    Rattachement
                  </span>

                  <select
                    name="directionId"
                    value={form.directionId}
                    onChange={handleChange}
                    disabled={saving}
                  >
                    <option value="">
                      Aucune direction (service non rattaché)
                    </option>

                    {directions.map((direction) => (
                      <option
                        key={direction.id}
                        value={direction.id}
                      >
                        {direction.nom}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span
                  >
                    Missions
                  </span>

                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    rows={4}
                    placeholder="Description du service..."
                    disabled={saving}
                  />
                </label>
              </div>

              <div className="adm-modal-actions">
                {editingService && (
                  <button type="button" className="rf-btn tiroir-supprimer" disabled={saving || deletingId === editingService.id}
                    onClick={() => { closeModal(); handleDelete(editingService); }}>
                    <Trash2 size={15} aria-hidden="true" />
                    Supprimer
                  </button>
                )}
                <button className="rf-btn"
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  className="administration-primary-button"
                  disabled={saving}
                >
                  {saving
                    ? 'Enregistrement...'
                    : editingService
                      ? 'Enregistrer'
                      : 'Créer le service'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}