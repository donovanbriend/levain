import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, type Production } from '../../api';
import { addDays, capitalize, dayLong, plural, SOURCE_LABEL, todayParis } from '../../format';

/** La fournée : ce qu'il faut produire pour un jour, prêt à imprimer pour le labo. */
export function Fournee() {
  const today = todayParis();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? addDays(today, 1);
  const [data, setData] = useState<Production | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    setData(null);
    api<Production>(`/production?date=${date}`).then(setData, (e) => setError(e.message));
  }, [date]);

  const products = useMemo(() => {
    const m = new Map<string, Production['lines']>();
    for (const l of data?.lines ?? []) m.set(l.productName, [...(m.get(l.productName) ?? []), l]);
    return [...m.entries()];
  }, [data]);

  const pieces = (data?.lines ?? []).reduce((s, l) => s + l.quantity, 0);
  const label = date === today ? "aujourd'hui" : date === addDays(today, 1) ? 'demain' : null;

  return (
    <>
      <div className="page-head no-print">
        <div>
          <span className="print">Récap de production</span>
          <h1 className="title">La fournée</h1>
        </div>
        <div className="row">
          <button className="btn btn--quiet" onClick={() => setParams({ date: addDays(date, -1) })} aria-label="Jour précédent">←</button>
          <input className="input" type="date" value={date} onChange={(e) => e.target.value && setParams({ date: e.target.value })} aria-label="Jour de retrait" style={{ width: 'auto' }} />
          <button className="btn btn--quiet" onClick={() => setParams({ date: addDays(date, 1) })} aria-label="Jour suivant">→</button>
          <button className="btn" onClick={() => window.print()} disabled={!data?.lines.length}>Imprimer</button>
        </div>
      </div>

      {error && <p className="error" role="alert">{error}</p>}

      <article className="sheet">
        <header className="sheet-head">
          <div>
            <span className="print">Fournée {label ? `de ${label}` : 'du'}</span>
            <h2 className="title">{capitalize(dayLong(date))}</h2>
          </div>
          {data && (
            <p className="muted">
              {plural(pieces, 'pièce', 'pièces')} · {plural(data.pickups.length, 'commande', 'commandes')}
            </p>
          )}
        </header>

        {data && !data.lines.length && (
          <p className="muted" style={{ padding: '2rem 0' }}>Aucune commande à retirer ce jour-là : rien à produire.</p>
        )}

        {products.length > 0 && (
          <table className="bake">
            <thead className="sr-only">
              <tr><th>Quantité</th><th>Produit</th><th>Inscriptions</th><th>Fait</th></tr>
            </thead>
            <tbody>
              {products.map(([name, lines]) => (
                lines.map((l, i) => (
                  <tr key={`${name}-${l.variantLabel}`} className={i === 0 ? 'bake-cat' : undefined}>
                    <td className="hand bake-qty">{l.quantity}</td>
                    <td className="bake-product">
                      {i === 0 && <strong>{name}</strong>}
                      <span className="muted">{l.variantLabel || 'format unique'} · {plural(l.orders, 'commande', 'commandes')}</span>
                    </td>
                    <td>
                      {l.inscriptions.length > 0 && (
                        <ul className="bake-ins">
                          {l.inscriptions.map((t, j) => {
                            const m = /^(.*) \(n°(\d+)\)$/.exec(t);
                            return (
                              <li key={j}>
                                <span className="hand">« {m ? m[1] : t} »</span>
                                {m && <span className="muted small"> · n°{m[2]}</span>}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </td>
                    <td className="bake-check" aria-hidden="true"><span /></td>
                  </tr>
                ))
              ))}
            </tbody>
          </table>
        )}

        {data && data.pickups.length > 0 && (
          <section className="print-break" style={{ marginTop: '2.4rem' }}>
            <h3 className="print" style={{ marginBottom: '0.5rem', color: 'var(--croute)', fontSize: '0.95rem' }}>Retraits du jour</h3>
            <table className="pickups">
              <thead>
                <tr><th className="print">Heure</th><th className="print">N°</th><th className="print">Client</th><th className="print">Commande</th><th className="print">Prise</th></tr>
              </thead>
              <tbody>
                {data.pickups.map((o) => (
                  <tr key={o.id}>
                    <td className="hand">{o.pickupTime}</td>
                    <td className="hand">{o.number}</td>
                    <td>{o.customerName}<br /><span className="muted small">{o.customerPhone}</span></td>
                    <td>{o.items.map((i) => `${i.quantity} × ${i.productName}${i.variantLabel ? ` (${i.variantLabel})` : ''}`).join(', ')}{o.note && <><br /><span className="hand">{o.note}</span></>}</td>
                    <td className="small">{SOURCE_LABEL[o.source]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </article>
    </>
  );
}
