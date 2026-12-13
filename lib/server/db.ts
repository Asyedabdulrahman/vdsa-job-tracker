import "server-only";
/**
 * The database connection.
 *  - DATABASE_URL set (Neon or any Postgres): node-postgres pool.
 *  - Not set: PGlite, a real Postgres running inside Node, stored in `.data/pglite`.
 * Migrations in `drizzle/` are applied automatically on first use (turn off with DB_AUTO_MIGRATE=false
 * and run `npm run db:migrate` instead).
 */
import path from "node:path";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

export type DB = NodePgDatabase<typeof schema>;

const MIGRATIONS = path.join(process.cwd(), "drizzle");

interface Holder {
  ready?: Promise<DB>;
}
const g = globalThis as unknown as { __vdsaDb?: Holder };
const holder: Holder = (g.__vdsaDb ??= {});

async function connectPostgres(url: string): Promise<DB> {
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString: url,
    max: Number(process.env.DB_POOL_MAX ?? 5),
    ssl: /sslmode=disable|localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  const db = drizzlePg(pool, { schema });
  if (process.env.DB_AUTO_MIGRATE !== "false") {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const client = await pool.connect();
    try {
      // One server at a time: others wait here, then find nothing left to apply.
      await client.query("select pg_advisory_lock(727274)");
      await migrate(drizzlePg(client, { schema }), { migrationsFolder: MIGRATIONS });
    } finally {
      await client.query("select pg_advisory_unlock(727274)").catch(() => {});
      client.release();
    }
  }
  return db;
}

async function connectPglite(): Promise<DB> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pglite");
  const { mkdir } = await import("node:fs/promises");
  await mkdir(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS });
  return db as unknown as DB;
}

/** The shared database handle (connects and migrates once per server process). */
export function getDb(): Promise<DB> {
  if (!holder.ready) {
    const url = process.env.DATABASE_URL;
    holder.ready = (url ? connectPostgres(url) : connectPglite()).then(async (db) => {
      const { seedIfEmpty } = await import("./seed");
      await seedIfEmpty(db);
      return db;
    });
    holder.ready.catch(() => {
      holder.ready = undefined; // try again on the next request
    });
  }
  return holder.ready;
}

export const usingLocalDatabase = () => !process.env.DATABASE_URL;
