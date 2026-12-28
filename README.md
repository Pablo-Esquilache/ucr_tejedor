# UCR Carlos Tejedor — Web Institucional y Observatorio de Presupuesto

Sitio oficial del Comité de la Unión Cívica Radical del Partido de Carlos Tejedor con **Observatorio de Presupuesto Municipal y Ejecución Trimestral** sobre reportes digitales nativos de **R.A.F.A.M.**

## Stack
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts + Lucide Icons
- **Motor RAFAM (client-side):** `JSZip` + `pdfjs-dist` (reconstrucción por coordenadas con soporte para PDFs rotados 90°/270°, validación automática de totales y deduplicación por SHA-256)
- **Base de datos, Auth y Storage:** Supabase (Postgres con RLS estricto en todas las tablas + bucket público `ucr-documents`)
- **Hosting y Sync sin CORS:** Netlify + Netlify Function `netlify/functions/sync-balances.ts`

## Configuración inicial

1. Copiá `.env.example` a `.env` y completá:
   - `VITE_SUPABASE_URL` (ya configurada)
   - `VITE_SUPABASE_ANON_KEY` (tu **Publishable / Anon Key** desde Supabase Dashboard → Settings → API; **nunca** `service_role`)
   - `DATABASE_URL` (solo local para scripts de migración, nunca con prefijo `VITE_`)
2. Crear tu cuenta admin en Supabase Dashboard → **Authentication → Users** (deshabilitar registro público en Auth → Providers → Email) y registrarla en `public.admin_users`:
   ```sql
   insert into public.admin_users (user_id, email, role)
   values ('TU-USER-UUID', 'tu-email@ejemplo.com', 'admin');
   ```
3. En **Netlify** (Site configuration → Environment variables), agregá:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

## Comandos
- `npm run dev` — servidor local (incluye `/api/sync-balances` para sincronizar con `carlostejedor.gob.ar/balances/`)
- `npm run build` — verificación TypeScript + build de producción (`dist/`)
- `npm run test:parser` — tests automáticos de exactitud al centavo sobre RAFAM 2026
- `npm run db:migrate` — aplica `supabase/migrations/001_initial_schema.sql`
