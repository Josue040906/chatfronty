import { comptesPresence } from '../../utils/presenceAgent';

const CHOIX = [
  { valeur: 'actifs', libelle: 'En activité' },
  { valeur: 'partis', libelle: 'Anciens agents' },
  { valeur: 'tous', libelle: 'Tous' },
];

/** En activité, anciens agents (retraite, démission, décès…) ou tous, avec leur nombre. */
export default function FiltrePresence({ agents, presence, onChange }) {
  const comptes = comptesPresence(agents);
  return (
    <div className="rf-chips" role="group" aria-label="Présence">
      {CHOIX.map(({ valeur, libelle }) => (
        <button
          key={valeur}
          type="button"
          className="rf-chip"
          aria-pressed={presence === valeur}
          onClick={() => onChange(valeur)}
        >
          {libelle}
          <span>{comptes[valeur]}</span>
        </button>
      ))}
    </div>
  );
}
