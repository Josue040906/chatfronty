import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../api/client';
import { getProfil } from '../api/profil';
import { adopterSession, ecrireSession, effacerSession } from '../utils/sessionStore';

const getStoredUser = () => {
  const savedUser = adopterSession();

  if (!savedUser) {
    return null;
  }

  try {
    const utilisateur = JSON.parse(savedUser);
    if (!utilisateur?.accessToken) {
      effacerSession();
      return null;
    }
    return utilisateur;
  } catch (error) {
    console.error('Failed to parse stored user', error);
    effacerSession();
    return null;
  }
};

export function useAuth() {
  const [user, setUser] = useState(getStoredUser);

  useEffect(() => {
    const expireSession = () => {
      effacerSession();
      setUser(null);
    };

    window.addEventListener('auth:session-expired', expireSession);
    return () => {
      window.removeEventListener('auth:session-expired', expireSession);
    };
  }, []);

  useEffect(() => {
    if (!user?.userId) {
      return undefined;
    }

    let cancelled = false;

    async function refreshUserPhoto() {
      try {
        const profile = await getProfil(user.userId);

        if (cancelled) {
          return;
        }

        setUser((currentUser) => {
          if (!currentUser || currentUser.userId !== user.userId) {
            return currentUser;
          }

          const updatedUser = {
            ...currentUser,
            photo: profile.photo || '',
          };

          ecrireSession(updatedUser);
          return updatedUser;
        });
      } catch (error) {
        if (error.status === 401) {
          return;
        }
        console.error('Impossible de synchroniser la photo utilisateur.', error);
      }
    }

    refreshUserPhoto();

    return () => {
      cancelled = true;
    };
  }, [user?.userId]);

  const login = async (credentials) => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/utilisateurs/login`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: credentials.email,
            password: credentials.password,
          }),
        }
      );

      if (response.status === 401) {
        return {
          success: false,
          error: 'Adresse e-mail ou mot de passe incorrect.',
        };
      }

      if (!response.ok) {
        throw new Error('Erreur lors de la connexion.');
      }

      const utilisateur = await response.json();

      const connectedUser = {
        userId: utilisateur.userId,
        accessToken: utilisateur.accessToken,
        employeId: utilisateur.employeId,
        email: utilisateur.email,
        role: utilisateur.role,
        statutCompte: utilisateur.statutCompte,

        matricule: utilisateur.matricule,
        nom: utilisateur.nom,
        prenom: utilisateur.prenom,

        photo: utilisateur.photo,
        poste: utilisateur.poste,

        codeService: utilisateur.codeService,
        service: utilisateur.service,

        directionId: utilisateur.directionId,
        direction: utilisateur.direction,
      };

      ecrireSession(connectedUser, { connexion: true });

      setUser(connectedUser);

      return {
        success: true,
        user: connectedUser,
      };
    } catch (error) {
      console.error('Erreur de connexion', error);

      return {
        success: false,
        error: 'Impossible de se connecter au serveur.',
      };
    }
  };

  const updateUser = (updates) => {
    if (!user) {
      return;
    }

    const updatedUser = {
      ...user,
      ...updates,
    };

    ecrireSession(updatedUser);
    setUser(updatedUser);
  };

  const logout = async () => {
    effacerSession();
    setUser(null);
  };

  return {
    user,
    loading: false,
    login,
    updateUser,
    logout,
  };
}