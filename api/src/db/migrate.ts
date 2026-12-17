import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Exécutant minimal : `exec` accepte plusieurs instructions SQL à la suite. */
export interface Executor {
  query<T = any>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
  exec(text: string): Promise<unknown>;
}

export const SQL_DIR = join(__dirname, '..', '..', 'sql');

/** Applique, dans l'ordre, les fichiers sql/NNN_*.sql pas encore passés. */
export async function migrate(db: Executor, dir = SQL_DIR): Promise<string[]> {
  await db.exec(`create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())`);
  const done = new Set((await db.query<{ name: string }>('select name from schema_migrations')).rows.map((r) => r.name));
  const applied: string[] = [];
  for (const file of readdirSync(dir).filter((f) => /^\d+_.+\.sql$/.test(f)).sort()) {
    if (done.has(file)) continue;
    await db.exec(`begin;\n${readFileSync(join(dir, file), 'utf8')}\n;insert into schema_migrations (name) values ('${file}');\ncommit;`);
    applied.push(file);
  }
  return applied;
}
