import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError, type Product, type Shop as ShopData, type Slot } from '../../api';
import { Brand } from '../../components/Brand';
import { Stepper } from '../../components/Stepper';
import { dayShort, eur, plural } from '../../format';
import { NotFound } from '../NotFound';

type Line = { quantity: number; inscription: string };

/** Boutique publique : le client remplit son bon de commande et choisit son créneau de retrait. */
export function Shop() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const [shop, setShop] = useState<ShopData | null>(null);
  const [missing, setMissing] = useState(false);
  const [lines, setLines] = useState<Record<string, Line>>({});
  const [date, setDate] = useState('');
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [time, setTime] = useState('');
  const [customer, setCustomer] = useState({ customerName: '', customerPhone: '', customerEmail: '', note: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ShopData>(`/public/${slug}`).then(
      (s) => {
        setShop(s);
        setDate(s.days[0] ?? '');
        document.title = `${s.bakery.name} · commandes`;
      },
      (e) => (e instanceof ApiError && e.status === 404 ? setMissing(true) : setError(e.message)),
    );
  }, [slug]);

  useEffect(() => {
    if (!date) return;
    setSlots(null);
    setTime('');
    api<Slot[]>(`/public/${slug}/slots?date=${date}`).then(setSlots, (e) => setError(e.message));
  }, [slug, date]);

  const variants = useMemo(
    () => new Map((shop?.products ?? []).flatMap((p) => p.variants.map((v) => [v.id!, { ...v, product: p }]))),
    [shop],
  );
  const groups = useMemo(() => {
    const m = new Map<string, Product[]>();
    for (const p of shop?.products ?? []) m.set(p.category || 'Nos produits', [...(m.get(p.category || 'Nos produits') ?? []), p]);
    return [...m.entries()];
  }, [shop]);

  if (missing) return <NotFound message="Aucune boulangerie n'a cette adresse. Vérifiez le lien qu'on vous a donné." />;
  if (!shop) return error ? <p className="error">{error}</p> : null;

  const picked = Object.entries(lines).filter(([, l]) => l.quantity > 0);
  const total = picked.reduce((s, [id, l]) => s + (variants.get(id)?.priceCents ?? 0) * l.quantity, 0);
  const setQty = (id: string, quantity: number) => setLines((ls) => ({ ...ls, [id]: { inscription: ls[id]?.inscription ?? '', quantity } }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!picked.length) return setError('Votre bon est vide : choisissez au moins un produit.');
    if (!time) return setError('Choisissez une heure de retrait.');
    setBusy(true);
    setError('');
    try {
      const { id } = await api<{ id: string }>(`/public/${slug}/orders`, {
        method: 'POST',
        body: {
          ...customer,
          pickupDate: date,
          pickupTime: time,
          items: picked.map(([variantId, l]) => ({ variantId, quantity: l.quantity, inscription: l.inscription })),
        },
      });
      navigate(`/b/${slug}/commande/${id}`);
    } catch (err) {
      setError((err as Error).message);
      if (err instanceof ApiError && err.status === 409) {
        api<Slot[]>(`/public/${slug}/slots?date=${date}`).then(setSlots);
        setTime('');
      }
    } finally {
      setBusy(false);
    }
  }

  const b = shop.bakery;
  return (
    <>
      {b.isDemo && (
        <p className="demo-banner" style={{ margin: 0 }}>
          <strong>Boutique de démonstration.</strong>
          <span>Boulangerie fictive : votre commande arrivera dans le <Link to="/">carnet de démo</Link>, rien n'est fabriqué ni payé.</span>
        </p>
      )}
      <div className="wrap">
        <header className="shop-head">
          <span className="print">Commandes à retirer en boutique</span>
          <h1>{b.name}</h1>
          <p className="muted" style={{ marginTop: '0.5rem' }}>
            {[b.address, b.city].filter(Boolean).join(', ')}
            {b.phone && <> · <a href={`tel:${b.phone.replace(/\s/g, '')}`}>{b.phone}</a></>}
          </p>
        </header>

        <div className="shop">
          <div>
            {!groups.length && <p className="muted" style={{ padding: '2rem 0' }}>Cette boulangerie n'a encore rien mis en commande en ligne. Appelez-la directement.</p>}
            {groups.map(([cat, products]) => (
              <section key={cat}>
                <h2 className="print shop-cat" style={{ fontSize: '0.95rem', color: 'var(--croute)' }}>{cat}</h2>
                {products.map((p) => (
                  <article className="shop-product" key={p.id}>
                    <h3>{p.name}</h3>
                    {p.description && <p className="muted small">{p.description}</p>}
                    <div className="shop-variants">
                      {p.variants.map((v) => (
                        <span className="shop-variant" key={v.id} data-picked={(lines[v.id!]?.quantity ?? 0) > 0}>
                          <span>{v.label && <>{v.label} · </>}<strong>{eur(v.priceCents)}</strong></span>
                          <Stepper value={lines[v.id!]?.quantity ?? 0} onChange={(n) => setQty(v.id!, n)} label={`${p.name} ${v.label}`} max={v.priceCents < 500 ? 200 : 20} />
                        </span>
                      ))}
                    </div>
                  </article>
                ))}
              </section>
            ))}
          </div>

          <form className="order-pad" onSubmit={submit} aria-label="Votre bon de commande">
            <article className="ticket">
              <div className="ticket-stub"><span className="vertical">Votre bon de commande</span></div>
              <div className="ticket-body" style={{ gap: '0.9rem' }}>
                <ul className="ticket-lines" style={{ borderTop: 0, paddingTop: 0 }}>
                  {!picked.length && <li className="muted small">Choisissez vos produits : ils s'inscrivent ici.</li>}
                  {picked.map(([id, l]) => {
                    const v = variants.get(id)!;
                    return (
                      <li className="ticket-line" key={id}>
                        <span className="hand qty">{l.quantity}</span>
                        <span className="what">
                          × {v.product.name} {v.label && <span className="variant">{v.label}</span>}
                          {v.priceCents >= 1500 && (
                            <input
                              className="input input--hand"
                              style={{ fontSize: '1.05rem', minHeight: 34 }}
                              maxLength={80}
                              placeholder="Inscription (facultatif)"
                              aria-label={`Inscription sur ${v.product.name}`}
                              value={l.inscription}
                              onChange={(e) => setLines((ls) => ({ ...ls, [id]: { ...ls[id], inscription: e.target.value } }))}
                            />
                          )}
                        </span>
                        <span className="price">{eur(v.priceCents * l.quantity)}</span>
                      </li>
                    );
                  })}
                </ul>

                <div className="field">
                  <span>Retrait le</span>
                  {shop.days.length ? (
                    <div className="day-chips">
                      {shop.days.map((d) => (
                        <button type="button" key={d} className="chip" aria-pressed={d === date} onClick={() => setDate(d)}>{dayShort(d)}</button>
                      ))}
                    </div>
                  ) : (
                    <p className="muted small">Aucun créneau ouvert pour le moment.</p>
                  )}
                </div>

                {date && (
                  <div className="field">
                    <span>À</span>
                    {slots === null ? (
                      <p className="muted small">Chargement des créneaux…</p>
                    ) : slots.length ? (
                      <div className="slot-grid">
                        {slots.map((s) => (
                          <button type="button" key={s.time} className="chip" aria-pressed={s.time === time} disabled={s.remaining < 1} onClick={() => setTime(s.time)} aria-label={s.remaining < 1 ? `${s.time}, complet` : s.time}>
                            {s.time}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="muted small">Plus de créneau ce jour-là.</p>
                    )}
                    <small>Comptez {plural(shop.leadHours, 'heure', 'heures')} de préparation.</small>
                  </div>
                )}

                <label className="field">
                  <span>Votre nom</span>
                  <input className="input input--hand" required maxLength={80} autoComplete="name" value={customer.customerName} onChange={(e) => setCustomer({ ...customer, customerName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Téléphone</span>
                  <input className="input input--hand" required type="tel" autoComplete="tel" maxLength={20} value={customer.customerPhone} onChange={(e) => setCustomer({ ...customer, customerPhone: e.target.value })} />
                  <small>Pour vous prévenir en cas d'imprévu.</small>
                </label>
                <label className="field">
                  <span>E-mail (facultatif)</span>
                  <input className="input input--hand" type="email" autoComplete="email" maxLength={160} value={customer.customerEmail} onChange={(e) => setCustomer({ ...customer, customerEmail: e.target.value })} />
                </label>
                <label className="field">
                  <span>Un mot pour la boulangerie</span>
                  <input className="input input--hand" maxLength={500} value={customer.note} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} placeholder="Bougies, allergies…" />
                </label>

                {error && <p className="error" role="alert">{error}</p>}
                <div className="ticket-foot">
                  <span>
                    <span className="print">Total </span>
                    <span className="hand ticket-total">{eur(total)}</span>
                  </span>
                  <button className="btn" disabled={busy}>Envoyer la commande</button>
                </div>
                <p className="muted small">Vous réglez au retrait, en boutique.</p>
              </div>
            </article>
          </form>
        </div>
      </div>
      <footer className="wrap footer"><Brand /> <p style={{ marginTop: '0.5rem' }}>Commandes en ligne avec Levain.</p></footer>
    </>
  );
}

