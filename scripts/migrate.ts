/**
 * Apply the SQL migrations in drizzle/ to the database in DATABASE_URL.
 *   npm run db:migrate
 * The app also does this by itself on first use unless DB_AUTO_MIGRATE=false.
 */
import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

// Read .env.local the same way `next dev` does.
loadEnvConfig(process.cwd());

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Put it in .env.local, then run: npm run db:migrate");
    process.exit(1);
  }
  const pool = new Pool({ connectionString: url, ssl: /localhost|127\.0\.0\.1|sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: true } });
  await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  await pool.end();
  console.log("Database is up to date.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
