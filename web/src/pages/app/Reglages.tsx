import { useEffect, useState, type FormEvent } from 'react';
import { api, type Hours, type Settings } from '../../api';
import { useAuth } from '../../auth';
import { capitalize, dayLong, todayParis, WEEKDAYS } from '../../format';

export function Reglages() {
  const { refresh } = useAuth();
  const [s, setS] = useState<Settings | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [closure, setClosure] = useState({ day: '', reason: '' });

  useEffect(() => {
    api<Settings>('/bakery').then(setS, (e) => setError(e.message));
  }, []);

  if (!s) return error ? <p className="error">{error}</p> : null;

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setSaved(false);
    setS({ ...s, [k]: v });
  };
  const setRange = (i: number, patch: Partial<Hours>) => set('hours', s.hours.map((h, j) => (j === i ? { ...h, ...patch } : h)));
  const shopUrl = `${location.origin}/b/${s.slug}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { slug: _slug, isDemo: _demo, ...body } = s!;
      setS(await api<Settings>('/bakery', { method: 'PUT', body }));
      setSaved(true);
      void refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <span className="print">Votre boutique</span>
          <h1 className="title">Réglages</h1>
        </div>
      </div>
      <form className="settings" onSubmit={submit}>
        <section className="panel">
          <h2>Boutique en ligne</h2>
          <p className="share">
            <a href={shopUrl} target="_blank" rel="noreferrer">{shopUrl}</a>
            <button type="button" className="btn btn--ghost btn--small" onClick={() => navigator.clipboard?.writeText(shopUrl)}>Copier le lien</button>
          </p>
          <p className="muted small">Mettez ce lien sur votre fiche Google, votre page Facebook ou une affiche au comptoir.</p>
          <div className="grid-2">
            <label className="field"><span>Nom</span><input className="input" required minLength={2} maxLength={80} value={s.name} onChange={(e) => set('name', e.target.value)} /></label>
            <label className="field"><span>Ville</span><input className="input" maxLength={80} value={s.city} onChange={(e) => set('city', e.target.value)} /></label>
            <label className="field"><span>Adresse</span><input className="input" maxLength={160} value={s.address} onChange={(e) => set('address', e.target.value)} /></label>
            <label className="field"><span>Téléphone</span><input className="input" type="tel" maxLength={30} value={s.phone} onChange={(e) => set('phone', e.target.value)} /></label>
          </div>
        </section>

        <section className="panel">
          <h2>Horaires de retrait</h2>
          <div className="week">
            {WEEKDAYS.map((name, i) => {
              const weekday = i + 1;
              const ranges = s.hours.map((h, idx) => ({ h, idx })).filter(({ h }) => h.weekday === weekday);
              return (
                <div className="week-day" key={weekday}>
                  <strong>{name}</strong>
                  <div className="ranges">
                    {!ranges.length && <span className="muted">Fermé</span>}
                    {ranges.map(({ h, idx }) => (
                      <span className="range" key={idx}>
                        <input className="input" type="time" aria-label={`${name}, ouverture`} value={h.opens} onChange={(e) => setRange(idx, { opens: e.target.value })} required />
                        –
                        <input className="input" type="time" aria-label={`${name}, fermeture`} value={h.closes} onChange={(e) => setRange(idx, { closes: e.target.value })} required />
                        <button type="button" className="btn btn--quiet btn--small" aria-label={`Supprimer cette plage du ${name}`} onClick={() => set('hours', s.hours.filter((_, j) => j !== idx))}>×</button>
                      </span>
                    ))}
                    {ranges.length < 3 && (
                      <button type="button" className="btn btn--quiet btn--small" onClick={() => set('hours', [...s.hours, { weekday, opens: ranges.length ? '15:00' : '07:00', closes: ranges.length ? '19:30' : '13:00' }])}>
                        + Plage
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="panel">
          <h2>Créneaux</h2>
          <div className="grid-2">
            <label className="field">
              <span>Durée d'un créneau</span>
              <select className="input" value={s.slotMinutes} onChange={(e) => set('slotMinutes', Number(e.target.value))}>
                {[15, 20, 30, 60].map((m) => <option key={m} value={m}>{m === 60 ? '1 heure' : `${m} minutes`}</option>)}
              </select>
            </label>
            <label className="field">
              <span>Commandes en ligne par créneau</span>
              <input className="input" type="number" min={1} max={200} required value={s.slotCapacity} onChange={(e) => set('slotCapacity', Number(e.target.value))} />
              <small>Au-delà, le créneau n'est plus proposé. Vos saisies au téléphone ne sont pas limitées.</small>
            </label>
            <label className="field">
              <span>Délai de préparation (heures)</span>
              <input className="input" type="number" min={0} max={336} required value={s.leadHours} onChange={(e) => set('leadHours', Number(e.target.value))} />
              <small>48 h : une commande passée lundi à 10 h se retire à partir de mercredi 10 h.</small>
            </label>
            <label className="field">
              <span>Commandes ouvertes sur (jours)</span>
              <input className="input" type="number" min={1} max={120} required value={s.bookingDays} onChange={(e) => set('bookingDays', Number(e.target.value))} />
            </label>
          </div>
        </section>

        <section className="panel">
          <h2>Fermetures exceptionnelles</h2>
          {s.closures.length > 0 && (
            <ul style={{ display: 'grid', gap: '0.3rem' }}>
              {s.closures.map((c) => (
                <li key={c.day} className="row" style={{ justifyContent: 'space-between' }}>
                  <span><strong>{capitalize(dayLong(c.day))}</strong> {c.reason && <span className="muted">· {c.reason}</span>}</span>
                  <button type="button" className="btn btn--quiet btn--small" onClick={() => set('closures', s.closures.filter((x) => x.day !== c.day))}>Supprimer</button>
                </li>
              ))}
            </ul>
          )}
          <div className="row" style={{ alignItems: 'end' }}>
            <label className="field"><span>Jour</span><input className="input" type="date" min={todayParis()} value={closure.day} onChange={(e) => setClosure({ ...closure, day: e.target.value })} /></label>
            <label className="field" style={{ flex: 1 }}><span>Motif (facultatif)</span><input className="input" maxLength={80} value={closure.reason} onChange={(e) => setClosure({ ...closure, reason: e.target.value })} placeholder="Congés" /></label>
            <button
              type="button"
              className="btn btn--ghost"
              disabled={!closure.day}
              onClick={() => {
                if (!s.closures.some((c) => c.day === closure.day)) set('closures', [...s.closures, closure].sort((a, b) => a.day.localeCompare(b.day)));
                setClosure({ day: '', reason: '' });
              }}
            >
              Ajouter
            </button>
          </div>
        </section>

        {error && <p className="error" role="alert">{error}</p>}
        <div className="row" style={{ position: 'sticky', bottom: 0, padding: '0.8rem 0', background: 'var(--papier)' }}>
          <button className="btn" disabled={busy}>Enregistrer les réglages</button>
          {saved && <span role="status" className="hand" style={{ fontSize: '1.2rem' }}>Réglages enregistrés.</span>}
        </div>
      </form>
    </>
  );
}
