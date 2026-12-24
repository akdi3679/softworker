import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { db } from './db/index.js';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  try {
    console.log('🔄 Running database migrations...');
    // Le dossier 'drizzle' contient les fichiers .sql générés par drizzle-kit generate
    await migrate(db, { migrationsFolder: path.join(__dirname, '..', 'drizzle') });
    console.log('✅ Migrations completed successfully.');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }

  const app = await createApp();
  const port = parseInt(process.env.PORT || '8787', 10);
  
  console.log(`🚀 platform-cloud listening on http://localhost:${port}`);
  serve({ fetch: app.fetch, port });
}

main();
