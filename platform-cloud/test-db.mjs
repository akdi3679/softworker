import 'dotenv/config';
import pg from 'pg';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  console.log('Testing connection to:', process.env.DATABASE_URL.replace(/:([^@]+)@/, ':***@'));
  
  try {
    await pool.query('SELECT 1 as test');
    console.log('✅ 1. Basic connection successful');

    await pool.query('SELECT audit_seq FROM audit.audit_entries LIMIT 1');
    console.log('✅ 2. audit.audit_entries exists and is queryable');

    await pool.query('SELECT account_id FROM app_auth.totp_secrets LIMIT 1');
    console.log('✅ 3. app_auth.totp_secrets exists and is queryable');

    await pool.query('SELECT project_id FROM projects LIMIT 1');
    console.log('✅ 4. projects table exists and is queryable');

    console.log('\n🎉 ALL DATABASE CHECKS PASSED! Your schema is perfect.');
  } catch (e) {
    console.error('\n❌ DATABASE ERROR CAUGHT:');
    console.error('Message:', e.message);
    if (e.code) console.error('Code:', e.code);
    if (e.detail) console.error('Detail:', e.detail);
  } finally {
    await pool.end();
  }
}

main();