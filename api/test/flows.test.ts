import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { addProduct, Harness, signup, startApp } from './harness';

let h: Harness;
let baker: ReturnType<typeof request.agent>;
let buche: Awaited<ReturnType<typeof addProduct>>;
let pain: Awaited<ReturnType<typeof addProduct>>;

beforeAll(async () => {
  h = await startApp();
  baker = await signup(h, 'fournil-test');
  buche = await addProduct(baker, 'Bûche framboise', [['6 parts', 3600], ['8 parts', 4600]]);
  pain = await addProduct(baker, 'Baguette', [['unité', 130]]);
  // Capacité réduite pour tester le complet.
  const settings = (await baker.get('/api/bakery').expect(200)).body;
  await baker.put('/api/bakery').send({ ...settings, slotCapacity: 1 }).expect(200);
});
afterAll(() => h.close());

const order = (over: Record<string, unknown> = {}) => ({
  pickupDate: '2026-12-22',
  pickupTime: '08:00',
  customerName: 'Mme Garnier',
  customerPhone: '06 39 98 12 34',
  items: [{ variantId: buche.variants[0].id, quantity: 2, inscription: 'Joyeux Noël' }],
  ...over,
});

describe('connexion', () => {
  it('connecte avec le bon mot de passe, refuse sinon, et protège le back-office', async () => {
    await h.http().get('/api/products').expect(401);
    await h.http().post('/api/auth/login').send({ email: 'fournil-test@example.com', password: 'mauvais-mdp' }).expect(401);
    await h.http().post('/api/auth/login').send({ email: 'inconnu@example.com', password: 'mauvais-mdp' }).expect(401);
    const res = await h.http().post('/api/auth/login').send({ email: 'Fournil-Test@example.com', password: 'motdepasse-solide' });
    expect(res.status).toBe(200);
    expect(res.body.bakery.slug).toBe('fournil-test');
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/);
  });
});

describe('boutique publique', () => {
  it('affiche la boutique, ses produits actifs et ses jours ouverts', async () => {
    const res = await h.http().get('/api/public/fournil-test').expect(200);
    expect(res.body.bakery.name).toBe('Boulangerie fournil-test');
    expect(res.body.products.map((p: any) => p.name)).toEqual(['Bûche framboise', 'Baguette']);
    // Mardi 10 h, 24 h de délai : mercredi après 10 h est le premier créneau.
    expect(res.body.days[0]).toBe('2026-12-16');
    await h.http().get('/api/public/nexiste-pas').expect(404);
  });

  it('enregistre une commande en ligne, calcule le total et rend le créneau complet', async () => {
    const res = await h.http().post('/api/public/fournil-test/orders').send(order()).expect(201);
    const receipt = await h.http().get(`/api/public/fournil-test/orders/${res.body.id}`).expect(200);
    expect(receipt.body).toMatchObject({ number: 1, totalCents: 7200, status: 'a_preparer', source: 'en_ligne' });
    expect(receipt.body.customerPhone).toBeUndefined();

    const slots = await h.http().get('/api/public/fournil-test/slots?date=2026-12-22').expect(200);
    expect(slots.body.find((s: any) => s.time === '08:00').remaining).toBe(0);
    const full = await h.http().post('/api/public/fournil-test/orders').send(order({ customerName: 'M. Lefèvre' }));
    expect(full.status).toBe(409);
  });

  it('refuse un créneau hors délai, un téléphone invalide ou une quantité nulle', async () => {
    await h.http().post('/api/public/fournil-test/orders').send(order({ pickupDate: '2026-12-15', pickupTime: '18:00' })).expect(400);
    await h.http().post('/api/public/fournil-test/orders').send(order({ customerPhone: 'abc' })).expect(400);
    await h.http().post('/api/public/fournil-test/orders')
      .send(order({ pickupTime: '09:00', items: [{ variantId: buche.variants[0].id, quantity: 0 }] })).expect(400);
  });

  it('ne vend pas un produit désactivé', async () => {
    await baker.put(`/api/products/${pain.id}`).send({ name: 'Baguette', active: false, variants: pain.variants }).expect(200);
    const shop = await h.http().get('/api/public/fournil-test').expect(200);
    expect(shop.body.products.map((p: any) => p.name)).toEqual(['Bûche framboise']);
    const res = await h.http().post('/api/public/fournil-test/orders')
      .send(order({ pickupTime: '10:00', items: [{ variantId: pain.variants[0].id, quantity: 20 }] }));
    expect(res.status).toBe(400);
  });
});

