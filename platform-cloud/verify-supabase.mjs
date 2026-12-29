import 'dotenv/config';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  console.log('=== CONNECTING TO:', process.env.DATABASE_URL.replace(/:([^@]+)@/, ':***@'), '\n');

  // 1. List all schemas
  const schemas = await pool.query(
    "SELECT schema_name FROM information_schema.schemata WHERE schema_name NOT IN ('pg_catalog','information_schema','pg_toast','extensions','supabase_functions','realtime','storage','graphql','graphql_public','vault','_realtime','net','drizzle') ORDER BY 1"
  );
  console.log('SCHEMAS:', schemas.rows.map(r => r.schema_name).join(', '));

  // 2. List all tables per schema
  const tables = await pool.query(
    "SELECT table_schema, table_name FROM information_schema.tables WHERE table_schema IN ('app_auth','audit','backups','billing','discovery','jobs','kms','modules','ops','recovery','public') ORDER BY table_schema, table_name"
  );
  console.log('\nTABLES:');
  for (const row of tables.rows) {
    console.log(`  ${row.table_schema}.${row.table_name}`);
  }

  // 3. Check RLS status
  const rls = await pool.query(
    "SELECT schemaname, tablename, rowsecurity FROM pg_tables WHERE schemaname IN ('app_auth','billing','backups','modules','recovery','ops','jobs','kms','audit') ORDER BY 1,2"
  );
  console.log('\nRLS STATUS:');
  for (const row of rls.rows) {
    console.log(`  ${row.schemaname}.${row.tablename}: ${row.rowsecurity ? 'ENABLED ⚠️' : 'disabled ✓'}`);
  }

  // 4. Test insert into billing.plans
  console.log('\nINSERT TEST (billing.plans):');
  try {
    await pool.query(`
      INSERT INTO billing.plans (id, name, version, state, offered_in_milestone, limits, module_entitlements, price, licence_shape)
      VALUES ('__diag__', 'Diag', 1, 'active', '[]'::jsonb, '{}'::jsonb, '[]'::jsonb, '{}'::jsonb, 'perpetual')
    `);
    await pool.query(`DELETE FROM billing.plans WHERE id='__diag__'`);
    console.log('  ✅ INSERT succeeded');
  } catch (e) {
    console.log('  ❌ INSERT failed:', e.message);
  }

  // 5. Check plan seed state
  console.log('\nPLAN SEED STATE:');
  try {
    const plans = await pool.query('SELECT id, name FROM billing.plans ORDER BY id');
    console.log(`  ${plans.rows.length} plans exist:`);
    for (const p of plans.rows) console.log(`    - ${p.id}: ${p.name}`);
  } catch (e) {
    console.log('  ❌ Cannot read plans:', e.message);
  }

  await pool.end();
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });