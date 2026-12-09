import {
  Activity,
  BarChart3,
  Building2,
  ChevronDown,
  FilePlus2,
  FileText,
  GitBranch,
  LayoutDashboard,
  Plus,
  Settings,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

import { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { listerComptesEnAttente } from '../../api/utilisateurs';
import { basculerBandiakam, ecouterEtatBandiakam } from '../assistant/bandiakam-events';
import LogoSygpers from '../brand/LogoSygpers';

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
      { path: '/documents', label: 'Documents RH', icon: FileText, exact: true },
    ],
  },
  {
    titre: 'Administration',
    pages: [
      { path: '/administration', label: 'Paramétrage', icon: Settings, exact: true },
      { path: '/administration/demandes-inscription', label: 'Demandes d’inscription', icon: ShieldCheck, chef: true, badge: 'inscriptions' },
    ],
  },
];

const ACTIVITES = { path: '/activites', label: 'Mes activités', icon: Activity };

const CREATIONS = [
  { path: '/documents/nouveau', label: 'Nouveau document', icon: FilePlus2 },
  { path: '/agents?nouveau=1', label: 'Ajouter un agent', icon: UserPlus, personnel: true },
];

function LienMenu({ page, nombre, onNavigate }) {
  const Icon = page.icon;
  return (
    <NavLink
      to={page.path}
      end={page.exact}
      className={({ isActive }) => `sidebar-link${isActive ? ' is-active' : ''}`}
      onClick={onNavigate}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      <span className="sidebar-link-label">{page.label}</span>
      {nombre > 0 && <span className="sidebar-count" aria-label={`${nombre} en attente`}>{nombre > 99 ? '99+' : nombre}</span>}
    </NavLink>
  );
}

export default function Sidebar({ user, open, onClose }) {
  const isChef = user?.role === 'SPERS_CHEF';
  const estPersonnel = isChef || user?.role === 'SPERS_AGENT';
  const autorise = (page) => (!page.personnel || estPersonnel) && (!page.chef || isChef);
  const [compteurs, setCompteurs] = useState({ inscriptions: 0 });
  const [creerOuvert, setCreerOuvert] = useState(false);
  const [assistant, setAssistant] = useState({ ouvert: false, points: 0 });
  const creer = useRef(null);

  const sections = SECTIONS
    .map((section) => ({ ...section, pages: section.pages.filter(autorise) }))
    .filter((section) => section.pages.length > 0);
  const creations = CREATIONS.filter(autorise);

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

  // Le menu « Nouveau » se ferme avec Échap ou un clic ailleurs.
  useEffect(() => {
    if (!creerOuvert) return undefined;
    function surTouche(event) {
      if (event.key === 'Escape') setCreerOuvert(false);
    }
    function surClic(event) {
      if (creer.current && !creer.current.contains(event.target)) setCreerOuvert(false);
    }
    document.addEventListener('keydown', surTouche);
    document.addEventListener('mousedown', surClic);
    return () => {
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('mousedown', surClic);
    };
  }, [creerOuvert]);

  function apresNavigation() {
    setCreerOuvert(false);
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

        <button
          type="button"
          className={`sidebar-assistant${assistant.ouvert ? ' is-open' : ''}`}
          onClick={() => {
            basculerBandiakam();
            onClose();
          }}
          aria-pressed={assistant.ouvert}
          aria-label={assistant.points > 0
            ? `Band’IAkam, assistant RH : ${assistant.points} point${assistant.points > 1 ? 's' : ''} du jour`
            : 'Band’IAkam, assistant RH'}
        >
          <span className="sidebar-assistant-icon"><Sparkles size={17} aria-hidden="true" /></span>
          <span className="sidebar-assistant-text">
            <strong>Band’IAkam</strong>
            <span>Assistant RH</span>
          </span>
          {assistant.points > 0 && <span className="sidebar-count" aria-hidden="true">{assistant.points}</span>}
        </button>

        {creations.length > 0 && (
          <div className="sidebar-create" ref={creer}>
            <button
              type="button"
              className="sidebar-create-button"
              onClick={() => setCreerOuvert((valeur) => !valeur)}
              aria-expanded={creerOuvert}
              aria-haspopup="menu"
            >
              <Plus size={16} strokeWidth={2.2} aria-hidden="true" />
              Nouveau
              <ChevronDown size={15} className="sidebar-create-chevron" aria-hidden="true" />
            </button>
            {creerOuvert && (
              <ul className="sidebar-create-menu" role="menu">
                {creations.map((page) => {
                  const Icon = page.icon;
                  return (
                    <li key={page.path} role="none">
                      <NavLink to={page.path} role="menuitem" onClick={apresNavigation}>
                        <Icon size={16} aria-hidden="true" />
                        {page.label}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}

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
        </div>
      </aside>
    </>
  );
}
