import { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { MINISTERE } from '../../config/ministere';
import LogoSygpers, { LogoMarque } from '../../components/brand/LogoSygpers';
import { inscrireUtilisateur } from '../../api/utilisateurs';

function PasswordInput({ id, value, onChange, placeholder, autoComplete }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="login-input-wrapper">
      <LockKeyhole size={17} />

      <input
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        required
      />

      <button
        type="button"
        className="login-password-toggle"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        aria-pressed={visible}
        aria-controls={id}
      >
        {visible ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  );
}

export default function LoginPage({ onLogin }) {
  const [mode, setMode] = useState('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [matricule, setMatricule] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  const switchMode = (newMode) => {
    setMode(newMode);
    setError('');
    setSuccess('');
  };

  const handleLoginSubmit = async (event) => {
    event.preventDefault();

    setError('');
    setSuccess('');
    setIsSubmitting(true);

    try {
      const result = await onLogin({ email, password });

      if (!result.success) {
        setError(result.error || 'Échec de la connexion.');
      }
    } catch {
      setError('Une erreur est survenue lors de la connexion.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (event) => {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }

    setIsSubmitting(true);

    try {
      await inscrireUtilisateur(
        matricule.trim(),
        email.trim(),
        password
      );

      setSuccess(
        'Votre demande a été envoyée. Vous pourrez vous connecter après validation par un administrateur.'
      );

      setEmail('');
      setPassword('');
      setMatricule('');
      setConfirmPassword('');

      setTimeout(() => {
        setMode('login');
        setSuccess('');
      }, 1800);
    } catch (error) {
      setError(
        error.message ||
          'Impossible de créer le compte.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const isLogin = mode === 'login';

  return (
    <main className="login-page">
      <section className="login-brand-panel">
        <div className="login-brand-content">
          <LogoMarque taille={88} variante="sceau" />
          <p className="login-marque">SYGPERS</p>
          <p className="login-presentation">Système de gestion du personnel</p>

          <p className="login-eyebrow">
            {MINISTERE}
          </p>
          <p className="login-devise">
            Chaque carrière,
            {' '}<span>marche après marche.</span>
          </p>
        </div>

        {/* Le motif : une carrière en escalier, la marche du moment en or. */}
        <div className="login-escalier" aria-hidden="true">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((marche) => <i key={marche} style={{ '--marche': marche }} />)}
        </div>
      </section>

      <section className="login-form-panel">
        <div className="login-form-wrapper">
          <div className="login-mobile-brand">
            <LogoSygpers taille={36} />
          </div>

          <div className="login-heading">
            <h1>Bienvenue</h1>
            <p>{isLogin ? 'Connectez-vous pour accéder à SYGPERS.' : 'Créez votre compte avec votre matricule.'}</p>
          </div>

          <div className="login-mode-switch">
            <button
              type="button"
              className={isLogin ? 'active' : ''}
              onClick={() => switchMode('login')}
            >
              Se connecter
            </button>

            <button
              type="button"
              className={!isLogin ? 'active' : ''}
              onClick={() => switchMode('register')}
            >
              Créer un compte
            </button>
          </div>

          {isLogin ? (
            <form
              onSubmit={handleLoginSubmit}
              className="login-form"
            >
              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}

              <div className="login-field">
                <label htmlFor="login-email">
                  Adresse e-mail
                </label>

                <div className="login-input-wrapper">
                  <Mail size={17} />

                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(event) =>
                      setEmail(event.target.value)
                    }
                    placeholder="nom@exemple.mg"
                    autoComplete="email"
                    required
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="login-password">
                  Mot de passe
                </label>

                <PasswordInput
                  id="login-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Votre mot de passe"
                  autoComplete="current-password"
                />
              </div>

              <button
                type="submit"
                className="login-submit"
                disabled={isSubmitting}
              >
                <span>
                  {isSubmitting
                    ? 'Connexion...'
                    : 'Se connecter'}
                </span>

                {!isSubmitting && (
                  <ArrowRight size={17} />
                )}
              </button>
            </form>
          ) : success ? (
            <div className="login-success-card" role="status">
              <span className="login-success-icon" aria-hidden="true">
                <Sparkles size={22} />
              </span>
              <p>{success}</p>
            </div>
          ) : (
            <form
              onSubmit={handleRegisterSubmit}
              className="login-form"
            >
              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}

              <div className="login-field">
                <label htmlFor="register-matricule">
                  Matricule
                </label>

                <div className="login-input-wrapper">
                  <UserRound size={17} />

                  <input
                    id="register-matricule"
                    type="text"
                    value={matricule}
                    onChange={(event) =>
                      setMatricule(event.target.value)
                    }
                    placeholder="Ex. MEF003"
                    autoComplete="username"
                    required
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="register-email">
                  Adresse e-mail
                </label>

                <div className="login-input-wrapper">
                  <Mail size={17} />

                  <input
                    id="register-email"
                    type="email"
                    value={email}
                    onChange={(event) =>
                      setEmail(event.target.value)
                    }
                    placeholder="nom@exemple.mg"
                    autoComplete="email"
                    required
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="register-password">
                  Mot de passe
                </label>

                <PasswordInput
                  id="register-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Votre mot de passe"
                  autoComplete="new-password"
                />
              </div>

              <div className="login-field">
                <label htmlFor="register-confirm-password">
                  Confirmer le mot de passe
                </label>

                <PasswordInput
                  id="register-confirm-password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  placeholder="Répétez votre mot de passe"
                  autoComplete="new-password"
                />
              </div>

              <button
                type="submit"
                className="login-submit"
                disabled={isSubmitting}
              >
                <span>
                  {isSubmitting
                    ? 'Création...'
                    : 'Créer mon compte'}
                </span>

                {!isSubmitting && (
                  <ArrowRight size={17} />
                )}
              </button>
            </form>
          )}

          {!isLogin && (
            <p className="login-note">
              Le matricule permet d’identifier automatiquement votre fiche agent.
            </p>
          )}
        </div>
      </section>
    </main>
  );
}
