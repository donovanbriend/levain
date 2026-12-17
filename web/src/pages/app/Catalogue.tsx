import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, type Product, type Variant } from '../../api';
import { eur, parseEuros } from '../../format';

type Draft = { id?: string; name: string; description: string; category: string; active: boolean; variants: { id?: string; label: string; price: string }[] };

const toDraft = (p?: Product): Draft =>
  p
    ? { id: p.id, name: p.name, description: p.description, category: p.category, active: p.active, variants: p.variants.map((v) => ({ id: v.id, label: v.label, price: (v.priceCents / 100).toFixed(2).replace('.', ',') })) }
    : { name: '', description: '', category: '', active: true, variants: [{ label: '6 parts', price: '' }] };

function Editor({ draft, categories, onCancel, onSaved }: { draft: Draft; categories: string[]; onCancel: () => void; onSaved: (p: Product) => void }) {
  const [d, setD] = useState(draft);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const variants: Variant[] = [];
    for (const v of d.variants) {
      const cents = parseEuros(v.price);
      if (cents === null || v.price.trim() === '') return setError(`Prix invalide pour « ${v.label || 'format unique'} ».`);
      variants.push({ ...(v.id ? { id: v.id } : {}), label: v.label, priceCents: cents });
    }
    setBusy(true);
    setError('');
    try {
      const body = { name: d.name, description: d.description, category: d.category, active: d.active, variants };
      onSaved(await api<Product>(d.id ? `/products/${d.id}` : '/products', { method: d.id ? 'PUT' : 'POST', body }));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const setV = (i: number, patch: Partial<Draft['variants'][number]>) =>
    setD({ ...d, variants: d.variants.map((v, j) => (j === i ? { ...v, ...patch } : v)) });

  return (
    <form className="editor" onSubmit={submit}>
      <div className="grid-2">
        <label className="field">
          <span>Nom</span>
          <input className="input" required maxLength={80} autoFocus value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Bûche framboise-pistache" />
        </label>
        <label className="field">
          <span>Rubrique</span>
          <input className="input" list="categories" maxLength={40} value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })} placeholder="Bûches de Noël" />
          <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
      </div>
      <label className="field">
        <span>Description</span>
        <input className="input" maxLength={400} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} placeholder="Mousse pistache, insert framboise…" />
      </label>
      <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
        <span>Formats et prix</span>
        {d.variants.map((v, i) => (
          <div className="variant-row" key={i}>
            <input className="input" aria-label="Format" maxLength={40} value={v.label} onChange={(e) => setV(i, { label: e.target.value })} placeholder="6 parts" />
            <input className="input" aria-label="Prix en euros" inputMode="decimal" value={v.price} onChange={(e) => setV(i, { price: e.target.value })} placeholder="36,00 €" />
            <button type="button" className="btn btn--quiet btn--small" disabled={d.variants.length === 1} onClick={() => setD({ ...d, variants: d.variants.filter((_, j) => j !== i) })}>
              Retirer
            </button>
          </div>
        ))}
        <button type="button" className="btn btn--ghost btn--small" style={{ justifySelf: 'start' }} onClick={() => setD({ ...d, variants: [...d.variants, { label: '', price: '' }] })}>
          + Ajouter un format
        </button>
      </fieldset>
      <label className="check">
        <input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} />
        En vente sur la boutique en ligne
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button className="btn" disabled={busy}>{d.id ? 'Enregistrer' : 'Ajouter au catalogue'}</button>
        <button type="button" className="btn btn--quiet" onClick={onCancel}>Annuler</button>
      </div>
    </form>
  );
}

export function Catalogue() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Product[]>('/products').then(setProducts, (e) => setError(e.message));
  }, []);

  const categories = useMemo(() => [...new Set((products ?? []).map((p) => p.category).filter(Boolean))], [products]);
  const groups = useMemo(() => {
    const m = new Map<string, Product[]>();
    for (const p of products ?? []) m.set(p.category || 'Sans rubrique', [...(m.get(p.category || 'Sans rubrique') ?? []), p]);
    return [...m.entries()];
  }, [products]);

  function saved(p: Product) {
    setProducts((ps) => (ps?.some((x) => x.id === p.id) ? ps.map((x) => (x.id === p.id ? p : x)) : [...(ps ?? []), p]));
    setEditing(null);
  }

  async function toggle(p: Product) {
    try {
      saved(await api<Product>(`/products/${p.id}`, { method: 'PUT', body: { ...p, active: !p.active } }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(p: Product) {
    if (!confirm(`Supprimer « ${p.name} » du catalogue ? Les commandes déjà passées le gardent.`)) return;
    try {
      await api(`/products/${p.id}`, { method: 'DELETE' });
      setProducts((ps) => ps?.filter((x) => x.id !== p.id) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <span className="print">Ce que vous prenez en commande</span>
          <h1 className="title">Catalogue</h1>
        </div>
        <button className="btn" onClick={() => setEditing('new')} disabled={editing === 'new'}>+ Ajouter un produit</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="catalog">
        {editing === 'new' && <Editor draft={toDraft()} categories={categories} onCancel={() => setEditing(null)} onSaved={saved} />}
        {products && !products.length && editing !== 'new' && (
          <div className="empty">
            <p className="title" style={{ fontSize: '1.6rem' }}>Votre catalogue est vide</p>
            <p className="muted">Ajoutez les produits que vous prenez en commande : bûches, galettes, entremets, pains en nombre. Un produit peut avoir plusieurs formats (4, 6, 8 parts).</p>
            <button className="btn" onClick={() => setEditing('new')}>+ Ajouter un produit</button>
          </div>
        )}
        {groups.map(([cat, list]) => (
          <section key={cat} style={{ display: 'grid', gap: '0.7rem' }}>
            <h2 className="print cat-title">{cat}</h2>
            {list.map((p) =>
              editing === p.id ? (
                <Editor key={p.id} draft={toDraft(p)} categories={categories} onCancel={() => setEditing(null)} onSaved={saved} />
              ) : (
                <div className="product-row" key={p.id} data-active={p.active}>
                  <div style={{ display: 'grid', gap: '0.25rem', minWidth: 0 }}>
                    <h3>{p.name} {!p.active && <span className="print" style={{ fontSize: '0.7rem' }}>· hors vente en ligne</span>}</h3>
                    {p.description && <p className="muted small">{p.description}</p>}
                    <p className="prices">
                      {p.variants.map((v) => (
                        <span key={v.id}>{v.label || 'unique'} <span className="hand">{eur(v.priceCents)}</span></span>
                      ))}
                    </p>
                  </div>
                  <div className="row" style={{ gap: '0.2rem', justifyContent: 'flex-end' }}>
                    <button className="btn btn--quiet btn--small" onClick={() => toggle(p)}>{p.active ? 'Retirer de la vente' : 'Remettre en vente'}</button>
                    <button className="btn btn--ghost btn--small" onClick={() => setEditing(p.id)}>Modifier</button>
                    <button className="btn btn--quiet btn--small" onClick={() => remove(p)} aria-label={`Supprimer ${p.name}`}>Supprimer</button>
                  </div>
                </div>
              ),
            )}
          </section>
        ))}
      </div>
    </>
  );
}
