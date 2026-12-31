import {
  Activity,
  Archive,
  Building2,
  FileText,
  GitBranch,
  LayoutDashboard,
  Mail,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';

import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { listerComptesEnAttente } from '../../api/utilisateurs';
import { getMessagesAgents } from '../../api/messagesAgents';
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
      { path: '/messages', label: 'E-mails', icon: Mail, personnel: true, badge: 'emails' },
      { path: '/postes', label: 'Gestion des postes', icon: GitBranch, personnel: true },
    ],
  },
  {
    titre: 'Documents',
    pages: [
      { path: '/documents', label: 'Documents', icon: FileText },
      { path: '/archives', label: 'Archives', icon: Archive },
    ],
  },
  {
    titre: 'Administration',
    pages: [
      { path: '/administration', label: 'Paramétrage', icon: Settings, sauf: '/administration/demandes-inscription' },
      { path: '/administration/demandes-inscription', label: 'Inscriptions', icon: ShieldCheck, chef: true, badge: 'inscriptions' },
    ],
  },
];

const ACTIVITES = { path: '/activites', label: 'Mes activités', icon: Activity };
// Le chef y voit les activités de tous les comptes.
const ACTIVITES_AGENTS = { ...ACTIVITES, label: 'Activités des agents' };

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
  const [compteurs, setCompteurs] = useState({ inscriptions: 0, emails: 0 });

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
    // Le nombre d'e-mails à relire ; il suit chaque envoi ou écart.
    const compterEmails = () => {
      if (!estPersonnel) return;
      getMessagesAgents({ statut: 'PROPOSE' })
        .then((r) => !annule && setCompteurs((c) => ({ ...c, emails: Array.isArray(r) ? r.length : 0 })))
        .catch(() => {});
    };
    compterEmails();
    window.addEventListener('messages-agents:change', compterEmails);
    return () => {
      annule = true;
      window.removeEventListener('messages-agents:change', compterEmails);
    };
  }, [isChef, estPersonnel]);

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
          <LienMenu page={isChef ? ACTIVITES_AGENTS : ACTIVITES} nombre={0} onNavigate={apresNavigation} />
          <MenuUtilisateur user={user} onNavigate={apresNavigation} onLogout={onLogout} />
        </div>
      </aside>
    </>
  );
}
