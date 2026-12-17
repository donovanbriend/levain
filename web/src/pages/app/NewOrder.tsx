import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api, type Order, type Product } from '../../api';
import { Stepper } from '../../components/Stepper';
import { eur } from '../../format';

type Line = { quantity: number; inscription: string };

/** Saisie d'une commande prise au téléphone ou au comptoir. Le boulanger choisit librement l'heure. */
export function NewOrder({ date, onClose, onCreated }: { date: string; onClose: () => void; onCreated: (o: Order) => void }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [lines, setLines] = useState<Record<string, Line>>({});
  const [form, setForm] = useState({ source: 'telephone', customerName: '', customerPhone: '', pickupDate: date, pickupTime: '10:00', note: '' });
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<Product[]>('/products').then(setProducts, (e) => setError(e.message));
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const variants = useMemo(
    () =>
      products.flatMap((p) => p.variants.map((v) => ({ ...v, id: v.id!, product: p }))).filter(
        (v) => !filter || `${v.product.name} ${v.label}`.toLowerCase().includes(filter.toLowerCase()),
      ),
    [products, filter],
  );
  const all = useMemo(() => new Map(products.flatMap((p) => p.variants.map((v) => [v.id!, { ...v, product: p }]))), [products]);
  const picked = Object.entries(lines).filter(([, l]) => l.quantity > 0);
  const total = picked.reduce((s, [id, l]) => s + (all.get(id)?.priceCents ?? 0) * l.quantity, 0);

  const setQty = (id: string, quantity: number) => setLines((ls) => ({ ...ls, [id]: { inscription: ls[id]?.inscription ?? '', quantity } }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!picked.length) return setError('Ajoutez au moins un produit.');
    setBusy(true);
    setError('');
    try {
      const order = await api<Order>('/orders', {
        method: 'POST',
        body: { ...form, items: picked.map(([variantId, l]) => ({ variantId, quantity: l.quantity, inscription: l.inscription })) },
      });
      onCreated(order);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <form className="drawer" role="dialog" aria-modal="true" aria-labelledby="new-order-title" onSubmit={submit}>
        <div className="drawer-head">
          <h2 id="new-order-title" className="title" style={{ fontSize: '1.7rem' }}>Noter une commande</h2>
          <button type="button" className="btn btn--quiet btn--small" onClick={onClose}>Fermer</button>
        </div>
        <div className="drawer-body">
          <div className="row" role="radiogroup" aria-label="Prise">
            {(['telephone', 'comptoir'] as const).map((s) => (
              <button type="button" key={s} className="chip" aria-pressed={form.source === s} onClick={() => setForm({ ...form, source: s })}>
                {s === 'telephone' ? 'Au téléphone' : 'Au comptoir'}
              </button>
            ))}
          </div>
          <div className="grid-2">
            <label className="field">
              <span>Nom du client</span>
              <input ref={first} className="input input--hand" required maxLength={80} value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} placeholder="Mme Garnier" />
            </label>
            <label className="field">
              <span>Téléphone</span>
              <input className="input input--hand" type="tel" maxLength={30} value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} placeholder="06 …" />
            </label>
            <label className="field">
              <span>Retrait le</span>
              <input className="input" type="date" required value={form.pickupDate} onChange={(e) => setForm({ ...form, pickupDate: e.target.value })} />
            </label>
            <label className="field">
              <span>À</span>
              <input className="input" type="time" required step={300} value={form.pickupTime} onChange={(e) => setForm({ ...form, pickupTime: e.target.value })} />
            </label>
          </div>

          <div className="field">
            <span>Produits</span>
            <input className="input" type="search" placeholder="Filtrer : bûche, galette…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtrer les produits" />
            <div className="pick-list">
              {variants.map((v) => (
                <div className="pick" key={v.id}>
                  <span>
                    {v.product.name} <span className="muted small">{v.label} · {eur(v.priceCents)}</span>
                    {!v.product.active && <span className="muted small"> · hors vente en ligne</span>}
                  </span>
                  <Stepper value={lines[v.id]?.quantity ?? 0} onChange={(n) => setQty(v.id, n)} label={`${v.product.name} ${v.label}`} />
                </div>
              ))}
              {!variants.length && <p className="muted small" style={{ padding: '0.5rem' }}>Aucun produit. Ajoutez-en dans le catalogue.</p>}
            </div>
          </div>

          {picked.length > 0 && (
            <div className="field">
              <span>Inscriptions sur les gâteaux (facultatif)</span>
              {picked.map(([id, l]) => (
                <input
                  key={id}
                  className="input input--hand"
                  maxLength={80}
                  placeholder={`${all.get(id)?.product.name} : « Joyeux anniversaire … »`}
                  value={l.inscription}
                  onChange={(e) => setLines((ls) => ({ ...ls, [id]: { ...ls[id], inscription: e.target.value } }))}
                />
              ))}
            </div>
          )}

          <label className="field">
            <span>Note</span>
            <input className="input input--hand" maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Bougies, allergies, facture…" />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <div className="drawer-foot">
          <span>
            <span className="print">Total </span>
            <span className="hand" style={{ fontSize: '1.5rem' }}>{eur(total)}</span>
          </span>
          <button className="btn" disabled={busy}>Enregistrer la commande</button>
        </div>
      </form>
    </>
  );
}
