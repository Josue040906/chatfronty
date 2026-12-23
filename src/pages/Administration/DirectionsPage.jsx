
import { useEffect, useState } from 'react';
import {
  Check,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';

import { getAgents } from '../../api/agents';
import { estParti } from '../../utils/presenceAgent';
import {
  createDirection,
  deleteDirection,
  getDirections,
  updateDirection,
} from '../../api/directions';
import { canManageReferentiels } from '../../utils/roles';
import { useToast } from '../../components/ui/toastContext';

const EMPTY_FORM = {
  nom: '',
  description: '',
};

export default function DirectionsPage({ user }) {
  // Lecture pour tout compte SPERS actif ; écriture réservée au chef (API : 403 sinon).
  const canManage = canManageReferentiels(user);

  const [directions, setDirections] = useState([]);
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const toast = useToast();

  const [showForm, setShowForm] = useState(false);
  const [editingDirection, setEditingDirection] =
    useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] = useState(null);
  const [agentCounts, setAgentCounts] = useState({});

  async function loadDirections() {
    try {
      const data = await getDirections();

      setError('');
      setDirections(data);
    } catch (err) {
      console.error(err);

      setError(
        err.message ||
          'Impossible de charger les directions.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void Promise.resolve().then(() => loadDirections());
  }, []);

  // Effectifs par direction (affichage seul : un échec n'empêche pas la page).
  useEffect(() => {
    let cancelled = false;
    getAgents()
      .then((agents) => {
        if (cancelled || !Array.isArray(agents)) return;
        const counts = {};
        // L'effectif : les agents en activité seulement.
        agents.filter((agent) => !estParti(agent)).forEach((agent) => {
          const key = String(agent?.direction || '').trim().toLowerCase();
          if (key) counts[key] = (counts[key] || 0) + 1;
        });
        setAgentCounts(counts);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function resetForm() {
    setForm(EMPTY_FORM);
    setFormError('');
    setEditingDirection(null);
  }

  function openCreateForm() {
    setError('');
    setFormError('');

    resetForm();
    setShowForm(true);
  }

  function openEditForm(direction) {
    setError('');
    setFormError('');

    setEditingDirection(direction);

    setForm({
      nom: direction.nom || '',
      description: direction.description || '',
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
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    setFormError('');
    setError('');

    const nom = form.nom.trim();
    const description = form.description.trim();

    if (!nom) {
      setFormError(
        'Le nom de la direction est obligatoire.'
      );
      return;
    }

    if (nom.length > 200) {
      setFormError(
        'Le nom de la direction ne doit pas dépasser 200 caractères.'
      );
      return;
    }

    const data = {
      nom,
      description: description || null,
    };

    try {
      setSaving(true);

      if (editingDirection) {
        await updateDirection(
          editingDirection.id,
          data
        );

        toast.succes(
          'La direction a été modifiée avec succès.'
        );
      } else {
        await createDirection(data);

        toast.succes(
          'La direction a été créée avec succès.'
        );
      }

      setShowForm(false);
      resetForm();

      await loadDirections();
    } catch (err) {
      console.error(err);

      setFormError(
        err.message ||
          "Une erreur est survenue lors de l'enregistrement."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(direction) {
    const confirmed = window.confirm(
      `Voulez-vous vraiment supprimer la direction « ${
        direction.nom
      } » ?`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(direction.id);
      setError('');

      await deleteDirection(direction.id);

      toast.succes(
        'La direction a été supprimée avec succès.'
      );

      await loadDirections();
    } catch (err) {
      console.error(err);

      setError(
        err.message ||
          'Impossible de supprimer cette direction.'
      );
    } finally {
      setDeletingId(null);
    }
  }

  const filteredDirections = directions.filter(
    (direction) => {
      const value = search
        .trim()
        .toLowerCase();

      if (!value) {
        return true;
      }

      return (
        direction.nom
          ?.toLowerCase()
          .includes(value) ||
        direction.description
          ?.toLowerCase()
          .includes(value)
      );
    }
  );

  return (
    <div className="administration-page rf-page">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Paramétrage · Organisation</p>
          <h1 className="rf-title">Directions</h1>
        </div>
        {canManage && (
          <button type="button" className="rf-btn rf-btn-primary" onClick={openCreateForm}>
            <Plus size={16} aria-hidden="true" />
            Nouvelle direction
          </button>
        )}
      </header>

      <label className="rf-search referentiel-recherche">
        <Search size={17} aria-hidden="true" />
        <input
          type="search"
          placeholder="Rechercher une direction…"
          aria-label="Rechercher une direction"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>

      {!loading && error && (
        <div className="adm-notice adm-notice-error" role="alert">
          {error}
        </div>
      )}

      {loading && <div className="adm-state">Chargement des directions...</div>}

      {!loading && !error && filteredDirections.length === 0 && (
        <div className="adm-state">
          {search.trim()
            ? 'Aucune direction ne correspond à votre recherche.'
            : 'Aucune direction trouvée.'}
        </div>
      )}

      {!loading && !error && filteredDirections.length > 0 && (
        <div className="rf-list tableau referentiel is-directions">
          <div className="tableau-tete" aria-hidden="true"><span>Direction</span><span>Agents</span></div>
          {filteredDirections.map((direction) => (
            <button
              type="button"
              key={direction.id}
              className={`tableau-ligne${editingDirection?.id === direction.id ? ' is-selected' : ''}`}
              disabled={!canManage || deletingId === direction.id}
              onClick={() => openEditForm(direction)}
              aria-label={`Modifier ${direction.nom}`}
            >
              <span className="tableau-textes">
                <strong>{direction.nom}</strong>
                <small>{direction.description || 'Aucune description.'}</small>
              </span>
              <span className="rf-mono">{agentCounts[String(direction.nom || '').trim().toLowerCase()] ?? '—'}</span>
            </button>
          ))}
        </div>
      )}

      {showForm && (
        <div
          className="adm-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="direction-form-title"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <div className="adm-modal">
            <div className="adm-modal-head">
              <div>
                <p className="rf-eyebrow">Organisation</p>
                <h2 id="direction-form-title">
                  {editingDirection ? 'Modifier la direction' : 'Nouvelle direction'}
                </h2>
              </div>
              <button
                type="button"
                className="rf-icon-btn"
                onClick={closeForm}
                disabled={saving}
                aria-label="Fermer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="adm-champs">
              {formError && <div className="adm-erreur" role="alert">{formError}</div>}

              <label className="adm-champ">
                <span>Nom de la direction</span>
                <input
                  id="direction-nom"
                  type="text"
                  name="nom"
                  value={form.nom}
                  onChange={handleChange}
                  maxLength={200}
                  placeholder="Ex. Direction des Ressources Humaines"
                  required
                  autoFocus
                />
                <span className="adm-champ-compteur">{form.nom.length}/200</span>
              </label>

              <label className="adm-champ">
                <span>Description</span>
                <textarea
                  id="direction-description"
                  name="description"
                  value={form.description}
                  onChange={handleChange}
                  rows={4}
                  placeholder="Description de la direction…"
                />
              </label>
              </div>

              <div className="adm-modal-actions">
                {editingDirection && (
                  <button type="button" className="rf-btn tiroir-supprimer" disabled={saving || deletingId === editingDirection.id}
                    onClick={() => { closeForm(); handleDelete(editingDirection); }}>
                    <Trash2 size={15} aria-hidden="true" />
                    Supprimer
                  </button>
                )}
                <button type="button" className="rf-btn" onClick={closeForm} disabled={saving}>
                  Annuler
                </button>
                <button type="submit" className="rf-btn rf-btn-primary" disabled={saving}>
                  <Check size={17} />
                  {saving
                    ? 'Enregistrement...'
                    : editingDirection
                      ? 'Enregistrer'
                      : 'Créer la direction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
