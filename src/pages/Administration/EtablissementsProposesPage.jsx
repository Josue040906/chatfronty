import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  getEtablissementsAValider,
  refuserEtablissement,
  validerEtablissement,
} from '../../api/etablissements';
import { useToast } from '../../components/ui/toastContext';
import { canManageReferentiels } from '../../utils/roles';

/**
 * Les établissements proposés depuis le formulaire des diplômes. Le chef du Service
 * du Personnel les valide (avec le niveau et le domaine du diplôme, pour qu'ils
 * apparaissent dans le formulaire) ou les refuse.
 */
export default function EtablissementsProposesPage({ user }) {
  const toast = useToast();
  const peutValider = canManageReferentiels(user);
  const [donnees, setDonnees] = useState({ etablissements: [], niveaux: [], domaines: [] });
  const [saisies, setSaisies] = useState({});
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(null);

  useEffect(() => {
    let actif = true;
    getEtablissementsAValider()
      .then((resultat) => {
        if (!actif) return;
        setDonnees(resultat);
        setSaisies(Object.fromEntries(resultat.etablissements.map((e) => [e.id, {
          nom: e.nom || '', ville: e.ville || '', niveauId: '', domaineId: '',
        }])));
      })
      .catch((err) => { if (actif) setErreur(err?.message || 'Impossible de charger les établissements proposés.'); })
      .finally(() => { if (actif) setChargement(false); });
    return () => { actif = false; };
  }, []);

  function changer(id, champ, valeur) {
    setSaisies((courantes) => ({ ...courantes, [id]: { ...courantes[id], [champ]: valeur } }));
  }

  function retirer(id) {
    setDonnees((courantes) => ({ ...courantes, etablissements: courantes.etablissements.filter((e) => e.id !== id) }));
  }

  async function valider(event, id) {
    event.preventDefault();
    const saisie = saisies[id];
    setEnCours(id);
    try {
      const reponse = await validerEtablissement(id, { ...saisie, nom: saisie.nom.trim(), ville: saisie.ville.trim() });
      retirer(id);
      toast.succes(reponse?.message || 'Établissement validé.');
    } catch (err) {
      toast.erreur(err?.message || 'L’établissement n’a pas pu être validé.');
    } finally {
      setEnCours(null);
    }
  }

  async function refuser(etablissement) {
    setEnCours(etablissement.id);
    try {
      const reponse = await refuserEtablissement(etablissement.id);
      retirer(etablissement.id);
      toast.succes(reponse?.message || 'Proposition refusée.');
    } catch (err) {
      toast.erreur(err?.message || 'La proposition n’a pas pu être refusée.');
    } finally {
      setEnCours(null);
    }
  }

  const { etablissements, niveaux, domaines } = donnees;

  return (
    <div className="administration-page rf-page etablissements-proposes">
      <header className="rf-head">
        <div>
          <p className="rf-eyebrow">Paramétrage · Référentiels</p>
          <h1 className="rf-title">Établissements proposés</h1>
          <p className="rf-lead">
            Les établissements proposés depuis le formulaire des diplômes. Une fois validé, un établissement
            apparaît dans ce formulaire pour le niveau et le domaine choisis.
          </p>
        </div>
      </header>

      {!peutValider && <p className="rf-note">Seul le chef du Service du Personnel valide ou refuse ces propositions.</p>}
      {chargement && <p className="rf-note" role="status">Chargement…</p>}
      {erreur && <p className="rf-error" role="alert">{erreur}</p>}
      {!chargement && !erreur && etablissements.length === 0 && (
        <p className="rf-card rf-note etablissements-vide">Aucun établissement à valider.</p>
      )}

      <div className="etablissements-liste">
        {etablissements.map((etablissement) => {
          const saisie = saisies[etablissement.id] || {};
          const occupe = enCours === etablissement.id;
          if (!peutValider) {
            return (
              <section key={etablissement.id} className="rf-card etablissement-carte">
                <h2>{etablissement.nom}</h2>
                <small>{etablissement.ville || 'Ville non indiquée'}</small>
              </section>
            );
          }
          return (
            <form key={etablissement.id} className="rf-card etablissement-carte" onSubmit={(event) => valider(event, etablissement.id)}
              aria-label={`Proposition : ${etablissement.nom}`}>
              <div className="etablissement-champs">
                <label>Nom
                  <input type="text" required maxLength={250} value={saisie.nom} disabled={occupe}
                    onChange={(event) => changer(etablissement.id, 'nom', event.target.value)} />
                </label>
                <label>Ville
                  <input type="text" maxLength={150} value={saisie.ville} disabled={occupe}
                    onChange={(event) => changer(etablissement.id, 'ville', event.target.value)} />
                </label>
                <label>Niveau du diplôme
                  <select required value={saisie.niveauId} disabled={occupe}
                    onChange={(event) => changer(etablissement.id, 'niveauId', event.target.value)}>
                    <option value="">Choisir</option>
                    {niveaux.map((niveau) => <option key={niveau.id} value={niveau.id}>{niveau.libelle}</option>)}
                  </select>
                </label>
                <label>Domaine
                  <select required value={saisie.domaineId} disabled={occupe}
                    onChange={(event) => changer(etablissement.id, 'domaineId', event.target.value)}>
                    <option value="">Choisir</option>
                    {domaines.map((domaine) => <option key={domaine.id} value={domaine.id}>{domaine.libelle}</option>)}
                  </select>
                </label>
              </div>
              <footer>
                <button type="button" className="rf-btn rf-btn-sm rf-btn-ghost" disabled={occupe} onClick={() => refuser(etablissement)}>
                  <X size={15} aria-hidden="true" />Refuser
                </button>
                <button type="submit" className="rf-btn rf-btn-sm rf-btn-primary" disabled={occupe}>
                  <Check size={15} aria-hidden="true" />{occupe ? 'Enregistrement…' : 'Valider'}
                </button>
              </footer>
            </form>
          );
        })}
      </div>
    </div>
  );
}
