import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.error(`
╔══════════════════════════════════════════════════════════════╗
║  DATABASE_URL is missing!                                    ║
║                                                              ║
║  Create a .env file in the project root with:               ║
║                                                              ║
║    DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@127.0.0.1:5432/app_db  ║
║                                                              ║
║  Steps to set up PostgreSQL locally:                         ║
║                                                              ║
║  1. Install PostgreSQL (if not installed)                    ║
║     - Mac:  brew install postgresql && brew services start postgresql  ║
║     - Windows: Download from https://www.postgresql.org/download/  ║
║     - Linux: sudo apt install postgresql                     ║
║                                                              ║
║  2. Create the database:                                     ║
║     createdb app_db                                          ║
║     OR: psql -c "CREATE DATABASE app_db;"                    ║
║                                                              ║
║  3. Update .env with your PostgreSQL password                ║
║                                                              ║
║  4. Push the schema:                                         ║
║     npx drizzle-kit push --force                             ║
║                                                              ║
║  5. Seed the database:                                       ║
║     curl -X POST http://localhost:3000/api/seed              ║
║                                                              ║
╚══════════════════════════════════════════════════════════════╝
  `);
  throw new Error("DATABASE_URL is required — see setup instructions above");
}

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__arenaNextJsPostgresqlPool = pool;
}

export const db = drizzle(pool);
