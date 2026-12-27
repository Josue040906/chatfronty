import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import LienAgent from '../../components/agents/LienAgent';
import {
  AlarmClock, CalendarClock, CircleAlert, CircleCheck, CircleDashed, ClipboardCheck,
  ClipboardList, DoorOpen, HelpCircle, Hourglass, Repeat, Sprout, UserPlus,
} from 'lucide-react';
import { getReleve, retirerReleve } from '../../api/releve';
import { Segmented, useToast } from '../../components/ui';
import { formatJour } from '../../utils/documentCycle';
import { natureDepart } from '../../utils/postes';
import PassationDialog from '../../components/organisation/PassationDialog';
import EchangePostes from '../../components/carriere/EchangePostes';
import useUrlFilter from '../../hooks/useUrlFilter';

const HORIZONS = [
  { value: 1, label: 'Dans 1 an' },
  { value: 2, label: 'Dans 2 ans' },
  { value: 5, label: 'Dans 5 ans' },
];

const PREPARATION = { A_PREPARER: 'à préparer', EN_PREPARATION: 'en préparation', PRET: 'prêt·e' };

/** Les postes les plus urgents d'abord : risque élevé sans successeur, puis le reste. */
function rangUrgence(poste) {
  const eleve = poste.niveau === 'ELEVE';
  if (!poste.releve) return eleve ? 0 : 2;
  if (poste.releve.statut === 'PRET') return 4;
  return eleve ? 1 : 3;
}

/**
 * Le code couleur, le même partout sur la page :
 * libre (vert) · bientot (ambre) · urgent (rouge) · prep (bleu) · pret (vert, coche) · adecider (pointillés).
 */
// Deux groupes : quand le poste est libre (points pleins), puis où en est le choix (anneaux).
const LEGENDE = [
  { ton: 'libre', label: 'Libre' },
  { ton: 'bientot', label: 'Se libère' },
  { ton: 'urgent', label: 'Urgent' },
  { ton: 'adecider', label: 'À décider', choix: true },
  { ton: 'prep', label: 'En préparation', choix: true },
  { ton: 'pret', label: 'Prêt', choix: true },
];

/** Quand le poste est (ou sera) libre. */
function quandPoste(poste, enRetard) {
  if (poste.type === 'libre') return { ton: 'libre', Icone: DoorOpen, texte: 'Libre maintenant' };
  const premier = poste.titulaires_partants?.[0];
  if (!premier) return null;
  if (enRetard.has(premier.id)) return { ton: 'urgent', Icone: AlarmClock, texte: 'Départ possible', titre: 'Le droit à la retraite est déjà atteint : départ possible dès maintenant' };
  const nature = natureDepart(premier.motif_depart);
  return { ton: 'bientot', Icone: Hourglass, texte: `Part le ${formatJour(premier.depart_prevu)}${nature.startsWith('mutation') ? ' · mutation' : ''}`, titre: nature ? `Départ : ${nature}` : undefined };
}

/** Où en est la décision pour ce poste. */
function etatPoste(poste) {
  const plan = poste.releve;
  if (plan) {
    const pret = plan.statut === 'PRET';
    return {
      ton: pret ? 'pret' : 'prep',
      Icone: pret ? CircleCheck : plan.statut === 'EN_PREPARATION' ? Sprout : ClipboardList,
      // Le prénom suffit dans la pastille ; l'aperçu au survol montre le nom complet.
      agent: { id: plan.successeur_id, nom: plan.successeur_prenom || plan.successeur_nom },
      texte: PREPARATION[plan.statut] || plan.statut,
    };
  }
  if (poste.type === 'libre') {
    return poste.responsable
      ? { ton: 'urgent', Icone: CircleAlert, texte: 'Poste de responsable libre' }
      : { ton: 'adecider', Icone: CircleDashed, texte: 'Aucun agent choisi' };
  }
  return poste.niveau === 'ELEVE'
    ? { ton: 'urgent', Icone: CircleAlert, texte: 'Aucun successeur choisi' }
    : { ton: 'adecider', Icone: CircleDashed, texte: 'Aucun successeur choisi' };
}

function Pastille({ ton, Icone, children, titre }) {
  return (
    <span className={`statut-pastille is-${ton}`} title={titre}>
      {Icone && <Icone size={14} strokeWidth={2.2} aria-hidden="true" />}
      <span className="statut-pastille-texte">{children}</span>
    </span>
  );
}

const MOIS_COURT = new Intl.DateTimeFormat('fr-FR', { month: 'short', year: 'numeric' });

