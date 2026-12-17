import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { api } from '../api';
import { useAuth } from '../auth';
import { Brand } from '../components/Brand';
import { DEMO_SLUG, enterDemo, REPO_URL } from './demo';

/** Bon d'exemple qui « s'écrit » au chargement. */
function HeroTicket() {
  const w = (d: number) => ({ '--d': `${d}s` }) as React.CSSProperties;
  return (
    <div className="hero-ticket" aria-hidden="true">
      <article className="ticket">
        <div className="ticket-stub">
          <span className="print">N°</span>
          <span className="hand ticket-number"><span className="writing" style={w(0.2)}>148</span></span>
          <span className="print" style={{ marginTop: '0.5rem' }}>Retrait</span>
          <span className="hand ticket-time"><span className="writing" style={w(0.5)}>10:30</span></span>
        </div>
        <div className="ticket-body">
          <div className="ticket-head">
            <span className="print">Bon de commande</span>
            <span className="print">Téléphone · jeu. 24 déc.</span>
          </div>
          <p className="hand ticket-name"><span className="writing" style={w(0.9)}>Mme Garnier</span></p>
          <ul className="ticket-lines">
            <li className="ticket-line">
              <span className="hand qty"><span className="writing" style={w(1.4)}>1</span></span>
              <span className="what">× Bûche framboise-pistache <span className="variant">8 parts</span>
                <span className="hand inscription"><span className="writing" style={w(1.7)}>« Joyeux Noël Mamie »</span></span>
              </span>
              <span className="price">46,00 €</span>
            </li>
            <li className="ticket-line">
              <span className="hand qty"><span className="writing" style={w(2.3)}>2</span></span>
              <span className="what">× Pain surprise <span className="variant">48 toasts</span></span>
              <span className="price">90,00 €</span>
            </li>
          </ul>
          <div className="ticket-foot">
            <span><span className="print">Total </span><span className="hand ticket-total">136,00 €</span></span>
          </div>
        </div>
      </article>
    </div>
  );
}

function Waitlist() {
  const [email, setEmail] = useState('');
  const [bakeryName, setBakeryName] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setState('sending');
    setError('');
    try {
      await api('/waitlist', { method: 'POST', body: { email, bakeryName } });
      setState('done');
    } catch (err) {
      setError((err as Error).message);
      setState('idle');
    }
  }

  if (state === 'done') {
    return <p className="note">C'est noté : vous serez prévenu à l'ouverture de Levain.</p>;
  }
  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: '0.8rem' }}>
      <label className="field">
        <span style={{ color: 'rgba(255,255,255,.75)' }}>E-mail</span>
        <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
      </label>
      <label className="field">
        <span style={{ color: 'rgba(255,255,255,.75)' }}>Votre boulangerie (facultatif)</span>
        <input className="input" value={bakeryName} onChange={(e) => setBakeryName(e.target.value)} />
      </label>
      {error && <p className="error">{error}</p>}
      <button className="btn" style={{ background: 'var(--souche)', color: 'var(--encre)', borderColor: 'var(--souche)' }} disabled={state === 'sending'}>
        Être prévenu à l'ouverture
      </button>
    </form>
  );
}

export function Landing() {
  const navigate = useNavigate();
  const { me, setMe } = useAuth();
  const [busy, setBusy] = useState(false);

  async function demo() {
    setBusy(true);
    try {
      setMe(await enterDemo());
      navigate('/app/carnet');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="top">
        <Brand />
        <nav className="row">
          {me ? (
            <Link className="btn btn--ghost btn--small" to="/app/carnet">Mon carnet</Link>
          ) : (
            <>
              <Link className="btn btn--quiet btn--small" to="/connexion">Se connecter</Link>
              <Link className="btn btn--ghost btn--small" to="/inscription">Créer ma boutique</Link>
            </>
          )}
        </nav>
      </header>

      <main className="wrap">
        <section className="hero">
          <div>
            <h1>
              Le carnet de commandes
              <span className="hand">sans le carnet.</span>
            </h1>
            <p className="hero-lede">
              Bûches, galettes, pièces montées : les commandes arrivent en ligne, au téléphone et au comptoir. Levain les range
              dans un seul carnet et calcule la fournée du lendemain.
            </p>
            <div className="row">
              <button className="btn" onClick={demo} disabled={busy}>Ouvrir le carnet de démo</button>
              <Link className="btn btn--ghost" to={`/b/${DEMO_SLUG}`}>Commander comme un client</Link>
            </div>
          </div>
          <HeroTicket />
        </section>

        <section className="strip" aria-label="Ce que fait Levain">
          <div>
            <span className="print">Pour le comptoir</span>
            <h2>Le carnet</h2>
            <p>Les commandes du jour rangées par heure de retrait, celles prises au téléphone comprises. Un coup de tampon quand le client repart.</p>
            <p className="hand">jeu. 24 déc. → 31 commandes</p>
          </div>
          <div>
            <span className="print">Pour le labo</span>
            <h2>La fournée</h2>
            <p>La veille, les quantités à produire et les inscriptions à écrire sur les gâteaux, sur une feuille prête à imprimer.</p>
            <p className="hand">14 bûches framboise, 6 parts</p>
          </div>
          <div>
            <span className="print">Pour vos clients</span>
            <h2>La boutique</h2>
            <p>Une page de commande à votre nom. Le client choisit son créneau de retrait ; un créneau plein n'est plus proposé.</p>
            <p className="hand">/b/votre-boulangerie</p>
          </div>
        </section>

        <section className="pricing" id="tarifs">
          <div style={{ display: 'grid', gap: '0.8rem' }}>
            <span className="print">Tarif envisagé</span>
            <p className="price">19 €</p>
            <p>par mois et par boutique, sans commission sur vos ventes ni engagement.</p>
            <p className="note">Levain n'est pas encore commercialisé : la démo ci-dessus est complète, l'ouverture viendra ensuite.</p>
          </div>
          <Waitlist />
        </section>
      </main>

      <footer className="wrap footer">
        <p>
          Levain est un projet de Donovan, développeur fullstack à Bordeaux. Le Fournil d'Augustine, la boulangerie de démonstration,
          est fictive. <a href={REPO_URL}>Code source sur GitHub</a>.
        </p>
      </footer>
    </>
  );
}
