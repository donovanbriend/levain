import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, type Order, type Status } from '../../api';
import { Ticket } from '../../components/Ticket';
import { addDays, capitalize, dayLong, dayNum, plural, todayParis, weekdayShort } from '../../format';
import { NewOrder } from './NewOrder';

const NEXT: Partial<Record<Status, { to: Status; label: string }>> = {
  a_preparer: { to: 'prete', label: 'Marquer prête' },
  prete: { to: 'retiree', label: 'Remise au client' },
};

/** Le carnet : bandeau des jours, puis les bons du jour rangés par heure de retrait. */
export function Carnet() {
  const today = todayParis();
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? today;
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [calendar, setCalendar] = useState<Record<string, number>>({});
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Order[] | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [showDone, setShowDone] = useState(true);

  const strip = useRef<HTMLDivElement>(null);
  const from = addDays(today, -2);
  const days = useMemo(() => Array.from({ length: 16 }, (_, i) => addDays(from, i)), [from]);

  const load = useCallback(async () => {
    try {
      const [o, cal] = await Promise.all([
        api<Order[]>(`/orders?date=${date}`),
        api<{ date: string; orders: number }[]>(`/orders/calendar?from=${from}&days=15`),
      ]);
      setOrders(o);
      setCalendar(Object.fromEntries(cal.map((c) => [c.date, c.orders])));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [date, from]);

  useEffect(() => {
    setOrders(null);
    void load();
  }, [load]);

  // Sur petit écran, garder le jour choisi visible dans le bandeau.
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>('[aria-current="date"]');
    const box = strip.current;
    if (el && box) box.scrollLeft = el.offsetLeft - box.offsetLeft - (box.clientWidth - el.clientWidth) / 2;
  }, [date]);

  useEffect(() => {
    const q = query.trim();
    if (!q) return setResults(null);
    const t = setTimeout(() => {
      api<Order[]>(`/orders?q=${encodeURIComponent(q)}`).then(setResults, (e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  async function setStatus(order: Order, status: Status) {
    setError('');
    try {
      const updated = await api<Order>(`/orders/${order.id}/status`, { method: 'PATCH', body: { status } });
      const swap = (list: Order[] | null) => list?.map((o) => (o.id === updated.id ? updated : o)) ?? null;
      setOrders(swap);
      setResults(swap);
      setFresh(status === 'retiree' || status === 'annulee' ? updated.id : null);
      if (status === 'annulee' || order.status === 'annulee') void load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const shown = (results ?? orders ?? []).filter((o) => showDone || results || (o.status !== 'retiree' && o.status !== 'annulee'));
  const groups = useMemo(() => {
    const m = new Map<string, Order[]>();
    for (const o of shown) {
      const key = results ? `${o.pickupDate}` : o.pickupTime;
      m.set(key, [...(m.get(key) ?? []), o]);
    }
    return [...m.entries()];
  }, [shown, results]);

  const remaining = (orders ?? []).filter((o) => o.status === 'a_preparer' || o.status === 'prete').length;

  return (
    <>
      <div className="page-head">
        <div>
          <span className="print">Carnet de commandes</span>
          <h1 className="title">{date === today ? `Aujourd'hui, ${dayLong(date)}` : capitalize(dayLong(date))}</h1>
          {orders && (
            <p className="muted" style={{ marginTop: '0.4rem' }}>
              {plural(orders.filter((o) => o.status !== 'annulee').length, 'commande', 'commandes')} · {remaining} à remettre
            </p>
          )}
        </div>
        <button className="btn" onClick={() => setDrawer(true)}>+ Noter une commande</button>
      </div>

      <div className="days" role="list" aria-label="Choisir un jour" ref={strip}>
        {days.map((d) => (
          <button
            key={d}
            role="listitem"
            className="day"
            aria-current={d === date ? 'date' : undefined}
            onClick={() => {
              setQuery('');
              setParams(d === today ? {} : { date: d });
            }}
          >
            <span className="print">{d === today ? 'auj.' : weekdayShort(d)}</span>
            <span className="day-num">{dayNum(d)}</span>
            {calendar[d] ? (
              <span className="hand day-count">{calendar[d]}</span>
            ) : (
              <span className="day-count day-count--none">—</span>
            )}
          </button>
        ))}
      </div>

      <div className="toolbar">
        <label className="sr-only" htmlFor="search">Chercher une commande</label>
        <input
          id="search"
          className="input"
          type="search"
          placeholder="Chercher : nom, téléphone ou n°"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        {!results && (
          <label className="check small">
            <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
            Afficher les commandes retirées et annulées
          </label>
        )}
      </div>

      {error && <p className="error" role="alert" style={{ marginBottom: '1rem' }}>{error}</p>}

      {orders && !shown.length && !results && (
        <div className="empty">
          <p className="title" style={{ fontSize: '1.6rem' }}>Rien de prévu ce jour-là</p>
          <p className="muted">Les commandes passées en ligne arrivent ici d'elles-mêmes. Pour une commande prise au téléphone ou au comptoir, notez-la.</p>
          <button className="btn btn--ghost" onClick={() => setDrawer(true)}>+ Noter une commande</button>
        </div>
      )}
      {results && !results.length && <p className="muted">Aucune commande ne correspond à « {query} » sur les 30 derniers jours.</p>}

      {groups.map(([key, list]) => (
        <section className="slot-group" key={key} aria-label={results ? dayLong(key) : `Retrait à ${key}`}>
          <h2 className="slot-time">{results ? <span style={{ fontSize: '1rem' }}>{dayLong(key)}</span> : key}</h2>
          <div className="tickets">
            {list.map((o) => (
              <Ticket key={o.id} order={o} freshStamp={fresh === o.id}>
                <span className="row" style={{ gap: '0.3rem' }}>
                  {NEXT[o.status] && (
                    <button className="btn btn--small" onClick={() => setStatus(o, NEXT[o.status]!.to)}>
                      {NEXT[o.status]!.label}
                    </button>
                  )}
                  {(o.status === 'a_preparer' || o.status === 'prete') && (
                    <button className="btn btn--quiet btn--small" onClick={() => setStatus(o, 'annulee')}>Annuler</button>
                  )}
                  {(o.status === 'retiree' || o.status === 'annulee') && (
                    <button className="btn btn--quiet btn--small" onClick={() => setStatus(o, 'a_preparer')}>Rouvrir</button>
                  )}
                </span>
              </Ticket>
            ))}
          </div>
        </section>
      ))}

      {drawer && (
        <NewOrder
          date={date < today ? today : date}
          onClose={() => setDrawer(false)}
          onCreated={(o) => {
            setDrawer(false);
            setParams(o.pickupDate === today ? {} : { date: o.pickupDate });
            void load();
          }}
        />
      )}
    </>
  );
}
