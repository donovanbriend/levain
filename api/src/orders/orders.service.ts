import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { loadRules } from '../bakery/bakery.service';
import { Clock, parisNow } from '../common/clock';
import { Database, Sql } from '../db/database';
import { slotsForDay } from '../storefront/slots';

export type Source = 'en_ligne' | 'telephone' | 'comptoir';
export type Status = 'a_preparer' | 'prete' | 'retiree' | 'annulee';

export interface OrderInput {
  pickupDate: string;
  pickupTime: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  note: string;
  items: { variantId: string; quantity: number; inscription: string }[];
}

const ORDER_COLUMNS = `o.id, o.number, o.customer_name as "customerName", o.customer_phone as "customerPhone",
  o.customer_email as "customerEmail", to_char(o.pickup_date, 'YYYY-MM-DD') as "pickupDate",
  to_char(o.pickup_time, 'HH24:MI') as "pickupTime", o.source, o.status, o.note, o.total_cents as "totalCents",
  o.created_at as "createdAt"`;

/** Commandes (avec leurs lignes) de la boulangerie courante, selon un filtre SQL. */
export async function fetchOrders(sql: Sql, where: string, params: unknown[]) {
  const orders = await sql.query(
    `select ${ORDER_COLUMNS} from orders o where ${where} order by o.pickup_date, o.pickup_time, o.number`,
    params,
  );
  if (!orders.rows.length) return [];
  const items = await sql.query(
    `select order_id, product_name as "productName", variant_label as "variantLabel",
            unit_price_cents as "unitPriceCents", quantity, inscription
       from order_items where order_id = any($1::uuid[]) order by product_name, variant_label`,
    [orders.rows.map((o) => o.id)],
  );
  return orders.rows.map((o) => ({
    ...o,
    items: items.rows.filter((i) => i.order_id === o.id).map(({ order_id, ...i }) => i),
  }));
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  /**
   * Enregistre une commande. En ligne, le créneau doit être proposé et libre ;
   * au téléphone ou au comptoir, le boulanger reste maître de son planning.
   * Le compteur de la boulangerie est incrémenté en premier : ce verrou de ligne
   * sérialise les commandes simultanées, donc la capacité ne peut pas déborder.
   */
  create(bakeryId: string, source: Source, input: OrderInput) {
    return this.db.tenant(bakeryId, async (sql) => {
      const seq = await sql.query<{ order_seq: number }>(
        `update bakeries set order_seq = order_seq + 1 where id = $1 returning order_seq`,
        [bakeryId],
      );
      if (!seq.rows.length) throw new NotFoundException('Boulangerie introuvable.');

      if (source === 'en_ligne') {
        const rules = await loadRules(sql);
        const taken = await this.takenSlots(sql, input.pickupDate);
        const slot = slotsForDay(input.pickupDate, rules, taken, parisNow(this.clock.now())).find(
          (s) => s.time === input.pickupTime,
        );
        if (!slot) throw new BadRequestException("Ce créneau n'est pas proposé : choisissez-en un autre.");
        if (slot.remaining < 1) throw new ConflictException('Ce créneau vient d’être complet : choisissez-en un autre.');
      }

      const ids = [...new Set(input.items.map((i) => i.variantId))];
      const variants = await sql.query(
        `select v.id, v.label, v.price_cents, p.name, p.active from variants v
           join products p on p.id = v.product_id where v.id = any($1::uuid[])`,
        [ids],
      );
      const byId = new Map(variants.rows.map((v) => [v.id, v]));
      for (const item of input.items) {
        const v = byId.get(item.variantId);
        if (!v || (source === 'en_ligne' && !v.active)) {
          throw new BadRequestException('Un produit de la commande n’est plus disponible.');
        }
      }
      const total = input.items.reduce((sum, i) => sum + byId.get(i.variantId).price_cents * i.quantity, 0);

      const order = await sql.query<{ id: string }>(
        `insert into orders (bakery_id, number, customer_name, customer_phone, customer_email, pickup_date,
                             pickup_time, source, note, total_cents)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
        [bakeryId, seq.rows[0].order_seq, input.customerName, input.customerPhone, input.customerEmail,
          input.pickupDate, input.pickupTime, source, input.note, total],
      );
      const orderId = order.rows[0].id;
      for (const item of input.items) {
        const v = byId.get(item.variantId);
        await sql.query(
          `insert into order_items (bakery_id, order_id, variant_id, product_name, variant_label, unit_price_cents,
                                    quantity, inscription)
           values ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [bakeryId, orderId, v.id, v.name, v.label, v.price_cents, item.quantity, item.inscription],
        );
      }
      return (await fetchOrders(sql, 'o.id = $1', [orderId]))[0];
    });
  }

  /** Nombre de commandes actives par créneau d'une journée. */
  async takenSlots(sql: Sql, date: string): Promise<Map<string, number>> {
    const r = await sql.query<{ t: string; n: number }>(
      `select to_char(pickup_time, 'HH24:MI') as t, count(*)::int as n from orders
        where pickup_date = $1 and status <> 'annulee' group by 1`,
      [date],
    );
    return new Map(r.rows.map((x) => [x.t, x.n]));
  }

  today(): string {
    return parisNow(this.clock.now()).date;
  }

  byDate(bakeryId: string, date: string) {
    return this.db.tenant(bakeryId, (sql) => fetchOrders(sql, 'o.pickup_date = $1', [date]));
  }

  search(bakeryId: string, q: string) {
    return this.db.tenant(bakeryId, (sql) =>
      fetchOrders(
        sql,
        `(o.customer_name ilike $1 or o.customer_phone ilike $1 or o.number::text = $2) and o.pickup_date >= current_date - 30`,
        [`%${q.replace(/[%_\\]/g, '\\$&')}%`, q.replace(/^#/, '')],
      ),
    );
  }

  /** Nombre de commandes actives par jour, pour le bandeau de dates. */
  calendar(bakeryId: string, from: string, days: number) {
    return this.db.tenant(bakeryId, async (sql) => {
      const r = await sql.query(
        `select to_char(pickup_date, 'YYYY-MM-DD') as date, count(*)::int as orders,
                count(*) filter (where status = 'a_preparer')::int as "toPrepare"
           from orders where pickup_date between $1::date and $1::date + $2::int and status <> 'annulee'
          group by pickup_date order by pickup_date`,
        [from, days],
      );
      return r.rows;
    });
  }

  setStatus(bakeryId: string, id: string, status: Status) {
    return this.db.tenant(bakeryId, async (sql) => {
      const r = await sql.query(`update orders set status = $2 where id = $1 returning id`, [id, status]);
      if (!r.rows.length) throw new NotFoundException('Commande introuvable.');
      return (await fetchOrders(sql, 'o.id = $1', [id]))[0];
    });
  }

  /**
   * La fournée d'un jour : quantités à produire par produit et variante, avec
   * les inscriptions à écrire (« Joyeux anniversaire Léa »). Les commandes
   * annulées ne comptent pas.
   */
  production(bakeryId: string, date: string) {
    return this.db.tenant(bakeryId, async (sql) => {
      const lines = await sql.query(
        `select i.product_name as "productName", i.variant_label as "variantLabel", sum(i.quantity)::int as quantity,
                count(distinct o.id)::int as orders,
                coalesce(array_agg(i.inscription || ' (n°' || o.number || ')') filter (where i.inscription <> ''), '{}') as inscriptions
           from order_items i join orders o on o.id = i.order_id
          where o.pickup_date = $1 and o.status <> 'annulee'
          group by 1, 2 order by 1, 2`,
        [date],
      );
      const pickups = await fetchOrders(sql, `o.pickup_date = $1 and o.status <> 'annulee'`, [date]);
      return { date, lines: lines.rows, pickups };
    });
  }
}
