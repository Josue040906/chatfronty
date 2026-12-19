import { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import Header from './Header';
import AssistantFloating from '../assistant/AssistantFloating';
import MessageAgentProvider from '../messages/MessageAgentProvider';

export default function AppLayout({
  user,
  onLogout,
  children,
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // « / » place le curseur dans la recherche de l'écran, comme l'indique la touche affichée.
  useEffect(() => {
    function surTouche(event) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      const champ = document.querySelector('.app-content .rf-search input');
      if (!champ) return;
      event.preventDefault();
      champ.focus();
    }
    document.addEventListener('keydown', surTouche);
    return () => document.removeEventListener('keydown', surTouche);
  }, []);

  return (
    // Une seule palette (« Cèdre & or ») pour tous les comptes.
    <div className="app-shell admin-theme">
      {/* La fenêtre d'envoi d'un e-mail à un agent, ouvrable depuis n'importe quel écran. */}
      <MessageAgentProvider>
      <Sidebar
        user={user}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={onLogout}
      />

      <div className="app-main">
        <Header
          user={user}
          onMenuClick={() => setSidebarOpen(true)}
        />

        <main className="app-content">
          {children}
        </main>
      </div>

      {/* Assistant disponible sur toutes les pages protégées */}
      <AssistantFloating key={user?.userId || 'anonymous'} user={user} />
      </MessageAgentProvider>
    </div>
  );
}