import { Compass } from 'lucide-react';
import {
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
} from 'react-router-dom';

import DashboardPage from '../../pages/Dashboard/DashboardPage';
import LoginPage from '../../pages/Login/LoginPage';
import AppLayout from '../../components/layout/AppLayout';
import AgentsPage from '../../pages/Agents/AgentsPage';
import AgentProfilePage from '../../pages/Agents/AgentProfilePage';
import CareerAnalysisPage from '../../pages/Carrieres/CareerAnalysisPage';
import OrganisationPage from '../../pages/Organisation/OrganisationPage';
import DocumentsPage from '../../pages/Documents/DocumentsPage';
import MessagesPage from '../../pages/Messages/MessagesPage';
import NewDocumentPage from '../../pages/Documents/NewDocumentPage';
import MesActivitesPage from '../../pages/Activites/MesActivitesPage';
import ActivitesAgentsPage from '../../pages/Activites/ActivitesAgentsPage';
import ActivitesUtilisateurPage from '../../pages/Activites/ActivitesUtilisateurPage';
import AdministrationPage from '../../pages/Administration/AdministrationPage';
import DirectionsPage from '../../pages/Administration/DirectionsPage';
import ServicesPage from '../../pages/Administration/ServicesPage';
import PostesPage from '../../pages/Administration/PostesPage';
import DivisionsChefsPage from '../../pages/Administration/DivisionsChefsPage';
import ParcoursPage from '../../pages/Administration/ParcoursPage';
import DestinatairesPage from '../../pages/Administration/DestinatairesPage';
import PiecesJustificativesPage from '../../pages/Administration/PiecesJustificativesPage';
import EtablissementsProposesPage from '../../pages/Administration/EtablissementsProposesPage';
import RelevePage from '../../pages/Releve/RelevePage';
import ProfilPage from '../../pages/Profil/ProfilPage';
import PiecesManquantesPage from '../../pages/Pieces/PiecesManquantesPage';
import DemandesInscriptionPage from '../../pages/Administration/DemandesInscriptionPage';


function ProtectedLayout({ user, onLogout }) {
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AppLayout
      user={user}
      onLogout={onLogout}
    >
      <Outlet />
    </AppLayout>
  );
}

// Les e-mails aux agents : pour le chef et les agents du Service du Personnel.
function PersonnelOnly({ user, children }) {
  if (user?.role !== 'SPERS_CHEF' && user?.role !== 'SPERS_AGENT') {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function AdminOnly({ user, children }) {
  if (user?.role !== 'SPERS_CHEF') {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}





  

function NotFoundPage() {
  return (
    <div className="etat-vide">
      <span><Compass size={22} aria-hidden="true" /></span>
      <h1>Page introuvable</h1>
      <p>L’adresse demandée n’existe pas ou a changé.</p>
      <Link to="/dashboard" className="rf-btn rf-btn-primary">Retour à l’accueil</Link>
    </div>
  );
}

export default function AppRouter({
  user,
  loading,
  login,
  updateUser,
  logout,
}) {
  if (loading) {
    return (
      <div className="app-loading">
        Initialisation de l'application...
      </div>
    );
  }

  return (
    <Routes>
      <Route
        path="/login"
        element={
          user ? (
            <Navigate to="/dashboard" replace />
          ) : (
            <LoginPage onLogin={login} />
          )
        }
      />

      <Route
        element={
          <ProtectedLayout
            user={user}
            onLogout={logout}
          />
        }
      >
        <Route
          path="/"
          element={
            <Navigate
              to="/dashboard"
              replace
            />
          }
        />

        <Route
          path="/dashboard"
          element={<DashboardPage />}
        />

        <Route
          path="/profil"
          element={
            <ProfilPage
              user={user}
              onUserUpdated={updateUser}
            />
          }
        />

        <Route
          path="/organisation"
          element={<OrganisationPage user={user} />}
        />

        <Route
          path="/agents"
          element={<AgentsPage user={user} />}
        />

        <Route 
          path="/agents/:id" 
          element={<AgentProfilePage user={user} />}
        />
        <Route
          path="/carrieres/:id/analyse"
          element={<CareerAnalysisPage user={user} />}
        />
        {/* La liste des carrières a été retirée : l'analyse s'ouvre depuis les agents. */}
        <Route
          path="/carrieres"
          element={<Navigate to="/agents" replace />}
        />

      <Route
        path="/documents"
        element={<DocumentsPage user={user} />}
      />

      <Route
        path="/archives"
        element={<DocumentsPage user={user} archives />}
      />

      <Route
        path="/documents/nouveau"
        element={<NewDocumentPage user={user} />}
      />

      <Route
        path="/activites"
        // Le chef voit les activités de tous les comptes ; les autres, les leurs.
        element={user?.role === 'SPERS_CHEF' ? <ActivitesAgentsPage user={user} /> : <MesActivitesPage />}
      />

      <Route
        path="/activites/:utilisateurId"
        element={<AdminOnly user={user}><ActivitesUtilisateurPage /></AdminOnly>}
      />
  
        <Route
          path="/assistant"
          // La bulle de Bandy (AppLayout) s'y ouvre en plein écran : aucune page à part.
          element={null}
        />

        
        <Route
          path="/administration/directions"
          element={<DirectionsPage user={user} />}
        />

        <Route
          path="/administration/services"
          element={<ServicesPage user={user} />}
        />
        <Route
          path="/administration/postes"
          element={<PostesPage user={user} />}
        />
        <Route
          path="/administration/divisions"
          element={<DivisionsChefsPage user={user} />}
        />

        <Route
          path="/administration/parcours"
          element={<ParcoursPage />}
        />

        <Route
          path="/postes"
          element={<RelevePage />}
        />

        {/* L'ancienne adresse de la page, avant qu'elle ne gère aussi les postes libres. */}
        <Route
          path="/releve"
          element={<Navigate to="/postes" replace />}
        />

        <Route
          path="/pieces-manquantes"
          element={<PiecesManquantesPage />}
        />

        <Route
          path="/messages"
          element={<PersonnelOnly user={user}><MessagesPage /></PersonnelOnly>}
        />

        <Route
          path="/administration/destinataires"
          element={<DestinatairesPage user={user} />}
        />

        <Route
          path="/administration/pieces"
          element={<PiecesJustificativesPage user={user} />}
        />

        <Route
          path="/administration/etablissements"
          element={<EtablissementsProposesPage user={user} />}
        />

        <Route
          path="/administration"
          element={<AdministrationPage />}
        />

        <Route
          path="/administration/demandes-inscription"
          element={
            <AdminOnly user={user}>
              <DemandesInscriptionPage />
            </AdminOnly>
          }
        />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
