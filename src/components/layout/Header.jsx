import TexteAvecAgent from '../agents/TexteAvecAgent';
import ThemeToggle from './ThemeToggle';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  Bell,
  CircleCheck,
  CircleX,
  FileCheck2,
  Hourglass,
  Mail,
  MailCheck,
  TrendingUp,
  UserPlus,
  ChevronRight,
  Menu,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import {
  emailNotification,
  getNotifications,
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../api/notifications';
import { useMessageAgent } from '../messages/messageAgentContext';
import { useToast } from '../ui/toastContext';
import { estServicePersonnel } from '../../utils/session';
import { basculerBandiakam, ecouterEtatBandiakam } from '../assistant/bandiakam-events';
import { filAriane, nomPage, suivreNomPage } from '../../utils/filAriane';
import { LogoMarque } from '../brand/LogoSygpers';

/** L'icône et la couleur d'une alerte, selon sa nature. */
const NATURES = {
  ANCIENNETE_ATTEINTE: { Icone: TrendingUp, ton: 'carriere' },
  ANCIENNETE_UN_MOIS: { Icone: TrendingUp, ton: 'bientot' },
  RETRAITE_PROCHE: { Icone: Hourglass, ton: 'retraite' },
  NOUVEL_AGENT: { Icone: UserPlus, ton: 'affectation' },
  DOCUMENT_ACCEPTE: { Icone: CircleCheck, ton: 'carriere' },
  DOCUMENT_APPLIQUE: { Icone: FileCheck2, ton: 'carriere' },
  DOCUMENT_APPLICABLE: { Icone: FileCheck2, ton: 'bientot' },
  DOCUMENT_REFUSE: { Icone: CircleX, ton: 'refus' },
  DECISION_ECHEC: { Icone: CircleX, ton: 'refus' },
  // Une descente de niveau ou une rétrogradation : permise, mais signalée.
  AVERTISSEMENT: { Icone: AlertTriangle, ton: 'refus' },
};

function formatNotificationDate(value) {
  if (!value) {
    return '';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function getNotificationErrorMessage(error, action) {
  if (error.code === 'RH_DATA_UNAVAILABLE') {
    return 'Le service répond, mais ne peut pas lire les données de notification. Vérifiez la connexion à la base de données et l’application de la migration V20261020_02__notifications_in_app.sql.';
  }

  return action;
}

export default function Header({
  user,
  onMenuClick,
}) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const { ouvrir: ouvrirMessage } = useMessageAgent();
  const toast = useToast();
  const peutEcrire = estServicePersonnel();
  const [emailEnCours, setEmailEnCours] = useState(null);

  /** Prévenir l'agent : l'e-mail de cette situation s'ouvre pour être relu (rien n'est envoyé). */
  async function prevenir(notification) {
    setEmailEnCours(notification.id);
    try {
      const message = await emailNotification(notification.id);
      setNotificationsOpen(false);
      ouvrirMessage(message);
    } catch (err) {
      toast.erreur(err?.message || 'L’e-mail n’a pas pu être préparé.');
    } finally {
      setEmailEnCours(null);
    }
  }
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState('');
  const [notificationActionError, setNotificationActionError] = useState('');
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [updatingNotificationIds, setUpdatingNotificationIds] = useState([]);

  const notificationsRef = useRef(null);
  const markingAllReadRef = useRef(false);
  const userId = user?.userId;
  const [assistant, setAssistant] = useState({ ouvert: false, points: 0 });
  // L'état de Band'IAkam (ouvert, points du jour non vus), publié par l'assistant.
  useEffect(() => ecouterEtatBandiakam(setAssistant), []);
  const chemin = useLocation().pathname;
  const nom = useSyncExternalStore(suivreNomPage, nomPage);
  const fil = filAriane(chemin, user?.role).map((maillon, index, liste) => (
    index === liste.length - 1 && nom.label && nom.chemin === chemin ? { ...maillon, label: nom.label } : maillon));

  const chargerNotifications = useCallback(async (signal, showLoading = false) => {
    if (!userId) {
      setNotifications([]);
      setUnreadCount(0);
      setNotificationsError('');
      setNotificationsLoading(false);
      return;
    }

    if (showLoading) {
      setNotificationsLoading(true);
    }

    try {
      const data = await getNotifications(signal);
      setNotifications(data.notifications);
      setUnreadCount(data.nonLues);
      setNotificationsError('');
      return data;
    } catch (error) {
      if (error.status === 401) {
        return null;
      }
      if (error.name !== 'AbortError') {
        console.error(
          'Erreur lors du chargement des notifications :',
          error
        );
        setNotificationsError(
          getNotificationErrorMessage(
            error,
            'Impossible de charger les notifications. Réessayez.'
          )
        );
      }
      return null;
    } finally {
      if (showLoading && !signal?.aborted) {
        setNotificationsLoading(false);
      }
    }
  }, [userId]);

  // Un e-mail envoyé ou écarté : le bouton de sa notification change d'état.
  useEffect(() => {
    const rafraichir = () => { void chargerNotifications(); };
    window.addEventListener('messages-agents:change', rafraichir);
    return () => window.removeEventListener('messages-agents:change', rafraichir);
  }, [chargerNotifications]);

  useEffect(() => {
    const controller = new AbortController();
    const initialLoad = window.setTimeout(() => {
      chargerNotifications(controller.signal, true);
    }, 0);

    const interval = window.setInterval(() => {
      chargerNotifications(controller.signal);
    }, 30000);

    return () => {
      controller.abort();
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [chargerNotifications]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(event.target)
      ) {
        setNotificationsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const marquerCommeLue = async (notification) => {
    if (!notification?.id || notification.lueLe || updatingNotificationIds.includes(notification.id)) {
      return;
    }

    setNotificationActionError('');
    setUpdatingNotificationIds((current) => [...current, notification.id]);

    try {
      await markNotificationRead(notification.id);
      setNotifications((current) => current.map((item) => (
        item.id === notification.id
          ? { ...item, lueLe: new Date().toISOString() }
          : item
      )));
      setUnreadCount((current) => Math.max(current - 1, 0));
    } catch (error) {
      console.error(
        'Erreur lors du marquage de la notification :',
        error
      );
      setNotificationActionError(
        getNotificationErrorMessage(
          error,
          'Impossible de marquer cette notification comme lue.'
        )
      );
    } finally {
      setUpdatingNotificationIds((current) => (
        current.filter((id) => id !== notification.id)
      ));
    }
  };

  const supprimerNotification = async (notification) => {
    if (!notification?.id || updatingNotificationIds.includes(notification.id)) {
      return;
    }

    setNotificationActionError('');
    setUpdatingNotificationIds((current) => [...current, notification.id]);

    try {
      await deleteNotification(notification.id);
      setNotifications((current) => current.filter((item) => item.id !== notification.id));
      if (!notification.lueLe) {
        setUnreadCount((current) => Math.max(current - 1, 0));
      }
    } catch (error) {
      console.error('Erreur lors de la suppression de la notification :', error);
      setNotificationActionError(
        getNotificationErrorMessage(
          error,
          'Impossible de supprimer cette notification.'
        )
      );
    } finally {
      setUpdatingNotificationIds((current) => current.filter((id) => id !== notification.id));
    }
  };

  const marquerToutesCommeLues = async (force = false) => {
    if ((!force && unreadCount === 0) || markingAllReadRef.current) {
      return;
    }

    markingAllReadRef.current = true;
    setNotificationActionError('');
    setMarkingAllRead(true);

    try {
      await markAllNotificationsRead();
      const readAt = new Date().toISOString();
      setNotifications((current) => current.map((notification) => (
        notification.lueLe
          ? notification
          : { ...notification, lueLe: readAt }
      )));
      setUnreadCount(0);
    } catch (error) {
      console.error(
        'Erreur lors du marquage de toutes les notifications :',
        error
      );
      setNotificationActionError(
        getNotificationErrorMessage(
          error,
          'Impossible de marquer toutes les notifications comme lues.'
        )
      );
    } finally {
      markingAllReadRef.current = false;
      setMarkingAllRead(false);
    }
  };

  const basculerNotifications = async () => {
    if (notificationsOpen) {
      setNotificationsOpen(false);
      return;
    }

    setNotificationsOpen(true);
    setNotificationActionError('');
    const data = await chargerNotifications(undefined, true);
    if (data && data.nonLues > 0) {
      await marquerToutesCommeLues(true);
    }
  };

  return (
    <header className="app-header">
      <div className="header-left">
        <button
          type="button"
          className="header-menu-button"
          onClick={onMenuClick}
          aria-label="Ouvrir le menu"
        >
          <Menu size={20} />
        </button>

        <div className="header-brand-mobile">
          <LogoMarque taille={30} />
        </div>

        <nav className="fil-ariane" aria-label="Fil d’Ariane">
          <ol>
            {fil.map((maillon, index) => {
              const dernier = index === fil.length - 1;
              return (
                <li key={maillon.label}>
                  {index > 0 && <ChevronRight size={14} aria-hidden="true" />}
                  {maillon.to && !dernier
                    ? <Link to={maillon.to}>{maillon.label}</Link>
                    : <span aria-current={dernier ? 'page' : undefined}>{maillon.label}</span>}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      <div className="header-right">
        <div className="header-theme">
          <ThemeToggle />
        </div>

        <div className="notification-wrapper" ref={notificationsRef}>
          <button
            type="button"
            className="header-icon-button"
            aria-label={`Notifications${unreadCount > 0
              ? `, ${unreadCount} non lue${unreadCount > 1 ? 's' : ''}`
              : ''}`}
            aria-expanded={notificationsOpen}
            onClick={() => void basculerNotifications()}
          >
            <Bell size={18} />

            {unreadCount > 0 && (
              <span className="notification-count">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <section className="notification-panel" aria-label="Notifications">
              <div className="notification-panel-header">
                <div>
                  <strong>Notifications</strong>
                  {unreadCount > 0 && (
                    <span>
                      {unreadCount} non lue{unreadCount > 1 ? 's' : ''}
                    </span>
                  )}
                </div>

                {unreadCount > 0 && (
                  <button
                    type="button"
                    className="notification-read-all"
                    onClick={marquerToutesCommeLues}
                    disabled={markingAllRead}
                  >
                    {markingAllRead ? 'Mise à jour…' : 'Tout lire'}
                  </button>
                )}
              </div>

              <div className="notification-list" aria-live="polite">
                {notificationActionError && (
                  <p className="notification-error" role="alert">
                    {notificationActionError}
                  </p>
                )}

                {notificationsError && (
                  <div className="notification-error-state" role="alert">
                    <p>{notificationsError}</p>
                    <button
                      type="button"
                      onClick={() => chargerNotifications(undefined, true)}
                    >
                      Réessayer
                    </button>
                  </div>
                )}

                {notificationsLoading && notifications.length === 0 ? (
                  <div className="notification-empty" role="status">
                    <p>Chargement des notifications…</p>
                  </div>
                ) : notifications.length === 0 && !notificationsError ? (
                  <div className="notification-empty">
                    <Bell size={22} />
                    <p>Aucune notification.</p>
                  </div>
                ) : (
                  notifications.map((notification) => {
                    const isRead = Boolean(notification.lueLe);
                    const isUpdating = updatingNotificationIds.includes(notification.id);

                    return (
                      <div className="notification-row" key={notification.id}>
                        {/* Un clic sur la notification la marque comme lue ; le nom de l'agent mène à son profil. */}
                        <div
                          className={`notification-item ${
                            isRead ? 'notification-read' : 'notification-unread'
                          }`}
                          onClick={() => marquerCommeLue(notification)}
                        >
                          {(() => {
                            const { Icone, ton } = NATURES[notification.type] || { Icone: Bell, ton: 'autre' };
                            return (
                              <span className={`notification-item-icon courriel-icone is-${ton}`}>
                                <Icone size={16} />
                              </span>
                            );
                          })()}

                          <span className="notification-item-content">
                            <strong>{notification.titre}</strong>
                            <span className="notification-message">
                              <TexteAvecAgent
                                texte={notification.message}
                                agentId={notification.employeId}
                                nom={notification.employeNom}
                                onNavigate={() => { setNotificationsOpen(false); void marquerCommeLue(notification); }}
                              />
                            </span>
                          </span>

                          {!isRead && (
                            <button
                              type="button"
                              className="notification-unread-dot"
                              aria-label={`Marquer comme lue : ${notification.titre}`}
                              title="Marquer comme lue"
                              disabled={isUpdating}
                              onClick={(event) => { event.stopPropagation(); void marquerCommeLue(notification); }}
                            />
                          )}
                        </div>
                        <div className="notification-pied">
                        <time>{formatNotificationDate(notification.creeLe)}</time>
                        {peutEcrire && notification.employeId && (
                          <button
                            type="button"
                            className={`notification-email-button${notification.messageStatut === 'ENVOYE' ? ' is-envoye' : ''}${notification.messageStatut === 'ECARTE' ? ' is-ecarte' : ''}`}
                            onClick={() => void prevenir(notification)}
                            disabled={emailEnCours === notification.id}
                            title={notification.messageStatut === 'ENVOYE'
                              ? 'Un e-mail a déjà été envoyé à l’agent pour cette situation'
                              : notification.messageStatut === 'ECARTE'
                                ? 'L’e-mail de cette situation a été écarté'
                                : 'Prévenir l’agent par e-mail : vous relisez avant d’envoyer'}
                          >
                            {notification.messageStatut === 'ENVOYE'
                              ? <><MailCheck size={13} />Envoyé</>
                              : notification.messageStatut === 'ECARTE'
                                ? <><Mail size={13} />Écarté</>
                                : <><Mail size={13} />Prévenir {String(notification.employeNom || 'l’agent').split(' ')[0]}</>}
                          </button>
                        )}
                        <button
                          type="button"
                          className="notification-delete-button"
                          aria-label={`Supprimer la notification : ${notification.titre}`}
                          title="Supprimer cette notification"
                          onClick={() => void supprimerNotification(notification)}
                          disabled={isUpdating}
                        >
                          <Trash2 size={15} />
                        </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>

        <button
          type="button"
          className="header-bandiakam"
          onClick={basculerBandiakam}
          aria-pressed={assistant.ouvert}
          aria-label={assistant.points > 0
            ? `Band’IAkam, assistant : ${assistant.points} point${assistant.points > 1 ? 's' : ''} du jour`
            : 'Band’IAkam, assistant'}
        >
          <span className="header-bandiakam-icone"><Sparkles size={15} aria-hidden="true" /></span>
          Band’IAkam
          {assistant.points > 0 && <span className="header-bandiakam-points" aria-hidden="true">{assistant.points}</span>}
        </button>
      </div>
    </header>
  );
}
