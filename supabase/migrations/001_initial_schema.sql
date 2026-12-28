-- =============================================================================
-- UCR Carlos Tejedor — Esquema inicial Postgres / Supabase con RLS estricto
-- Cumple Supabase Security Checklist y Postgres Best Practices
-- =============================================================================

-- 1. Tabla de administradores autorizados (evita usar user_metadata editable)
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  role text not null default 'admin' check (role in ('admin', 'editor')),
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

create policy "admin_users_select_own"
  on public.admin_users
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 2. Ejercicios presupuestarios anuales (solo se muestran en portada los publicados)
create table if not exists public.fiscal_years (
  year integer primary key check (year >= 2020 and year <= 2100),
  status text not null default 'proyecto' check (status in ('proyecto', 'aprobado', 'en_ejecucion')),
  status_date text not null default '',
  total_approved numeric(18, 2) not null default 0,
  areas_sum numeric(18, 2) not null default 0,
  validation_passed boolean not null default false,
  budget_data jsonb not null,
  mapping_overrides jsonb not null default '{}'::jsonb,
  source_documents jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  published_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_fiscal_years_published on public.fiscal_years (published, year desc);
alter table public.fiscal_years enable row level security;

create policy "fiscal_years_public_read_published"
  on public.fiscal_years
  for select
  to anon, authenticated
  using (
    published = true
    or exists (
      select 1 from public.admin_users au where au.user_id = (select auth.uid())
    )
  );

create policy "fiscal_years_admin_insert"
  on public.fiscal_years
  for insert
  to authenticated
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "fiscal_years_admin_update"
  on public.fiscal_years
  for update
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "fiscal_years_admin_delete"
  on public.fiscal_years
  for delete
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

-- 3. Ejecuciones trimestrales versionadas (conserva historial de correcciones)
create table if not exists public.quarterly_executions (
  id bigint generated always as identity primary key,
  year integer not null references public.fiscal_years(year) on delete cascade,
  quarter smallint not null check (quarter between 1 and 4),
  version integer not null default 1,
  period_start text not null,
  period_end text not null,
  sync_source text not null default 'municipal_web' check (sync_source in ('municipal_web', 'manual_upload')),
  source_hash text not null,
  execution_data jsonb not null,
  is_active boolean not null default true,
  published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (year, quarter, version)
);

create index if not exists idx_quarterly_exec_year_active
  on public.quarterly_executions (year, quarter)
  where is_active = true and published = true;

alter table public.quarterly_executions enable row level security;

create policy "quarterly_executions_public_read"
  on public.quarterly_executions
  for select
  to anon, authenticated
  using (
    (published = true and is_active = true)
    or exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "quarterly_executions_admin_insert"
  on public.quarterly_executions
  for insert
  to authenticated
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "quarterly_executions_admin_update"
  on public.quarterly_executions
  for update
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "quarterly_executions_admin_delete"
  on public.quarterly_executions
  for delete
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

-- 4. Registro de sincronizaciones con carlostejedor.gob.ar/balances/
create table if not exists public.sync_logs (
  id bigint generated always as identity primary key,
  year integer not null,
  ran_at timestamptz not null default now(),
  found_count integer not null default 0,
  new_count integer not null default 0,
  skipped_count integer not null default 0,
  error_count integer not null default 0,
  report jsonb not null default '{}'::jsonb,
  ran_by uuid references auth.users(id) on delete set null
);

create index if not exists idx_sync_logs_year_date on public.sync_logs (year, ran_at desc);
alter table public.sync_logs enable row level security;

create policy "sync_logs_admin_select"
  on public.sync_logs
  for select
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "sync_logs_admin_insert"
  on public.sync_logs
  for insert
  to authenticated
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

-- 5. Contenido institucional (Quiénes somos, Contacto, Hero)
create table if not exists public.site_content (
  id text primary key default 'main' check (id = 'main'),
  content jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

alter table public.site_content enable row level security;

create policy "site_content_public_read"
  on public.site_content
  for select
  to anon, authenticated
  using (true);

create policy "site_content_admin_insert"
  on public.site_content
  for insert
  to authenticated
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "site_content_admin_update"
  on public.site_content
  for update
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

-- 6. Autoridades (Mesa Directiva y Concejales)
create table if not exists public.authorities (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('mesa_directiva', 'concejales')),
  full_name text not null,
  role_title text not null,
  term_period text not null default '',
  commissions text not null default '',
  bio text not null default '',
  photo_url text not null default '',
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_authorities_category_sort
  on public.authorities (category, sort_order)
  where active = true;

alter table public.authorities enable row level security;

create policy "authorities_public_read"
  on public.authorities
  for select
  to anon, authenticated
  using (
    active = true
    or exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "authorities_admin_insert"
  on public.authorities
  for insert
  to authenticated
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "authorities_admin_update"
  on public.authorities
  for update
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "authorities_admin_delete"
  on public.authorities
  for delete
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

-- 7. Proyectos del Bloque (con PDF descargable)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text not null default '',
  category text not null default 'General',
  presented_date text not null default '',
  status text not null default 'Presentado',
  pdf_url text not null default '',
  pdf_filename text not null default '',
  published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_published_date on public.projects (published, presented_date desc);
alter table public.projects enable row level security;

create policy "projects_public_read"
  on public.projects
  for select
  to anon, authenticated
  using (
    published = true
    or exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "projects_admin_insert"
  on public.projects
  for insert
  to authenticated
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "projects_admin_update"
  on public.projects
  for update
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "projects_admin_delete"
  on public.projects
  for delete
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

-- 8. Mensajes de Contacto vecinales (Ley 25.326: consentimiento explícito)
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  email text not null check (char_length(email) between 3 and 160),
  phone text not null default '',
  locality text not null default 'Carlos Tejedor',
  message text not null check (char_length(message) between 5 and 3000),
  consent_privacy boolean not null check (consent_privacy = true),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_contact_messages_created on public.contact_messages (created_at desc);
alter table public.contact_messages enable row level security;

create policy "contact_messages_public_insert"
  on public.contact_messages
  for insert
  to anon, authenticated
  with check (consent_privacy = true);

create policy "contact_messages_admin_select"
  on public.contact_messages
  for select
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "contact_messages_admin_update"
  on public.contact_messages
  for update
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  )
  with check (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

create policy "contact_messages_admin_delete"
  on public.contact_messages
  for delete
  to authenticated
  using (
    exists (select 1 from public.admin_users au where au.user_id = (select auth.uid()))
  );

-- 9. Grants explícitos para Supabase Data API (PostgREST)
grant usage on schema public to anon, authenticated;

grant select on public.fiscal_years to anon, authenticated;
grant insert, update, delete on public.fiscal_years to authenticated;

grant select on public.quarterly_executions to anon, authenticated;
grant insert, update, delete on public.quarterly_executions to authenticated;

grant select, insert on public.sync_logs to authenticated;

grant select on public.site_content to anon, authenticated;
grant insert, update on public.site_content to authenticated;

grant select on public.authorities to anon, authenticated;
grant insert, update, delete on public.authorities to authenticated;

grant select on public.projects to anon, authenticated;
grant insert, update, delete on public.projects to authenticated;

grant insert on public.contact_messages to anon, authenticated;
grant select, update, delete on public.contact_messages to authenticated;

grant select on public.admin_users to authenticated;
grant usage, select on all sequences in schema public to authenticated;
