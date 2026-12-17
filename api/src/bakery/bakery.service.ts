import { BadRequestException, Injectable } from '@nestjs/common';
import { Database, Sql } from '../db/database';
import { SlotRules } from '../storefront/slots';

export interface BakerySettings {
  name: string;
  city: string;
  address: string;
  phone: string;
  slotMinutes: number;
  slotCapacity: number;
  leadHours: number;
  bookingDays: number;
  hours: { weekday: number; opens: string; closes: string }[];
  closures: { day: string; reason: string }[];
}

/** Règles de créneaux de la boulangerie courante (RLS : la transaction est déjà limitée à elle). */
export async function loadRules(sql: Sql): Promise<SlotRules> {
  const b = await sql.query(`select slot_minutes, slot_capacity, lead_hours, booking_days from bakeries`);
  const h = await sql.query(`select weekday, to_char(opens, 'HH24:MI') as opens, to_char(closes, 'HH24:MI') as closes from opening_hours`);
  const c = await sql.query(`select to_char(day, 'YYYY-MM-DD') as day from closures`);
  const r = b.rows[0];
  return {
    slotMinutes: r.slot_minutes,
    slotCapacity: r.slot_capacity,
    leadHours: r.lead_hours,
    bookingDays: r.booking_days,
    hours: h.rows,
    closures: c.rows.map((x) => x.day),
  };
}

@Injectable()
export class BakeryService {
  constructor(private readonly db: Database) {}

  get(bakeryId: string): Promise<BakerySettings & { slug: string; isDemo: boolean }> {
    return this.db.tenant(bakeryId, async (sql) => {
      const b = await sql.query(
        `select slug, name, city, address, phone, is_demo as "isDemo", slot_minutes as "slotMinutes",
                slot_capacity as "slotCapacity", lead_hours as "leadHours", booking_days as "bookingDays" from bakeries`,
      );
      const hours = await sql.query(
        `select weekday, to_char(opens, 'HH24:MI') as opens, to_char(closes, 'HH24:MI') as closes
           from opening_hours order by weekday, opens`,
      );
      const closures = await sql.query(
        `select to_char(day, 'YYYY-MM-DD') as day, reason from closures where day >= current_date - 1 order by day`,
      );
      return { ...b.rows[0], hours: hours.rows, closures: closures.rows };
    });
  }

  async update(bakeryId: string, s: BakerySettings) {
    for (const d of [1, 2, 3, 4, 5, 6, 7]) {
      const ranges = s.hours.filter((h) => h.weekday === d).sort((a, b) => a.opens.localeCompare(b.opens));
      for (let i = 0; i < ranges.length; i++) {
        if (ranges[i].closes <= ranges[i].opens) throw new BadRequestException('Une plage horaire doit fermer après son ouverture.');
        if (i > 0 && ranges[i].opens < ranges[i - 1].closes) throw new BadRequestException('Deux plages horaires du même jour se chevauchent.');
      }
    }
    await this.db.tenant(bakeryId, async (sql) => {
      await sql.query(
        `update bakeries set name = $2, city = $3, address = $4, phone = $5, slot_minutes = $6,
                slot_capacity = $7, lead_hours = $8, booking_days = $9 where id = $1`,
        [bakeryId, s.name, s.city, s.address, s.phone, s.slotMinutes, s.slotCapacity, s.leadHours, s.bookingDays],
      );
      await sql.query(`delete from opening_hours`);
      for (const h of s.hours) {
        await sql.query(`insert into opening_hours (bakery_id, weekday, opens, closes) values ($1, $2, $3, $4)`, [
          bakeryId, h.weekday, h.opens, h.closes,
        ]);
      }
      await sql.query(`delete from closures where day >= current_date - 1`);
      for (const c of s.closures) {
        await sql.query(`insert into closures (bakery_id, day, reason) values ($1, $2, $3) on conflict do nothing`, [
          bakeryId, c.day, c.reason,
        ]);
      }
    });
    return this.get(bakeryId);
  }
}
