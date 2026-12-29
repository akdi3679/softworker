import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { env } from "../env.js";
import * as authSchema from "../packages/auth/schema.js";
import * as projectsSchema from "../packages/projects/schema.js";

// F6: tests must never write into the dev database.
const isTest = Boolean(process.env.VITEST) || process.env.NODE_ENV === "test";
const testUrl = process.env.DATABASE_URL_TEST;

if (isTest && !testUrl) {
  console.warn(
    "⚠️  DATABASE_URL_TEST unset — tests are writing into the DEV database (F6 incomplete)."
  );
} else if (isTest) {
  console.log("[db] isolated test database in use");
}

const connectionString = isTest && testUrl ? testUrl : env.DATABASE_URL;

export const pool = new pg.Pool({ connectionString });
export const db = drizzle(pool, {
  schema: { ...authSchema, ...projectsSchema },
});