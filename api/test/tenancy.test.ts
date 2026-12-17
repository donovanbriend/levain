import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addProduct, Harness, signup, startApp } from './harness';

let h: Harness;
beforeAll(async () => {
  h = await startApp();
});
afterAll(() => h.close());

describe('isolation entre boulangeries (RLS)', () => {
  it('une boulangerie ne voit jamais le catalogue ni les commandes d’une autre', async () => {
    const a = await signup(h, 'chez-anne');
    const b = await signup(h, 'chez-bruno');
    const pa = await addProduct(a, 'Bûche Anne', [['6 parts', 3600]]);
    await addProduct(b, 'Bûche Bruno', [['6 parts', 3400]]);

    const listA = await a.get('/api/products').expect(200);
    expect(listA.body.map((p: any) => p.name)).toEqual(['Bûche Anne']);

    // B ne peut ni modifier ni supprimer un produit de A, même avec son identifiant.
    await b.put(`/api/products/${pa.id}`).send({ name: 'Piraté', variants: [{ label: 'x', priceCents: 1 }] }).expect(404);
    await b.delete(`/api/products/${pa.id}`).expect(404);

    // B ne peut pas commander un produit de A au comptoir.
    const res = await b.post('/api/orders').send({
      source: 'comptoir', pickupDate: '2026-12-22', pickupTime: '08:00', customerName: 'X',
      items: [{ variantId: pa.variants[0].id, quantity: 1 }],
    });
    expect(res.status).toBe(400);
  });

  it('la base elle-même filtre : une requête sans clause where ne renvoie que la boulangerie courante', async () => {
    const ids = (await h.pg.query<{ id: string; slug: string }>('select id, slug from bakeries')).rows;
    const anne = ids.find((x) => x.slug === 'chez-anne')!;
    const seen = await h.pg.transaction(async (tx) => {
      await tx.query('set local role levain_app');
      await tx.query(`select set_config('app.bakery_id', $1, true)`, [anne.id]);
      const products = await tx.query<{ name: string }>('select name from products');
      const bakeries = await tx.query<{ slug: string }>('select slug from bakeries');
      return { products: products.rows.map((r) => r.name), bakeries: bakeries.rows.map((r) => r.slug) };
    });
    expect(seen.products).toEqual(['Bûche Anne']);
    expect(seen.bakeries).toEqual(['chez-anne']);
  });

  it('sans boulangerie posée, le rôle applicatif ne voit rien et ne peut rien écrire', async () => {
    const out = await h.pg.transaction(async (tx) => {
      await tx.query('set local role levain_app');
      const r = await tx.query('select * from orders');
      const u = await tx.query('select * from users');
      return r.rows.length + u.rows.length;
    });
    expect(out).toBe(0);
    await expect(
      h.pg.transaction(async (tx) => {
        await tx.query('set local role levain_app');
        await tx.query(`insert into products (bakery_id, name) select id, 'intrus' from (select gen_random_uuid() as id) x`);
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it('refuse une adresse de boutique ou un e-mail déjà pris', async () => {
    const res = await h.http().post('/api/auth/signup').send({
      bakeryName: 'Doublon', slug: 'chez-anne', email: 'autre@example.com', password: 'motdepasse-solide',
    });
    expect(res.status).toBe(409);
    const res2 = await h.http().post('/api/auth/signup').send({
      bakeryName: 'Doublon', slug: 'chez-anne-2', email: 'CHEZ-ANNE@example.com', password: 'motdepasse-solide',
    });
    expect(res2.status).toBe(409);
    expect(res2.body.message).toMatch(/e-mail/);
  });
});