describe('back-office', () => {
  it('saisit une commande téléphone même sur un créneau complet et produit le récap', async () => {
    const phone = await baker.post('/api/orders').send({
      ...order({ customerName: 'Comité des fêtes', customerPhone: '' }),
      source: 'telephone',
      items: [
        { variantId: buche.variants[0].id, quantity: 1 },
        { variantId: buche.variants[1].id, quantity: 3 },
        { variantId: pain.variants[0].id, quantity: 40 },
      ],
    });
    expect(phone.status).toBe(201);
    expect(phone.body.number).toBe(2);

    const prod = await baker.get('/api/production?date=2026-12-22').expect(200);
    expect(prod.body.lines).toEqual([
      { productName: 'Baguette', variantLabel: 'unité', quantity: 40, orders: 1, inscriptions: [] },
      { productName: 'Bûche framboise', variantLabel: '6 parts', quantity: 3, orders: 2, inscriptions: ['Joyeux Noël (n°1)'] },
      { productName: 'Bûche framboise', variantLabel: '8 parts', quantity: 3, orders: 1, inscriptions: [] },
    ]);
    expect(prod.body.pickups).toHaveLength(2);
  });

  it('les commandes annulées sortent du récap et libèrent le créneau', async () => {
    const day = await baker.get('/api/orders?date=2026-12-22').expect(200);
    const online = day.body.find((o: any) => o.number === 1);
    await baker.patch(`/api/orders/${online.id}/status`).send({ status: 'annulee' }).expect(200);
    const prod = await baker.get('/api/production?date=2026-12-22').expect(200);
    expect(prod.body.lines.find((l: any) => l.variantLabel === '6 parts').quantity).toBe(1);
    const cal = await baker.get('/api/orders/calendar?from=2026-12-15&days=14').expect(200);
    expect(cal.body).toEqual([{ date: '2026-12-22', orders: 1, toPrepare: 1 }]);
  });

  it('cherche une commande par nom, téléphone ou numéro', async () => {
    const byName = await baker.get('/api/orders?q=comité').expect(200);
    expect(byName.body.map((o: any) => o.number)).toEqual([2]);
    const byNumber = await baker.get('/api/orders?q=%231').expect(200);
    expect(byNumber.body.map((o: any) => o.number)).toEqual([1]);
  });

  it('refuse des horaires qui se chevauchent', async () => {
    const s = (await baker.get('/api/bakery').expect(200)).body;
    const res = await baker.put('/api/bakery').send({
      ...s,
      hours: [{ weekday: 2, opens: '07:00', closes: '13:00' }, { weekday: 2, opens: '12:00', closes: '18:00' }],
    });
    expect(res.status).toBe(400);
  });
});

describe('démo et liste d’attente', () => {
  it('ouvre la boulangerie de démo en un clic, avec un carnet déjà rempli', async () => {
    const agent = request.agent(h.app.getHttpServer());
    const me = await agent.post('/api/auth/demo').expect(200);
    expect(me.body.bakery).toMatchObject({ slug: 'fournil-augustine', isDemo: true });
    const prod = await agent.get('/api/production?date=2026-12-16').expect(200);
    expect(prod.body.lines.length).toBeGreaterThan(0);
    const shop = await h.http().get('/api/public/fournil-augustine').expect(200);
    expect(shop.body.products.some((p: any) => p.name.startsWith('Bûche'))).toBe(true);
  });

  it('inscrit un e-mail une seule fois sur la liste d’attente', async () => {
    await h.http().post('/api/waitlist').send({ email: 'artisan@example.com', bakeryName: 'Chez Paul' }).expect(204);
    await h.http().post('/api/waitlist').send({ email: 'Artisan@example.com' }).expect(204);
    const n = await h.pg.query<{ n: number }>('select count(*)::int as n from waitlist');
    expect(n.rows[0].n).toBe(1);
  });
});
