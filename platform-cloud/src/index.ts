import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { createOpsApp } from './ops-app.js';
import { db } from './db/index.js';
import { seedStaffIfEmpty } from './packages/ops/index.js';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  console.log('🔄 Running database migrations...');
  try {
    await migrate(db, { migrationsFolder: path.join(__dirname, '..', 'drizzle') });
    console.log('✅ Migrations completed successfully.');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }

  await seedStaffIfEmpty(); // no-op if staff exists or OWNER_* env unset

  const app = await createApp();
  const port = parseInt(process.env.PORT || '8787', 10);
  serve({ fetch: app.fetch, port });
  console.log(`🚀 Public API → http://localhost:${port}`);

  const opsApp = await createOpsApp();
  const opsPort = parseInt(process.env.OPS_PORT || '8788', 10);
  serve({ fetch: opsApp.fetch, port: opsPort, hostname: '127.0.0.1' });
  console.log(`🔒 Ops API    → http://127.0.0.1:${opsPort} (loopback-only; VPN in prod)`);
}

main();