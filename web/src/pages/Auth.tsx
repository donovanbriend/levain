import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, type Me } from '../api';
import { useAuth } from '../auth';
import { Brand } from '../components/Brand';

function slugify(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function Login() {
  const navigate = useNavigate();
  const { setMe } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setMe(await api<Me>('/auth/login', { method: 'POST', body: { email, password } }));
      navigate('/app/carnet');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <Brand />
        <h1 className="title">Se connecter</h1>
        <label className="field">
          <span>E-mail</span>
          <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Mot de passe</span>
          <input className="input" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>Se connecter</button>
        <p className="small muted">
          Pas encore de boutique ? <Link to="/inscription">Créer ma boutique</Link>
        </p>
      </form>
    </main>
  );
}

export function Signup() {
  const navigate = useNavigate();
  const { setMe } = useAuth();
  const [form, setForm] = useState({ bakeryName: '', slug: '', city: '', name: '', email: '', password: '' });
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setForm((f) => ({ ...f, [k]: v, ...(k === 'bakeryName' && !slugTouched ? { slug: slugify(v) } : {}) }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      setMe(await api<Me>('/auth/signup', { method: 'POST', body: form }));
      navigate('/app/catalogue');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <form className="auth-card" onSubmit={submit}>
        <Brand />
        <h1 className="title">Créer ma boutique</h1>
        <p className="small muted">Gratuit pendant la phase de démonstration. Vous ajouterez vos produits juste après.</p>
        <label className="field">
          <span>Nom de la boulangerie</span>
          <input className="input" required minLength={2} maxLength={80} value={form.bakeryName} onChange={set('bakeryName')} />
        </label>
        <label className="field">
          <span>Adresse de votre boutique en ligne</span>
          <span className="slug-field">
            <span>/b/</span>
            <input
              className="input"
              required
              minLength={3}
              maxLength={40}
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              value={form.slug}
              onChange={(e) => {
                setSlugTouched(true);
                setForm((f) => ({ ...f, slug: e.target.value.toLowerCase() }));
              }}
            />
          </span>
          <small>Lettres minuscules, chiffres et tirets.</small>
        </label>
        <label className="field">
          <span>Ville</span>
          <input className="input" maxLength={80} value={form.city} onChange={set('city')} />
        </label>
        <label className="field">
          <span>Votre prénom</span>
          <input className="input" maxLength={80} autoComplete="given-name" value={form.name} onChange={set('name')} />
        </label>
        <label className="field">
          <span>E-mail</span>
          <input className="input" type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
        </label>
        <label className="field">
          <span>Mot de passe</span>
          <input className="input" type="password" required minLength={10} autoComplete="new-password" value={form.password} onChange={set('password')} />
          <small>10 caractères minimum.</small>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>Créer ma boutique</button>
        <p className="small muted">
          Déjà un compte ? <Link to="/connexion">Se connecter</Link>
        </p>
      </form>
    </main>
  );
}
