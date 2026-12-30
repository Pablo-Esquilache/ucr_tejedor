import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { Client } from 'pg';

dotenv.config();

async function main() {
  const url = process.env.VITE_SUPABASE_URL!;
  const key = process.env.VITE_SUPABASE_ANON_KEY!;
  const dbUrl = process.env.DATABASE_URL!;
  const emailArg = process.argv.find((a) => a.startsWith('--email='))?.split('=')[1]?.trim();

  const sb = createClient(url, key);
  const { data, error } = await sb
    .from('fiscal_years')
    .select('year, status, total_approved, published');

  if (error) {
    console.error('SUPABASE REST API ERROR:', error.message);
    process.exitCode = 1;
  } else {
    console.log('SUPABASE REST API OK ✔ ->', JSON.stringify(data));
  }

  const pg = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await pg.connect();

  if (emailArg) {
    const users = await pg.query('select id, email from auth.users where lower(email) = lower($1)', [
      emailArg,
    ]);
    if (users.rows.length === 0) {
      console.error(`No se encontró ningún usuario en auth.users con email "${emailArg}".`);
      process.exitCode = 1;
    } else {
      const u = users.rows[0];
      await pg.query(
        'insert into public.admin_users (user_id, email, role) values ($1, $2, $3) on conflict (user_id) do nothing',
        [u.id, u.email, 'admin'],
      );
      console.log(`Usuario promovido a admin ✔: ${u.email} (${u.id})`);
    }
  } else {
    console.log('Uso para habilitar un admin específico: npx tsx scripts/sync-admins.ts --email=tu@email.com');
  }

  const admins = await pg.query('select email, role from public.admin_users order by created_at asc');
  console.log('ADMIN USERS ACTUALES:', JSON.stringify(admins.rows));
  await pg.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
