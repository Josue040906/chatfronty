import icone from '../../assets/brand/icone.svg';
import sceau from '../../assets/brand/sceau.svg';

/*
 * Le logo SYGPERS : le monogramme « YS », ivoire et or sur cèdre.
 *  - l'icône (carré adouci) : menu, barre du haut, onglet du navigateur ;
 *  - le sceau (médaillon cerclé d'or) : page de connexion.
 * Les fichiers sont des tracés : ils ne dépendent d'aucune police installée.
 */

/** La marque seule ; `variante` : « icone » (défaut) ou « sceau ». */
export function LogoMarque({ taille = 36, variante = 'icone', className = '' }) {
  return (
    <img
      className={`logo-marque ${className}`.trim()}
      src={variante === 'sceau' ? sceau : icone}
      width={taille}
      height={taille}
      alt=""
      draggable="false"
    />
  );
}

/** La marque et le mot côte à côte. */
export default function LogoSygpers({ taille = 36, className = '' }) {
  return (
    <span className={`logo-sygpers ${className}`.trim()}>
      <LogoMarque taille={taille} />
      <span className="logo-mot">SYGPERS</span>
    </span>
  );
}
