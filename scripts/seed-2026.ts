import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { Client } from 'pg';
import { parseBudgetZip } from '../src/lib/rafam/budgetParser';
import { parseSefFiles } from '../src/lib/rafam/executionParser';
import { DEFAULT_SITE_CONTENT } from '../src/data/defaultSiteContent';
import type { PublishedSnapshot } from '../src/types/site';
import type { PublishedYearBundle, QuarterlyExecution } from '../src/types/budget';

dotenv.config();

const DEFAULT_BUDGET_ZIP =
  'C:/Users/pablo/.gemini/antigravity/brain/6627f1ec-fbb3-4754-a97a-d7fb86d7aada/.user_uploaded/media_1798339265505_5fef67bc.zip';
const DEFAULT_SEF_ZIP =
  'C:/Users/pablo/.gemini/antigravity/brain/6627f1ec-fbb3-4754-a97a-d7fb86d7aada/.user_uploaded/media_1798339265507_b6c4408d.zip';

async function main() {
  const budgetPath = process.argv[2] ?? DEFAULT_BUDGET_ZIP;
  const sefPath = process.argv[3] ?? DEFAULT_SEF_ZIP;

  console.log('Procesando ZIP Presupuesto 2026...');
  const budget = await parseBudgetZip(new Uint8Array(fs.readFileSync(budgetPath)), {
    status: 'en_ejecucion',
    statusDate: '2025-12-04',
  });

  if (!budget.validationPassed) {
    throw new Error(`Validación fallida: ${budget.validationNotes.join(' | ')}`);
  }

  console.log('Procesando ZIP Situación Económico-Financiera 2026...');
  const sef = await parseSefFiles(
    [{ filename: path.basename(sefPath), bytes: new Uint8Array(fs.readFileSync(sefPath)) }],
    { syncSource: 'manual_upload', targetYear: budget.year },
  );

  const quartersMap: Partial<Record<1 | 2 | 3 | 4, QuarterlyExecution>> = {};
  let latestQuarter: 1 | 2 | 3 | 4 | null = null;
  for (const q of sef.quarters) {
    quartersMap[q.quarter] = q;
    if (!latestQuarter || q.quarter > latestQuarter) latestQuarter = q.quarter;
  }

  const now = new Date().toISOString();
  const bundle: PublishedYearBundle = {
    budget,
    quarters: quartersMap,
    latestQuarter,
    lastPublishedAt: now,
  };

  // 1. Write static snapshot (keeps public site online even if Supabase Free pauses after 7 days!)
  const snapshot: PublishedSnapshot = {
    version: 1,
    generatedAt: now,
    siteContent: DEFAULT_SITE_CONTENT,
    authorities: [],
    projects: [],
    years: {
      [budget.year]: bundle,
    },
  };

  const outDir = path.resolve('public/data');
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, 'published-snapshot.json');
  fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(`Snapshot estático generado en ${outFile} (${(fs.statSync(outFile).size / 1024).toFixed(1)} KB) ✔`);

  // 2. Push to live Supabase Postgres
  const dbUrl = process.env.DATABASE_URL;
  if (dbUrl) {
    const client = new Client({
      connectionString: dbUrl,
      ssl: { rejectUnauthorized: false },
    });
    await client.connect();

    await client.query(
      `insert into public.fiscal_years
        (year, status, status_date, total_approved, areas_sum, validation_passed, budget_data, source_documents, published, published_at, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, true, now(), now())
       on conflict (year) do update set
         status = excluded.status,
         status_date = excluded.status_date,
         total_approved = excluded.total_approved,
         areas_sum = excluded.areas_sum,
         validation_passed = excluded.validation_passed,
         budget_data = excluded.budget_data,
         source_documents = excluded.source_documents,
         published = true,
         published_at = now(),
         updated_at = now()`,
      [
        budget.year,
        budget.status,
        budget.statusDate,
        budget.totalApproved,
        budget.areasSum,
        budget.validationPassed,
        JSON.stringify(budget),
        JSON.stringify(budget.sourceDocuments),
      ],
    );

    for (const q of sef.quarters) {
      // Deactivate previous versions for this quarter and insert cleanly
      await client.query(
        `update public.quarterly_executions set is_active = false where year = $1 and quarter = $2`,
        [q.year, q.quarter],
      );
      const verRes = await client.query(
        `select coalesce(max(version), 0) + 1 as next_ver from public.quarterly_executions where year = $1 and quarter = $2`,
        [q.year, q.quarter],
      );
      const nextVer = Number(verRes.rows[0].next_ver);
      await client.query(
        `insert into public.quarterly_executions
          (year, quarter, version, period_start, period_end, sync_source, source_hash, execution_data, is_active, published)
         values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, true, true)`,
        [
          q.year,
          q.quarter,
          nextVer,
          q.periodStart,
          q.periodEnd,
          q.syncSource,
          q.sourceHash,
          JSON.stringify(q),
        ],
      );
    }

    await client.end();
    console.log('Datos 2026 guardados y publicados en Supabase Postgres ✔');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
