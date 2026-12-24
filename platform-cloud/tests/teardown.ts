import { pool } from "../src/db/index.js";

export default async function teardown() {
  await pool.end();
}
