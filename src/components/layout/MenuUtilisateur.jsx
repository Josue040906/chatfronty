import { useEffect, useRef, useState } from 'react';
import { Ellipsis, LogOut, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getEmployeePhotoUrl } from '../../utils/employee';
import EmployeePhoto from '../EmployeePhoto';
import ThemeToggle from './ThemeToggle';

/** La personne connectée, au bas du menu : son profil, le thème (petit écran), la déconnexion. */
export default function MenuUtilisateur({ user, onNavigate, onLogout }) {
  const navigate = useNavigate();
  const [ouvert, setOuvert] = useState(false);
  const [photoEnEchec, setPhotoEnEchec] = useState('');
  const zone = useRef(null);
  const photo = getEmployeePhotoUrl(user?.photo);
  const nom = user?.name
    || (user?.prenom && user?.nom ? `${user.prenom} ${user.nom}` : null)
    || user?.email
    || 'Utilisateur';
  const initiales = nom.split(/\s+/).filter(Boolean).slice(0, 2).map((mot) => mot[0].toUpperCase()).join('');

  // Le menu se ferme avec Échap ou un clic ailleurs.
  useEffect(() => {
    if (!ouvert) return undefined;
    const surTouche = (event) => { if (event.key === 'Escape') setOuvert(false); };
    const surClic = (event) => { if (!zone.current?.contains(event.target)) setOuvert(false); };
    document.addEventListener('keydown', surTouche);
    document.addEventListener('mousedown', surClic);
    return () => {
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('mousedown', surClic);
    };
  }, [ouvert]);

  function ouvrirProfil() {
    setOuvert(false);
    onNavigate();
    navigate('/profil');
  }

  return (
    <div className="menu-utilisateur" ref={zone}>
      {ouvert && (
        <div className="menu-utilisateur-panneau">
          <button type="button" onClick={ouvrirProfil}>
            <UserRound size={16} aria-hidden="true" />
            Mon profil
          </button>
          {/* Sur petit écran, le choix du thème passe ici : la barre du haut est étroite. */}
          <div className="menu-utilisateur-theme">
            <span>Thème</span>
            <ThemeToggle />
          </div>
          <button type="button" className="is-sortie" onClick={onLogout}>
            <LogOut size={16} aria-hidden="true" />
            Déconnexion
          </button>
        </div>
      )}
      <button
        type="button"
        className="menu-utilisateur-bouton"
        onClick={() => setOuvert((valeur) => !valeur)}
        aria-label={`Menu de ${nom}`}
        aria-expanded={ouvert}
      >
        <span className="menu-utilisateur-avatar">
          {photo && photoEnEchec !== photo
            ? <EmployeePhoto src={photo} alt="" onError={() => setPhotoEnEchec(photo)} />
            : initiales || <UserRound size={16} />}
        </span>
        <span className="menu-utilisateur-nom">
          <strong>{nom}</strong>
          <span>{user?.poste || 'Agent'}</span>
        </span>
        <Ellipsis size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
