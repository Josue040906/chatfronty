import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../utils/theme';

const THEMES = [
  { valeur: 'clair', libelle: 'Thème clair', Icone: Sun },
  { valeur: 'sombre', libelle: 'Thème sombre', Icone: Moon },
  { valeur: 'systeme', libelle: 'Thème de l’appareil', Icone: Monitor },
];

/** Le choix du thème, toujours visible : trois petites icônes, celle retenue en relief. */
export default function ThemeToggle({ className = '' }) {
  const [theme, setTheme] = useTheme();
  return (
    <div className={`theme-toggle ${className}`.trim()} role="group" aria-label="Thème de l’affichage">
      {THEMES.map(({ valeur, libelle, Icone }) => (
        <button
          key={valeur}
          type="button"
          aria-pressed={theme === valeur}
          aria-label={libelle}
          title={libelle}
          onClick={() => setTheme(valeur)}
        >
          <Icone size={15} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