/** La place d'une date sur la période affichée, en pourcentage (0 : aujourd'hui ou déjà passé). */
function positionFrise(date, horizon) {
  const debut = Date.now();
  const fin = new Date(debut);
  fin.setFullYear(fin.getFullYear() + horizon);
  const part = ((Date.parse(date) - debut) / (fin.getTime() - debut)) * 100;
  return Number.isFinite(part) ? Math.min(100, Math.max(0, part)) : null;
}

/** Les repères de la période : les 1ers janvier, ou seulement ses deux bouts sur un an. */
function reperesFrise(horizon) {
  const annee = new Date().getFullYear();
  return Array.from({ length: horizon }, (_, index) => {
    const an = annee + index + 1;
    return { an, position: positionFrise(`${an}-01-01`, horizon) };
  }).filter((repere) => repere.position != null);
}

/** Quand le poste se libère, situé sur la période choisie. */
function FrisePoste({ poste, quand, horizon }) {
  const premier = poste.titulaires_partants?.[0];
  const date = premier?.depart_prevu || poste.premier_depart || poste.date_liberation;
  const position = quand?.ton === 'urgent' ? 0 : positionFrise(date, horizon);
  if (position == null) return quand ? <Pastille ton={quand.ton} Icone={quand.Icone} titre={quand.titre}>{quand.texte}</Pastille> : null;
  const libelle = quand?.ton === 'urgent' ? quand.texte : MOIS_COURT.format(new Date(date));
  return (
    <span
      className={`depart-frise is-${quand?.ton || 'bientot'}${position > 70 ? ' is-fin' : ''}`}
      style={{ '--position': `${position}%` }}
      title={quand?.titre || quand?.texte}
    >
      <span>{libelle}</span>
      <i aria-hidden="true" />
    </span>
  );
}

function LignePoste({ poste, enRetard, horizon, onOuvrir }) {
  const etat = etatPoste(poste);
  const quand = quandPoste(poste, enRetard);
  const libre = poste.type === 'libre';
  const action = poste.releve
    ? { classe: '', Icone: ClipboardCheck, texte: 'Voir', aria: 'Voir le choix' }
    : { classe: '', Icone: UserPlus, texte: 'Choisir', aria: libre ? 'Choisir un agent' : 'Choisir un successeur' };
  return (
    <li className="depart-poste">
      <span className="depart-poste-nom">
        <strong>{poste.poste}</strong>
        <small>{poste.division || poste.service || '—'}</small>
      </span>
      <span className="depart-quand">
        {libre ? (
          <span className="depart-places">
            <span className="depart-places-jauge" aria-hidden="true">
              {Array.from({ length: Math.min(12, Number(poste.places) || 0) }, (_, index) => (
                <i key={index} className={index < poste.places - poste.libres ? 'is-occupee' : undefined} />
              ))}
            </span>
            {poste.libres} place{poste.libres > 1 ? 's' : ''} libre{poste.libres > 1 ? 's' : ''} sur {poste.places}
          </span>
        ) : (
          <>
            <FrisePoste poste={poste} quand={quand} horizon={horizon} />
            <small>
              {poste.titulaires_partants.map((titulaire, index) => (
                <span key={titulaire.id}>
                  {index > 0 && ', '}
                  <LienAgent id={titulaire.id} nom={titulaire.nom} photo={titulaire.photo} variante="texte" />
                </span>
              ))}
            </small>
          </>
        )}
      </span>
      <span className="depart-etat">
        <Pastille ton={etat.ton}>
          {etat.agent
            ? <><LienAgent id={etat.agent.id} nom={etat.agent.nom} variante="texte" /> · {etat.texte}</>
            : etat.texte}
        </Pastille>
      </span>
      <button
        type="button"
        className={`rf-btn rf-btn-sm depart-choisir ${action.classe}`}
        onClick={() => onOuvrir(poste)}
        aria-label={`${action.aria} : ${poste.poste}`}
      >
        <action.Icone size={15} aria-hidden="true" />
        {action.texte}
      </button>
    </li>
  );
}

/**
 * Gestion des postes : deux listes seulement, les postes libres aujourd'hui et
 * ceux qui se libéreront (départs à la retraite) dans 1, 2 ou 5 ans.
 * /postes?poste=ID ouvre directement la fenêtre d'un poste (depuis l'organigramme).
 */
