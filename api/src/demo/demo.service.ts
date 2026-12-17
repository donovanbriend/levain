import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { hash } from '@node-rs/argon2';
import { randomBytes, randomUUID } from 'node:crypto';
import { Session } from '../auth/session';
import { addDays, Clock, fromMinutes, isoWeekday, parisNow, toMinutes } from '../common/clock';
import { Database, Sql } from '../db/database';
import {
  DEMO_BAKERY, DEMO_CUSTOMERS, DEMO_EMAIL, DEMO_HOURS, DEMO_INSCRIPTIONS, DEMO_NOTES, DEMO_PRODUCTS, DEMO_SLUG, Season,
} from './demo.data';

/** Générateur pseudo-aléatoire déterministe : la démo est la même toute la journée. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seasonOf(date: string): Season {
  const [, m, d] = date.split('-').map(Number);
  if (m === 12 && d <= 26) return 'noel';
  if ((m === 12 && d > 26) || m === 1) return 'epiphanie';
  return 'courant';
}

/**
 * Boulangerie de démonstration : créée au démarrage si besoin, puis remise à
 * zéro chaque nuit à 3 h avec un carnet de commandes crédible autour du jour
 * courant (passées, du jour, à venir), adapté à la saison.
 */
@Injectable()
export class DemoService implements OnApplicationBootstrap {
  private readonly log = new Logger('Demo');
  private bakeryId?: string;
  private userId?: string;

  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
  ) {}

  async onApplicationBootstrap() {
    if (process.env.DEMO_DISABLED === 'true') return;
    await this.reset();
  }

  @Cron('0 3 * * *', { timeZone: 'Europe/Paris' })
  async nightly() {
    await this.reset();
  }

  async session(): Promise<Session> {
    if (!this.bakeryId || !this.userId) await this.reset();
    return { userId: this.userId!, bakeryId: this.bakeryId!, demo: true };
  }

  async reset() {
    const found = await this.db.anonymous((sql) => sql.query('select id from public_bakery($1)', [DEMO_SLUG]));
    const bakeryId: string = found.rows[0]?.id ?? randomUUID();
    const exists = !!found.rows[0];
    const passwordHash = exists ? '' : await hash(randomBytes(24).toString('base64'));
    const today = parisNow(this.clock.now()).date;

    this.userId = await this.db.tenant(bakeryId, async (sql) => {
      if (!exists) {
        await sql.query(`insert into bakeries (id, slug, name, is_demo) values ($1, $2, $3, true)`, [bakeryId, DEMO_SLUG, DEMO_BAKERY.name]);
        await sql.query(`insert into users (bakery_id, email, name, password_hash) values ($1, $2, 'Augustine', $3)`, [
          bakeryId, DEMO_EMAIL, passwordHash,
        ]);
      }
      await sql.query(`delete from orders`);
      await sql.query(`delete from products`);
      await sql.query(`delete from opening_hours`);
      await sql.query(`delete from closures`);
      const b = DEMO_BAKERY;
      await sql.query(
        `update bakeries set name = $2, city = $3, address = $4, phone = $5, slot_minutes = $6, slot_capacity = $7,
                lead_hours = $8, booking_days = $9, order_seq = 0 where id = $1`,
        [bakeryId, b.name, b.city, b.address, b.phone, b.slotMinutes, b.slotCapacity, b.leadHours, b.bookingDays],
      );
      for (const [weekday, opens, closes] of DEMO_HOURS) {
        await sql.query(`insert into opening_hours (bakery_id, weekday, opens, closes) values ($1, $2, $3, $4)`, [bakeryId, weekday, opens, closes]);
      }
      await this.seed(sql, bakeryId, today);
      const u = await sql.query(`select id from users limit 1`);
      return u.rows[0].id;
    });
    this.bakeryId = bakeryId;
    this.log.log(`Démo remise à zéro (${today})`);
  }

  private async seed(sql: Sql, bakeryId: string, today: string) {
    const season = seasonOf(today);
    const variants: { id: string; name: string; label: string; price: number; inscriptions: boolean; weight: number }[] = [];
    for (const [i, p] of DEMO_PRODUCTS.entries()) {
      const r = await sql.query(
        `insert into products (bakery_id, name, description, category, active, position) values ($1, $2, $3, $4, $5, $6) returning id`,
        [bakeryId, p.name, p.description, p.category, p.season.includes(season), i + 1],
      );
      for (const [j, [label, price]] of p.variants.entries()) {
        const v = await sql.query(
          `insert into variants (bakery_id, product_id, label, price_cents, position) values ($1, $2, $3, $4, $5) returning id`,
          [bakeryId, r.rows[0].id, label, price, j],
        );
        if (p.season.includes(season)) {
          // Les produits de saison dominent le carnet ; les formats moyens se vendent le plus.
          const weight = (p.season.length === 1 ? 4 : 1) * (j === 1 ? 2 : 1);
          variants.push({ id: v.rows[0].id, name: p.name, label, price, inscriptions: !!p.inscriptions, weight });
        }
      }
    }

    const rand = rng(Number(today.replaceAll('-', '')));
    const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
    const weighted = () => {
      let r = rand() * variants.reduce((s, v) => s + v.weight, 0);
      return variants.find((v) => (r -= v.weight) < 0) ?? variants[0];
    };

    let number = 0;
    for (let offset = -3; offset <= 9; offset++) {
      const date = addDays(today, offset);
      const hours = DEMO_HOURS.filter(([d]) => d === isoWeekday(date));
      if (!hours.length) continue;
      // Le carnet se remplit en approchant des fêtes et des jours proches.
      const rush = season === 'noel' && date.slice(5) >= '12-22' && date.slice(5) <= '12-24';
      const count = Math.round((rush ? 14 : 6) * (offset > 5 ? 0.5 : 1) + rand() * 4);
      const perSlot = new Map<string, number>();
      for (let n = 0; n < count; n++) {
        const [, opens, closes] = pick(hours);
        const slots = (toMinutes(closes) - toMinutes(opens)) / DEMO_BAKERY.slotMinutes;
        let time = '';
        for (let tries = 0; tries < 20; tries++) {
          const t = fromMinutes(toMinutes(opens) + Math.floor(rand() * slots) * DEMO_BAKERY.slotMinutes);
          if ((perSlot.get(t) ?? 0) < DEMO_BAKERY.slotCapacity) {
            time = t;
            break;
          }
        }
        if (!time) continue;
        perSlot.set(time, (perSlot.get(time) ?? 0) + 1);

        const lines = Array.from({ length: rand() < 0.75 ? 1 : 2 }, () => weighted());
        const unique = [...new Map(lines.map((l) => [l.id, l])).values()];
        const items = unique.map((v) => ({
          v,
          quantity: v.price < 500 ? 10 + Math.floor(rand() * 30) : rand() < 0.85 ? 1 : 2,
          inscription: v.inscriptions && rand() < 0.6 ? pick(DEMO_INSCRIPTIONS) : '',
        }));
        const total = items.reduce((s, i) => s + i.v.price * i.quantity, 0);
        const source = rand() < 0.5 ? 'en_ligne' : rand() < 0.7 ? 'telephone' : 'comptoir';
        const status =
          offset < 0 ? (rand() < 0.93 ? 'retiree' : 'annulee')
          : offset === 0 ? (rand() < 0.35 ? 'retiree' : rand() < 0.6 ? 'prete' : 'a_preparer')
          : 'a_preparer';
        const name = pick(DEMO_CUSTOMERS);
        number++;
        const o = await sql.query(
          `insert into orders (bakery_id, number, customer_name, customer_phone, customer_email, pickup_date, pickup_time,
                               source, status, note, total_cents, created_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, now() - make_interval(days => $12))
           returning id`,
          [bakeryId, number, name, `06 39 98 ${String(10 + number).slice(-2)} ${String(20 + ((number * 7) % 80)).padStart(2, '0')}`,
            source === 'en_ligne' ? `client${number}@example.com` : '', date, time, source, status, pick(DEMO_NOTES), total,
            Math.max(1, 6 - offset)],
        );
        for (const i of items) {
          await sql.query(
            `insert into order_items (bakery_id, order_id, variant_id, product_name, variant_label, unit_price_cents, quantity, inscription)
             values ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [bakeryId, o.rows[0].id, i.v.id, i.v.name, i.v.label, i.v.price, i.quantity, i.inscription],
          );
        }
      }
    }
    await sql.query(`update bakeries set order_seq = $2 where id = $1`, [bakeryId, number]);
  }
}
