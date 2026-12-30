-- =============================================================================
-- 002_hardening.sql — Controles de integridad en base de datos y Storage reproducible
-- =============================================================================

-- 1. No permitir publicar un ejercicio presupuestario que no haya pasado validación
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fiscal_years_published_requires_validation'
  ) then
    alter table public.fiscal_years
      add constraint fiscal_years_published_requires_validation
      check (published = false or validation_passed = true);
  end if;
end $$;

-- 2. Validación básica de formato de email en mensajes de contacto
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'contact_messages_valid_email'
  ) then
    alter table public.contact_messages
      add constraint contact_messages_valid_email
      check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
  end if;
end $$;

-- 3. Bucket Storage ucr-documents y políticas RLS explícitas (reproducible en migración)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ucr-documents',
  'ucr-documents',
  true,
  15728640,
  array[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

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
