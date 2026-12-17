import { Injectable, NotFoundException } from '@nestjs/common';
import { loadRules } from '../bakery/bakery.service';
import { listProducts } from '../catalog/catalog.service';
import { Clock, parisNow } from '../common/clock';
import { Database } from '../db/database';
import { fetchOrders, OrderInput, OrdersService } from '../orders/orders.service';
import { openDays, slotsForDay } from './slots';

/**
 * Boutique publique d'une boulangerie. L'adresse (slug) est résolue par la
 * fonction public_bakery(), puis tout le reste se lit sous la RLS de cette
 * boulangerie, comme pour le boulanger connecté.
 */
@Injectable()
export class StorefrontService {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    private readonly orders: OrdersService,
  ) {}

  private async resolve(slug: string) {
    const r = await this.db.anonymous((sql) => sql.query('select * from public_bakery($1)', [slug]));
    if (!r.rows[0]) throw new NotFoundException('Cette boutique n’existe pas.');
    return r.rows[0] as { id: string; slug: string; name: string; city: string; address: string; phone: string; is_demo: boolean };
  }

  async shop(slug: string) {
    const b = await this.resolve(slug);
    return this.db.tenant(b.id, async (sql) => {
      const rules = await loadRules(sql);
      const now = parisNow(this.clock.now());
      return {
        bakery: { slug: b.slug, name: b.name, city: b.city, address: b.address, phone: b.phone, isDemo: b.is_demo },
        products: (await listProducts(sql, true)).filter((p) => p.variants.length),
        days: openDays(rules, now, 21),
        hours: rules.hours,
        leadHours: rules.leadHours,
      };
    });
  }

  async slots(slug: string, date: string) {
    const b = await this.resolve(slug);
    return this.db.tenant(b.id, async (sql) =>
      slotsForDay(date, await loadRules(sql), await this.orders.takenSlots(sql, date), parisNow(this.clock.now())),
    );
  }

  async order(slug: string, input: OrderInput) {
    const b = await this.resolve(slug);
    const o = await this.orders.create(b.id, 'en_ligne', input);
    return { id: o.id };
  }

  /** Récapitulatif pour le client : l'identifiant aléatoire de la commande fait office de lien privé. */
  async receipt(slug: string, id: string) {
    const b = await this.resolve(slug);
    const o = await this.db.tenant(b.id, (sql) => fetchOrders(sql, 'o.id = $1', [id]));
    if (!o[0]) throw new NotFoundException('Commande introuvable.');
    const { customerEmail, customerPhone, ...rest } = o[0];
    return { ...rest, bakery: { name: b.name, address: b.address, city: b.city, phone: b.phone } };
  }
}
