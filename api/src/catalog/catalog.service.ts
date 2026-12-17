import { Injectable, NotFoundException } from '@nestjs/common';
import { Database, Sql } from '../db/database';

export interface ProductInput {
  name: string;
  description: string;
  category: string;
  active: boolean;
  variants: { id?: string; label: string; priceCents: number }[];
}

/** Catalogue de la boulangerie courante, variantes incluses, dans l'ordre d'affichage. */
export async function listProducts(sql: Sql, onlyActive = false) {
  const products = await sql.query(
    `select id, name, description, category, active, position from products
      ${onlyActive ? 'where active' : ''} order by position, created_at`,
  );
  const variants = await sql.query(
    `select id, product_id, label, price_cents as "priceCents" from variants order by position`,
  );
  return products.rows.map((p) => ({
    ...p,
    variants: variants.rows.filter((v) => v.product_id === p.id).map(({ product_id, ...v }) => v),
  }));
}

@Injectable()
export class CatalogService {
  constructor(private readonly db: Database) {}

  list(bakeryId: string) {
    return this.db.tenant(bakeryId, (sql) => listProducts(sql));
  }

  create(bakeryId: string, p: ProductInput) {
    return this.db.tenant(bakeryId, async (sql) => {
      const pos = await sql.query(`select coalesce(max(position), 0) + 1 as n from products`);
      const r = await sql.query<{ id: string }>(
        `insert into products (bakery_id, name, description, category, active, position)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [bakeryId, p.name, p.description, p.category, p.active, pos.rows[0].n],
      );
      await this.writeVariants(sql, bakeryId, r.rows[0].id, p.variants);
      return (await listProducts(sql)).find((x) => x.id === r.rows[0].id);
    });
  }

  update(bakeryId: string, id: string, p: ProductInput) {
    return this.db.tenant(bakeryId, async (sql) => {
      const r = await sql.query(
        `update products set name = $2, description = $3, category = $4, active = $5 where id = $1 returning id`,
        [id, p.name, p.description, p.category, p.active],
      );
      if (!r.rows.length) throw new NotFoundException('Produit introuvable.');
      await this.writeVariants(sql, bakeryId, id, p.variants);
      return (await listProducts(sql)).find((x) => x.id === id);
    });
  }

  async remove(bakeryId: string, id: string) {
    const r = await this.db.tenant(bakeryId, (sql) => sql.query(`delete from products where id = $1 returning id`, [id]));
    if (!r.rows.length) throw new NotFoundException('Produit introuvable.');
  }

  /** Réordonne le catalogue selon la liste d'identifiants reçue. */
  reorder(bakeryId: string, ids: string[]) {
    return this.db.tenant(bakeryId, async (sql) => {
      for (const [i, id] of ids.entries()) await sql.query(`update products set position = $2 where id = $1`, [id, i + 1]);
      return listProducts(sql);
    });
  }

  /** Met à jour les variantes gardées, crée les nouvelles, supprime les autres. */
  private async writeVariants(sql: Sql, bakeryId: string, productId: string, variants: ProductInput['variants']) {
    const keep = variants.filter((v) => v.id).map((v) => v.id);
    await sql.query(`delete from variants where product_id = $1 and not (id = any($2::uuid[]))`, [productId, keep]);
    for (const [i, v] of variants.entries()) {
      if (v.id) {
        await sql.query(`update variants set label = $3, price_cents = $4, position = $5 where id = $1 and product_id = $2`, [
          v.id, productId, v.label, v.priceCents, i,
        ]);
      } else {
        await sql.query(
          `insert into variants (bakery_id, product_id, label, price_cents, position) values ($1, $2, $3, $4, $5)`,
          [bakeryId, productId, v.label, v.priceCents, i],
        );
      }
    }
  }
}
