import { useEffect, useState } from 'react';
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
      setFormError('Veuillez sélectionner un service.');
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

  const filteredPostes = postes.filter((poste) => {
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
  });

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
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '16px',
            padding: '12px 14px',
            borderRadius: '10px',
            background: '#ecfdf3',
            color: '#18794e',
            border: '1px solid #bbf7d0',
            fontSize: '14px',
          }}
        >
          <Check size={17} />
          {success}
        </div>
      )}

      {!loading && error && (
        <div
          className="administration-state administration-state-error"
          style={{ marginBottom: '16px' }}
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
            {filteredPostes.map((poste) => (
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

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginLeft: '16px',
                  }}
                >
                  {canManage && (
                    <button
                      type="button"
                      title="Modifier"
                      onClick={() =>
                        openEditForm(poste)
                      }
                      style={{
                        width: '36px',
                        height: '36px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '1px solid #e5e7eb',
                        borderRadius: '9px',
                        background: '#fff',
                        color: '#4b5563',
                        cursor: 'pointer',
                      }}
                    >
                      <Pencil size={16} />
                    </button>
                  )}

                  {canManage && (
                    <button
                      type="button"
                      title="Supprimer"
                      disabled={deletingId === poste.id}
                      onClick={() =>
                        handleDelete(poste)
                      }
                      style={{
                        width: '36px',
                        height: '36px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: '1px solid #fecaca',
                        borderRadius: '9px',
                        background: '#fff',
                        color: '#dc2626',
                        cursor:
                          deletingId === poste.id
                            ? 'wait'
                            : 'pointer',
                        opacity:
                          deletingId === poste.id
                            ? 0.5
                            : 1,
                      }}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>

                <span className="administration-list-id">
                  #{poste.id}
                </span>
              </article>
            ))}
          </div>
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
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            background: 'rgba(15, 23, 42, 0.42)',
            backdropFilter: 'blur(3px)',
          }}
        >
          <div
            className="adm-modal"
            style={{
              width: '100%',
              maxWidth: '560px',
              maxHeight: '90vh',
              overflowY: 'auto',
              background: '#fff',
              borderRadius: '16px',
              boxShadow:
                '0 24px 70px rgba(15, 23, 42, 0.20)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '20px',
                padding: '22px 24px',
                borderBottom: '1px solid #eef0f3',
              }}
            >
              <div>
                <span className="administration-eyebrow">
                  ORGANISATION
                </span>

                <h2
                  id="poste-form-title"
                  style={{
                    margin: '5px 0 0',
                    fontSize: '20px',
                    color: '#172033',
                  }}
                >
                  {editingPoste
                    ? 'Modifier le poste'
                    : 'Nouveau poste'}
                </h2>

                <p
                  style={{
                    margin: '6px 0 0',
                    color: '#6b7280',
                    fontSize: '14px',
                  }}
                >
                  {editingPoste
                    ? 'Modifiez les informations du poste.'
                    : 'Ajoutez un nouveau poste à l’organisation.'}
                </p>
              </div>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                aria-label="Fermer"
                style={{
                  width: '34px',
                  height: '34px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid #e5e7eb',
                  borderRadius: '9px',
                  background: '#fff',
                  color: '#6b7280',
                  cursor: saving
                    ? 'not-allowed'
                    : 'pointer',
                }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div
                style={{
                  display: 'grid',
                  gap: '18px',
                  padding: '24px',
                }}
              >
                {formError && (
                  <div
                    style={{
                      padding: '11px 13px',
                      borderRadius: '9px',
                      background: '#fef2f2',
                      border:
                        '1px solid #fecaca',
                      color: '#b91c1c',
                      fontSize: '14px',
                    }}
                  >
                    {formError}
                  </div>
                )}

                <label
                  style={{
                    display: 'grid',
                    gap: '7px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: '#374151',
                    }}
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
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '11px 13px',
                      border:
                        '1px solid #dfe3e8',
                      borderRadius: '9px',
                      outline: 'none',
                      fontSize: '14px',
                      color: '#172033',
                    }}
                  />

                  <span
                    style={{
                      textAlign: 'right',
                      fontSize: '12px',
                      color: '#9ca3af',
                    }}
                  >
                    {form.intitule.length}/150
                  </span>
                </label>

                <label
                  style={{
                    display: 'grid',
                    gap: '7px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: '#374151',
                    }}
                  >
                    Service
                  </span>

                  <select
                    name="serviceId"
                    value={form.serviceId}
                    onChange={handleChange}
                    required
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '11px 13px',
                      border:
                        '1px solid #dfe3e8',
                      borderRadius: '9px',
                      outline: 'none',
                      background: '#fff',
                      fontSize: '14px',
                      color: '#172033',
                    }}
                  >
                    <option value="">
                      Sélectionner un service
                    </option>

                    {services.map((service) => (
                      <option
                        key={service.id}
                        value={service.id}
                      >
                        {service.code
                          ? `${service.code} — ${service.nom}`
                          : service.nom}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: '7px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: '#374151' }}>
                    Division
                  </span>
                  <select
                    name="divisionId"
                    value={form.divisionId}
                    onChange={handleChange}
                    disabled={!form.serviceId}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '11px 13px',
                      border: '1px solid #dfe3e8',
                      borderRadius: '9px',
                      background: '#fff',
                      fontSize: '14px',
                      color: '#172033',
                    }}
                  >
                    <option value="">Aucune (poste du chef de service ou du directeur)</option>
                    {divisions
                      .filter((division) => String(division.service_id) === form.serviceId)
                      .map((division) => (
                        <option key={division.id} value={division.id}>{division.nom}</option>
                      ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: '7px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 600, color: '#374151' }}>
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
                    style={{
                      width: '100%', boxSizing: 'border-box', padding: '11px 13px',
                      border: '1px solid #dfe3e8', borderRadius: '9px', fontSize: '14px', color: '#172033',
                    }}
                  />
                </label>

                <label
                  style={{
                    display: 'grid',
                    gap: '7px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '14px',
                      fontWeight: 600,
                      color: '#374151',
                    }}
                  >
                    Description
                  </span>

                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    rows={4}
                    placeholder="Décrivez brièvement le rôle et les missions du poste..."
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      padding: '11px 13px',
                      border:
                        '1px solid #dfe3e8',
                      borderRadius: '9px',
                      outline: 'none',
                      resize: 'vertical',
                      fontSize: '14px',
                      color: '#172033',
                      fontFamily: 'inherit',
                    }}
                  />
                </label>
                {editingPoste && (
                  exigences
                    ? <ExigencesPosteEditeur exigences={exigences} onChange={setExigences} disabled={saving} />
                    : <p className="rf-note">Chargement des exigences…</p>
                )}
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '10px',
                  padding: '16px 24px',
                  borderTop: '1px solid #eef0f3',
                  background: '#fafbfc',
                  borderRadius: '0 0 16px 16px',
                }}
              >
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  style={{
                    padding: '10px 16px',
                    border: '1px solid #dfe3e8',
                    borderRadius: '9px',
                    background: '#fff',
                    color: '#4b5563',
                    fontSize: '14px',
                    fontWeight: 600,
                    cursor: saving
                      ? 'not-allowed'
                      : 'pointer',
                  }}
                >
                  Annuler
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="administration-primary-button"
                  style={{
                    border: 'none',
                    opacity: saving ? 0.7 : 1,
                    cursor: saving
                      ? 'wait'
                      : 'pointer',
                  }}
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
