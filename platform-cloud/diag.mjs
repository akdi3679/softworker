import 'dotenv/config';
import pg from 'pg';

const p = new pg.Pool({ connectionString: process.env.DATABASE_URL });

(async () => {
  try {
    const t = await p.query(
      "select table_schema||'.'||table_name as tbl from information_schema.tables where table_schema not in ('pg_catalog','information_schema','extensions','supabase_functions','realtime','storage','graphql','graphql_public','vault','net') order by 1"
    );
    console.log('EXISTING TABLES:');
    console.log(t.rows.map(r => r.tbl).join('\n'));
  } catch (e) {
    console.error('LIST ERR:', e.message);
  }

  try {
    await p.query(
      "insert into \"billing\".\"plans\" (id,name,version,state,offered_in_milestone,limits,module_entitlements,price,licence_shape) values ('__diag__','Diag',1,'active','[]','{}','[]','{}','perpetual')"
    );
    console.log('INSERT: OK');
    await p.query("delete from \"billing\".\"plans\" where id='__diag__'");
  } catch (e) {
    console.error('INSERT ERR:', e.message);
  }

  process.exit(0);
})();
