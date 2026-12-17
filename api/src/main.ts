import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { Client, Pool } from 'pg';
import { join } from 'node:path';
import { AppModule } from './app.module';
import { SystemClock } from './common/clock';
import { PgDatabase } from './db/database';
import { migrate } from './db/migrate';
import { configure } from './setup';

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variable d'environnement manquante : ${name}`);
  return v;
}

/**
 * Démarrage : migrations avec le compte propriétaire, mot de passe du rôle
 * levain_app aligné sur l'environnement, puis l'API se connecte en levain_app
 * (soumis à la RLS) pour tout le reste.
 */
async function bootstrap() {
  const log = new Logger('Levain');
  const owner = new Client({ connectionString: env('DATABASE_OWNER_URL') });
  await owner.connect();
  const exec = { query: (t: string, p?: unknown[]) => owner.query(t, p as any[]), exec: (t: string) => owner.query(t) };
  const applied = await migrate(exec);
  if (applied.length) log.log(`Migrations appliquées : ${applied.join(', ')}`);
  const appPassword = env('APP_DB_PASSWORD');
  const stmt = await owner.query(`select format('alter role levain_app login password %L', $1::text) as s`, [appPassword]);
  await owner.query(stmt.rows[0].s);
  await owner.end();

  const url = new URL(env('DATABASE_OWNER_URL'));
  url.username = 'levain_app';
  url.password = appPassword;
  const pool = new Pool({ connectionString: url.toString(), max: 10 });

  const app = await NestFactory.create(
    AppModule.with({
      database: new PgDatabase(pool),
      clock: new SystemClock(),
      jwtSecret: env('JWT_SECRET'),
      webDir: process.env.WEB_DIR ?? join(__dirname, '..', '..', 'web', 'dist'),
    }),
  );
  configure(app);
  const port = Number(process.env.PORT ?? 3012);
  await app.listen(port);
  log.log(`Levain écoute sur :${port}`);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