export default function RelevePage() {
  // La période vient de l'adresse (/postes?horizon=2) : le point du jour ouvre la page sur la sienne.
  const [horizonTexte, setHorizonTexte] = useUrlFilter('horizon', HORIZONS.map((option) => String(option.value)), '5');
  const horizon = Number(horizonTexte);
  const setHorizon = (valeur) => setHorizonTexte(String(valeur));
  const [vue, setVue] = useState(null);
  const [aide, setAide] = useState(false);
  const [tableau, setTableau] = useState(null);
  const [erreur, setErreur] = useState('');
  const [passation, setPassation] = useState(null);
  const [version, setVersion] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [retrait, setRetrait] = useState(null);
  // L'échange de postes entre deux agents, ouvert depuis l'en-tête.
  const [echange, setEchange] = useState(false);

  // Un choix dont le départ n'est plus annoncé : on le retire s'il ne vaut plus.
  async function retirerChoix(plan) {
    setRetrait(plan.poste_id);
    try {
      await retirerReleve(plan.poste_id);
      toast.succes(`Plus aucun agent n’est choisi pour le poste ${plan.poste}.`);
      setVersion((v) => v + 1);
    } catch (err) {
      toast.erreur(err?.message || 'Le choix n’a pas pu être retiré.');
    } finally {
      setRetrait(null);
    }
  }

  useEffect(() => {
    let actif = true;
    getReleve(horizon)
      .then((resultat) => { if (actif) { setTableau(resultat); setErreur(''); } })
      .catch((err) => { if (actif) setErreur(err?.message || 'Impossible de charger les postes.'); });
    return () => { actif = false; };
  }, [horizon, version]);

  const libres = (tableau?.postes_libres || []).map((poste) => ({ ...poste, type: 'libre' }));
  const bientot = [...(tableau?.postes || [])]
    .map((poste) => ({ ...poste, type: 'depart' }))
    .sort((a, b) => rangUrgence(a) - rangUrgence(b));
  const urgents = bientot.filter((poste) => !poste.releve && poste.niveau === 'ELEVE').length;
  const enRetard = new Set((tableau?.departs || []).filter((d) => d.en_retard).map((d) => d.id));
  const placesLibres = tableau?.chiffres?.places_libres || 0;
  const periode = HORIZONS.find((option) => option.value === horizon)?.label || '';

  // Le poste demandé par l'adresse (?poste=ID), s'il est libre ou se libère.
  const posteDemande = searchParams.get('poste');
  const posteAdresse = posteDemande
    ? libres.find((p) => String(p.poste_id) === posteDemande) || bientot.find((p) => String(p.poste_id) === posteDemande)
    : null;
  const ouvert = passation || posteAdresse;

  function fermer() {
    setPassation(null);
    if (posteDemande) setSearchParams({}, { replace: true });
  }

  const vues = [
    { value: 'libres', label: `Libres aujourd’hui (${libres.length})` },
    { value: 'bientot', label: `Libres bientôt (${bientot.length})` },
  ];
  const vueActive = vue || (posteAdresse?.type === 'depart' || (libres.length === 0 && bientot.length > 0) ? 'bientot' : 'libres');
  const liste = vueActive === 'libres' ? libres : bientot;

  return (
    <div className="rf-page depart-page">
      <header className="depart-tete">
        <div>
          <p className="rf-eyebrow">Personnel · Plan de succession</p>
          <h1 className="rf-title">Gestion des postes</h1>
        </div>
        <div className="depart-outils">
          <button type="button" className="rf-btn" onClick={() => setEchange(true)}>
            <Repeat size={18} aria-hidden="true" />
            Échanger deux agents
          </button>
          <button
            type="button"
            className="rf-btn depart-aide-btn"
            aria-expanded={aide}
            aria-controls="depart-aide"
            onClick={() => setAide((valeur) => !valeur)}
          >
            <HelpCircle size={18} />
            Comment ça marche
          </button>
        </div>
      </header>

      {aide && (
        <div id="depart-aide" className="depart-aide">
          <p><strong>Libres aujourd’hui</strong> : les postes qui ont une place sans titulaire.</p>
          <p><strong>Libres bientôt</strong> : les postes dont le titulaire part dans 1, 2 ou 5 ans : retraite, mutation vers un autre poste ou départ, demandés ou décidés. Les plus urgents sont en haut.</p>
          <p><strong>Échanger deux agents</strong> : chacun prend le poste de l’autre, même si les deux postes sont complets. Les deux demandes de mutation se préparent ensemble et s’appliquent ensemble, automatiquement, à la date d’effet.</p>
          <p><strong>Choisir un agent</strong> : SYGPERS recommande des agents et explique pourquoi, mais vous pouvez choisir n’importe qui. Personne n’est muté : la mutation se fait ensuite par une demande, préparée depuis la même fenêtre.</p>
        </div>
      )}

      {erreur && <p className="rf-error" role="alert">{erreur}</p>}
      {!tableau && !erreur && <p className="rf-note" role="status">Chargement…</p>}

      {tableau && (
        <p className="depart-resume">
          {placesLibres > 0
            ? <>Aujourd’hui, <em>{placesLibres} place{placesLibres > 1 ? 's' : ''}</em> {placesLibres > 1 ? 'sont libres' : 'est libre'}. </>
            : 'Aujourd’hui, aucune place n’est libre. '}
          {bientot.length > 0
            ? (
              <>
                {periode}, {bientot.length} poste{bientot.length > 1 ? 's se libéreront' : ' se libérera'}
                {urgents > 0
                  ? <>, dont <span className="is-urgent">{urgents} urgent{urgents > 1 ? 's' : ''} sans successeur</span>.</>
                  : '.'}
              </>
            )
            : `${periode}, aucun poste ne se libérera.`}
        </p>
      )}

      {tableau && (
        <>
          <div className="depart-barre">
            <div className="depart-barre-gauche">
              <Segmented label="Postes affichés" options={vues} value={vueActive} onChange={setVue} className="depart-vues" />
              {vueActive === 'bientot' && (
                <Segmented label="Période" options={HORIZONS} value={horizon} onChange={setHorizon} className="depart-vues" />
              )}
            </div>
            <ul className="depart-legende" aria-label="Code couleur">
              {LEGENDE.map((item) => (
                <li key={item.ton} className={item.choix ? 'is-choix' : undefined}><span className={`depart-legende-point is-${item.ton}`} aria-hidden="true" />{item.label}</li>
              ))}
            </ul>
          </div>

          {liste.length === 0 ? (
            <div className="rf-card documents-empty">
              <CalendarClock size={40} />
              <h3>{vueActive === 'libres' ? 'Aucune place libre aujourd’hui' : 'Aucun poste ne se libère sur cette période'}</h3>
              <p>{vueActive === 'libres' ? 'Tous les postes ont leurs titulaires.' : 'Choisissez une période plus longue pour voir plus loin.'}</p>
            </div>
          ) : (
            <ul className="rf-card depart-postes">
              <li className="depart-colonnes" aria-hidden="true">
                <span>Poste</span>
                {vueActive === 'libres' ? <span>Places</span> : (
                  <span className="depart-annees">
                    {reperesFrise(horizon).map(({ an, position }) => <i key={an} style={{ left: `${position}%` }}>{an}</i>)}
                  </span>
                )}
                <span>{vueActive === 'libres' ? 'Décision' : 'Successeur'}</span>
                <span />
              </li>
              {liste.map((poste) => (
                <LignePoste key={`${poste.type}-${poste.poste_id}`} poste={poste} enRetard={enRetard} horizon={horizon} onOuvrir={setPassation} />
              ))}
            </ul>
          )}
        </>
      )}

      {tableau?.plans_en_attente?.length > 0 && (
        <section className="rf-card depart-attente" aria-labelledby="depart-attente-titre">
          <h2 id="depart-attente-titre">Choix en attente</h2>
          <p className="rf-note">Un agent est choisi pour ces postes, mais aucun départ n’est annoncé d’ici {horizon} an{horizon > 1 ? 's' : ''}.</p>
          <ul>
            {tableau.plans_en_attente.map((plan) => (
              <li key={plan.poste_id}>
                <span className="tableau-textes">
                  <strong>{plan.poste}{plan.service ? ` · ${plan.service}` : ''}</strong>
                  <small>
                    {plan.releve?.successeur_prenom} {plan.releve?.successeur_nom} choisi.
                    {' '}
                    {plan.depart_prevu
                      ? `Départ prévu le ${formatJour(plan.depart_prevu)}, au-delà de la période affichée.`
                      : `Plus aucun départ annoncé : ${(plan.titulaires || []).join(', ') || 'le titulaire'} reste en poste.`}
                  </small>
                </span>
                <button
                  type="button"
                  className="rf-btn rf-btn-sm"
                  onClick={() => retirerChoix(plan)}
                  disabled={retrait === plan.poste_id}
                >
                  Retirer le choix
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {echange && (
        <EchangePostes
          onCancel={() => setEchange(false)}
          onDone={(crees, autre, premier) => {
            setEchange(false);
            toast.succes(`Échange préparé entre ${[premier?.prenom, premier?.nom].filter(Boolean).join(' ')} et `
              + `${[autre?.prenom, autre?.nom].filter(Boolean).join(' ')} : `
              + `${crees.map((demande) => demande.referenceDocument).filter(Boolean).join(' et ')}. `
              + 'Faites signer les deux lettres ; acceptées, les deux mutations s’appliqueront ensemble.');
            setVersion((valeur) => valeur + 1);
          }}
        />
      )}

      {ouvert && (
        <PassationDialog
          key={`${ouvert.type}-${ouvert.poste_id}`}
          poste={ouvert}
          onClose={fermer}
          onChange={() => setVersion((valeur) => valeur + 1)}
        />
      )}
    </div>
  );
}
