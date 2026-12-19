import {
  Activity,
  BarChart3,
  Building2,
  FileText,
  GitBranch,
  LayoutDashboard,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';

import { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { listerComptesEnAttente } from '../../api/utilisateurs';
import { basculerBandiakam, ecouterEtatBandiakam } from '../assistant/bandiakam-events';
import LogoSygpers from '../brand/LogoSygpers';
import MenuUtilisateur from './MenuUtilisateur';

/*
 * Le menu : des pages, regroupées en sections.
 * « personnel » : réservé au Service du Personnel ; « chef » : réservé au chef.
 */
const SECTIONS = [
  {
    pages: [
      { path: '/dashboard', label: 'Accueil', icon: LayoutDashboard },
      { path: '/organisation', label: 'Organisation', icon: Building2 },
    ],
  },
  {
    titre: 'Personnel',
    pages: [
      { path: '/agents', label: 'Agents', icon: Users },
      { path: '/carrieres', label: 'Carrières', icon: BarChart3 },
      { path: '/postes', label: 'Gestion des postes', icon: GitBranch, personnel: true },
    ],
  },
  {
    titre: 'Documents',
    pages: [
      { path: '/documents', label: 'Documents', icon: FileText },
    ],
  },
  {
    titre: 'Administration',
    pages: [
      { path: '/administration', label: 'Paramétrage', icon: Settings, sauf: '/administration/demandes-inscription' },
      { path: '/administration/demandes-inscription', label: 'Demandes d’inscription', icon: ShieldCheck, chef: true, badge: 'inscriptions' },
    ],
  },
];

const ACTIVITES = { path: '/activites', label: 'Mes activités', icon: Activity };

function LienMenu({ page, nombre, onNavigate }) {
  const Icon = page.icon;
  const { pathname } = useLocation();
  return (
    <NavLink
      to={page.path}
      end={page.exact}
      className={({ isActive }) => `sidebar-link${isActive && !(page.sauf && pathname.startsWith(page.sauf)) ? ' is-active' : ''}`}
      onClick={onNavigate}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      <span className="sidebar-link-label">{page.label}</span>
      {nombre > 0 && <span className="sidebar-count" aria-label={`${nombre} en attente`}>{nombre > 99 ? '99+' : nombre}</span>}
    </NavLink>
  );
}

export default function Sidebar({ user, open, onClose, onLogout }) {
  const isChef = user?.role === 'SPERS_CHEF';
  const estPersonnel = isChef || user?.role === 'SPERS_AGENT';
  const autorise = (page) => (!page.personnel || estPersonnel) && (!page.chef || isChef);
  const [compteurs, setCompteurs] = useState({ inscriptions: 0 });
  const [assistant, setAssistant] = useState({ ouvert: false, points: 0 });

  const sections = SECTIONS
    .map((section) => ({ ...section, pages: section.pages.filter(autorise) }))
    .filter((section) => section.pages.length > 0);

  useEffect(() => {
    let annule = false;
    if (isChef) {
      listerComptesEnAttente()
        .then((r) => !annule && setCompteurs((c) => ({ ...c, inscriptions: Array.isArray(r) ? r.length : 0 })))
        .catch(() => {});
    }
    return () => {
      annule = true;
    };
  }, [isChef]);

  // L'état de Band'IAkam (ouvert, points du jour non vus), publié par l'assistant.
  useEffect(() => ecouterEtatBandiakam(setAssistant), []);

  const ouvrirAssistant = useCallback(() => {
    if (!assistant.ouvert) basculerBandiakam();
    onClose();
  }, [assistant.ouvert, onClose]);

  // Ctrl K (ou Cmd K) ouvre Band'IAkam depuis n'importe quelle page.
  useEffect(() => {
    function surRaccourci(event) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        ouvrirAssistant();
      }
    }
    document.addEventListener('keydown', surRaccourci);
    return () => document.removeEventListener('keydown', surRaccourci);
  }, [ouvrirAssistant]);

  function apresNavigation() {
    onClose();
  }

  return (
    <>
      <div
        className={`sidebar-overlay ${open ? 'sidebar-overlay-visible' : ''}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className={`app-sidebar ${open ? 'app-sidebar-open' : ''}`} aria-label="Navigation principale">
        <div className="sidebar-header">
          <NavLink to="/dashboard" className="sidebar-brand" onClick={apresNavigation} aria-label="SYGPERS, accueil">
            <LogoSygpers taille={34} />
          </NavLink>
          <button type="button" className="sidebar-close" onClick={onClose} aria-label="Fermer le menu">
            <X size={18} />
          </button>
        </div>

        <div className="sidebar-outils">
          {/* La recherche passe par Band'IAkam : elle l'ouvre, prête à recevoir la question. */}
          <button
            type="button"
            className="sidebar-recherche"
            onClick={ouvrirAssistant}
            aria-keyshortcuts="Control+K"
            aria-label={assistant.points > 0
              ? `Rechercher avec Band’IAkam, ${assistant.points} point${assistant.points > 1 ? 's' : ''} du jour`
              : 'Rechercher avec Band’IAkam'}
          >
            <Search size={16} aria-hidden="true" />
            <span>Rechercher…</span>
            <kbd aria-hidden="true">Ctrl K</kbd>
          </button>
        </div>

        <nav className="sidebar-navigation">
          {sections.map((section, index) => (
            <div className="sidebar-section" key={section.titre || index}>
              {section.titre && <p className="sidebar-section-title">{section.titre}</p>}
              {section.pages.map((page) => (
                <LienMenu
                  key={page.path}
                  page={page}
                  nombre={page.badge ? compteurs[page.badge] : 0}
                  onNavigate={apresNavigation}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <LienMenu page={ACTIVITES} nombre={0} onNavigate={apresNavigation} />
          <MenuUtilisateur user={user} onNavigate={apresNavigation} onLogout={onLogout} />
        </div>
      </aside>
    </>
  );
}
