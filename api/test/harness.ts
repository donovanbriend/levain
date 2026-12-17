import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Clock } from '../src/common/clock';
import { PgliteDatabase } from '../src/db/database';
import { migrate } from '../src/db/migrate';
import { configure } from '../src/setup';

/** Horloge réglable : par défaut le mardi 15 décembre 2026, 10 h à Paris. */
export class FixedClock extends Clock {
  constructor(public current = new Date('2026-12-15T09:00:00Z')) {
    super();
  }
  now() {
    return this.current;
  }
}

export interface Harness {
  app: INestApplication;
  pg: PGlite;
  clock: FixedClock;
  http: () => ReturnType<typeof request>;
  close: () => Promise<void>;
}

export async function startApp(): Promise<Harness> {
  const pg = new PGlite();
  await migrate(pg);
  const clock = new FixedClock();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.with({ database: new PgliteDatabase(pg), clock, jwtSecret: 'test-secret' })],
  }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configure(app);
  await app.init();
  return {
    app,
    pg,
    clock,
    http: () => request(app.getHttpServer()),
    close: async () => {
      await app.close();
      await pg.close();
    },
  };
}

/** Crée une boulangerie et renvoie un agent HTTP connecté (cookie conservé). */
export async function signup(h: Harness, slug: string) {
  const agent = request.agent(h.app.getHttpServer());
  const res = await agent.post('/api/auth/signup').send({
    bakeryName: `Boulangerie ${slug}`,
    slug,
    city: 'Bordeaux',
    name: 'Test',
    email: `${slug}@example.com`,
    password: 'motdepasse-solide',
  });
  if (res.status !== 201) throw new Error(`signup ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

export async function addProduct(agent: ReturnType<typeof request.agent>, name: string, variants: [string, number][]) {
  const res = await agent
    .post('/api/products')
    .send({ name, category: 'Test', variants: variants.map(([label, priceCents]) => ({ label, priceCents })) });
  if (res.status !== 201) throw new Error(`product ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: string; variants: { id: string; label: string; priceCents: number }[] };
}
