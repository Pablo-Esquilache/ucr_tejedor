import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { Client } from 'pg';
import { DEFAULT_SITE_CONTENT } from '../src/data/defaultSiteContent';

dotenv.config();

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('Falta DATABASE_URL en .env');
  }

  const client = new Client({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  console.log('Conectado a Supabase Postgres ✔');

  const hasBase = await client.query(
    `select exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'fiscal_years') as ok`,
  );
  if (!hasBase.rows[0]?.ok) {
    const sqlPath = path.resolve('supabase/migrations/001_initial_schema.sql');
    await client.query(fs.readFileSync(sqlPath, 'utf8'));
    console.log('Migración 001_initial_schema.sql aplicada ✔');
  } else {
    console.log('Base 001_initial_schema.sql ya aplicada (omitida) ✔');
  }

  const hardeningPath = path.resolve('supabase/migrations/002_hardening.sql');
  if (fs.existsSync(hardeningPath)) {
    await client.query(fs.readFileSync(hardeningPath, 'utf8'));
    console.log('Migración 002_hardening.sql aplicada ✔');
  }

  // Seed default site_content if missing
  await client.query(
    `insert into public.site_content (id, content)
     values ('main', $1::jsonb)
     on conflict (id) do nothing`,
    [JSON.stringify(DEFAULT_SITE_CONTENT)],
  );

  // Create public storage bucket for institutional PDFs / photos if storage schema is present
  try {
    await client.query(`
      insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values (
        'ucr-documents',
        'ucr-documents',
        true,
        15728640,
        array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
      )
      on conflict (id) do nothing;
    `);

    // Storage policies: public read, admin-only write/update/delete (upsert needs SELECT+INSERT+UPDATE)
    await client.query(`
      do $$
      begin
        if not exists (
          select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'ucr_docs_public_read'
        ) then
          create policy "ucr_docs_public_read"
            on storage.objects for select to anon, authenticated
            using (bucket_id = 'ucr-documents');
        end if;
        if not exists (
          select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'ucr_docs_admin_insert'
        ) then
          create policy "ucr_docs_admin_insert"
            on storage.objects for insert to authenticated
            with check (
              bucket_id = 'ucr-documents'
              and exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
            );
        end if;
        if not exists (
          select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'ucr_docs_admin_update'
        ) then
          create policy "ucr_docs_admin_update"
            on storage.objects for update to authenticated
            using (
              bucket_id = 'ucr-documents'
              and exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
            )
            with check (
              bucket_id = 'ucr-documents'
              and exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
            );
        end if;
        if not exists (
          select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'ucr_docs_admin_delete'
        ) then
          create policy "ucr_docs_admin_delete"
            on storage.objects for delete to authenticated
            using (
              bucket_id = 'ucr-documents'
              and exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
            );
        end if;
      end $$;
    `);
    console.log('Bucket de Storage ucr-documents y políticas configuradas ✔');
  } catch (err) {
    console.warn('Nota sobre Storage (se puede crear desde Dashboard si hace falta):', (err as Error).message);
  }

  // Verify tables + RLS status
  const verify = await client.query(`
    select tablename, rowsecurity
    from pg_tables
    where schemaname = 'public'
    order by tablename;
  `);
  console.log('\nTablas en public (verificación RLS):');
  for (const row of verify.rows) {
    console.log(`  - ${row.tablename}: RLS=${row.rowsecurity ? 'ON ✔' : 'OFF ❌'}`);
  }

  // Check existing auth.users to see if any admin already exists
  const usersRes = await client.query(`select id, email from auth.users order by created_at asc limit 10;`);
  console.log(`\nUsuarios en auth.users: ${usersRes.rows.length}`);
  for (const u of usersRes.rows) {
    console.log(`  - ${u.email} (${u.id})`);
  }

  await client.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
