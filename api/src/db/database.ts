/**
 * Accès base de données. Toute requête métier passe par `tenant()`, qui ouvre
 * une transaction sous le rôle levain_app et y pose app.bakery_id : la RLS
 * Postgres filtre ensuite chaque table sur cette boulangerie.
 */
export interface Sql {
  query<T = any>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export abstract class Database {
  /** Transaction limitée aux lignes d'une boulangerie. */
  abstract tenant<T>(bakeryId: string, fn: (sql: Sql) => Promise<T>): Promise<T>;
  /** Transaction sans boulangerie : seules les fonctions transverses et la liste d'attente répondent. */
  abstract anonymous<T>(fn: (sql: Sql) => Promise<T>): Promise<T>;
  abstract close(): Promise<void>;
}

const SET_TENANT = `select set_config('app.bakery_id', $1, true)`;

/** Production : pool `pg` connecté directement avec le rôle levain_app. */
export class PgDatabase extends Database {
  constructor(private readonly pool: import('pg').Pool) {
    super();
  }

  private async run<T>(bakeryId: string, fn: (sql: Sql) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      await client.query(SET_TENANT, [bakeryId]);
      const result = await fn(client);
      await client.query('commit');
      return result;
    } catch (err) {
      await client.query('rollback').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  tenant<T>(bakeryId: string, fn: (sql: Sql) => Promise<T>) {
    return this.run(bakeryId, fn);
  }

  anonymous<T>(fn: (sql: Sql) => Promise<T>) {
    return this.run('', fn);
  }

  close() {
    return this.pool.end();
  }
}

/** Tests : PGlite (vrai Postgres en WebAssembly), connecté en super-utilisateur, d'où le `set local role`. */
export class PgliteDatabase extends Database {
  constructor(private readonly db: import('@electric-sql/pglite').PGlite) {
    super();
  }

  private run<T>(bakeryId: string, fn: (sql: Sql) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.query('set local role levain_app');
      await tx.query(SET_TENANT, [bakeryId]);
      return fn(tx as unknown as Sql);
    });
  }

  tenant<T>(bakeryId: string, fn: (sql: Sql) => Promise<T>) {
    return this.run(bakeryId, fn);
  }

  anonymous<T>(fn: (sql: Sql) => Promise<T>) {
    return this.run('', fn);
  }

  close() {
    return this.db.close();
  }
}
