import 'reflect-metadata';
import { PGlite } from '@electric-sql/pglite';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { SystemClock } from './common/clock';
import { PgliteDatabase } from './db/database';
import { migrate } from './db/migrate';
import { configure } from './setup';

/**
 * Mode développement sans Docker ni Postgres : la base tourne en mémoire dans
 * PGlite (Postgres compilé en WebAssembly), RLS comprise. Données perdues à l'arrêt.
 */
async function dev() {
  const pg = new PGlite();
  await migrate(pg);
  const app = await NestFactory.create(
    AppModule.with({
      database: new PgliteDatabase(pg),
      clock: new SystemClock(),
      jwtSecret: 'dev-secret-ne-pas-utiliser-en-production',
      webDir: process.env.WEB_DIR ?? join(__dirname, '..', '..', 'web', 'dist'),
    }),
  );
  configure(app);
  const port = Number(process.env.PORT ?? 3012);
  await app.listen(port);
  new Logger('Levain').log(`Mode dev (PGlite en mémoire) : http://localhost:${port}`);
}

void dev();
