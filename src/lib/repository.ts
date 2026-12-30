import type { ParsedBudgetYear, PublishedYearBundle, QuarterlyExecution } from '../types/budget';
import type {
  AuthorityMember,
  BlockProject,
  ContactMessage,
  PublishedSnapshot,
  SiteContent,
} from '../types/site';
import { DEFAULT_SITE_CONTENT } from '../data/defaultSiteContent';
import { isSupabaseConfigured, supabase } from './supabase';

const LOCAL_OVERRIDE_KEY = 'ucr_tejedor_local_snapshot_v1';
const LOCAL_MESSAGES_KEY = 'ucr_tejedor_local_messages_v1';

export type DataSourceMode = 'supabase' | 'snapshot' | 'local';

function withTimeout<T>(promise: PromiseLike<T>, ms = 4500): Promise<T> {
  return Promise.race([
    Promise.resolve(promise),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

async function fetchStaticSnapshot(): Promise<PublishedSnapshot> {
  try {
    const res = await fetch('/data/published-snapshot.json', { cache: 'no-cache' });
    if (res.ok) {
      return (await res.json()) as PublishedSnapshot;
    }
  } catch {
    // Fallback to clean empty snapshot
  }
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    siteContent: DEFAULT_SITE_CONTENT,
    authorities: [],
    projects: [],
    years: {},
  };
}

function readLocalOverride(): PublishedSnapshot | null {
  try {
    const raw = localStorage.getItem(LOCAL_OVERRIDE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PublishedSnapshot;
  } catch {
    return null;
  }
}

export function writeLocalOverride(snapshot: PublishedSnapshot) {
  localStorage.setItem(LOCAL_OVERRIDE_KEY, JSON.stringify(snapshot));
}

export function clearLocalOverride() {
  localStorage.removeItem(LOCAL_OVERRIDE_KEY);
}

/**
 * Load full published site data:
 * 1. If Supabase is configured, query live Supabase (with fast 4.5s timeout so a paused free DB never stalls the site!)
 * 2. Fallback gracefully to localStorage preview (dev/admin without Anon key) or static published-snapshot.json!
 */
export async function loadSiteData(): Promise<{
  snapshot: PublishedSnapshot;
  mode: DataSourceMode;
}> {
  if (isSupabaseConfigured && supabase) {
    try {
      const [contentRes, authRes, projRes, yearsRes, execRes] = await withTimeout(
        Promise.all([
          supabase.from('site_content').select('content').eq('id', 'main').maybeSingle(),
          supabase.from('authorities').select('*').eq('active', true).order('sort_order', { ascending: true }),
          supabase.from('projects').select('*').eq('published', true).order('presented_date', { ascending: false }),
          supabase.from('fiscal_years').select('*').eq('published', true).order('year', { ascending: false }),
          supabase
            .from('quarterly_executions')
            .select('*')
            .eq('published', true)
            .eq('is_active', true),
        ]),
        4500,
      );

      if (!yearsRes.error && !contentRes.error) {
        const years: Record<number, PublishedYearBundle> = {};
        for (const row of yearsRes.data ?? []) {
          const budget = row.budget_data as ParsedBudgetYear;
          years[row.year] = {
            budget: {
              ...budget,
              status: row.status,
              statusDate: row.status_date,
            },
            quarters: {},
            latestQuarter: null,
            lastPublishedAt: row.published_at ?? row.updated_at,
          };
        }

        for (const qRow of execRes.data ?? []) {
          const bundle = years[qRow.year];
          if (!bundle) continue;
          const q = qRow.quarter as 1 | 2 | 3 | 4;
          bundle.quarters[q] = qRow.execution_data as QuarterlyExecution;
          if (!bundle.latestQuarter || q > bundle.latestQuarter) {
            bundle.latestQuarter = q;
          }
        }

        const authorities: AuthorityMember[] = (authRes.data ?? []).map((r) => ({
          id: r.id,
          category: r.category,
          fullName: r.full_name,
          roleTitle: r.role_title,
          termPeriod: r.term_period ?? '',
          commissions: r.commissions ?? '',
          bio: r.bio ?? '',
          photoUrl: r.photo_url ?? '',
          sortOrder: r.sort_order ?? 0,
          active: r.active ?? true,
        }));

        const projects: BlockProject[] = (projRes.data ?? []).map((r) => ({
          id: r.id,
          title: r.title,
          summary: r.summary ?? '',
          category: r.category ?? 'General',
          presentedDate: r.presented_date ?? '',
          status: r.status ?? 'Presentado',
          pdfUrl: r.pdf_url ?? '',
          pdfFilename: r.pdf_filename ?? '',
          published: r.published ?? true,
        }));

        const snapshot: PublishedSnapshot = {
          version: 1,
          generatedAt: new Date().toISOString(),
          siteContent: (contentRes.data?.content as SiteContent) ?? DEFAULT_SITE_CONTENT,
          authorities,
          projects,
          years,
        };

        return { snapshot, mode: 'supabase' };
      }
    } catch {
      // Fall through cleanly to static snapshot if Supabase is paused or unreachable
    }
  }

  const local = readLocalOverride();
  if (local) {
    return { snapshot: local, mode: 'local' };
  }

  const staticSnap = await fetchStaticSnapshot();
  return { snapshot: staticSnap, mode: 'snapshot' };
}

/**
 * Save & publish a parsed annual Budget Year
 */
export async function saveBudgetYear(
  currentSnapshot: PublishedSnapshot,
  budget: ParsedBudgetYear,
): Promise<PublishedSnapshot> {
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase.from('fiscal_years').upsert(
      {
        year: budget.year,
        status: budget.status,
        status_date: budget.statusDate,
        total_approved: budget.totalApproved,
        areas_sum: budget.areasSum,
        validation_passed: budget.validationPassed,
        budget_data: budget,
        source_documents: budget.sourceDocuments,
        published: true,
        published_at: new Date().toISOString(),
        updated_by: userData.user?.id ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'year' },
    );
    if (error) throw new Error(error.message);
  }

  const existing = currentSnapshot.years[budget.year];
  const next: PublishedSnapshot = {
    ...currentSnapshot,
    generatedAt: new Date().toISOString(),
    years: {
      ...currentSnapshot.years,
      [budget.year]: {
        budget,
        quarters: existing?.quarters ?? {},
        latestQuarter: existing?.latestQuarter ?? null,
        lastPublishedAt: new Date().toISOString(),
      },
    },
  };
  if (!isSupabaseConfigured) writeLocalOverride(next);
  return next;
}

export async function deleteBudgetYear(
  currentSnapshot: PublishedSnapshot,
  year: number,
): Promise<PublishedSnapshot> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('fiscal_years').delete().eq('year', year);
    if (error) throw new Error(error.message);
  }
  const rest = { ...currentSnapshot.years };
  delete rest[year];
  const next: PublishedSnapshot = {
    ...currentSnapshot,
    generatedAt: new Date().toISOString(),
    years: rest,
  };
  if (!isSupabaseConfigured) writeLocalOverride(next);
  return next;
}

export async function saveQuarterlyExecutions(
  currentSnapshot: PublishedSnapshot,
  quarters: QuarterlyExecution[],
): Promise<PublishedSnapshot> {
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    for (const q of quarters) {
      const { data: verRows, error: verErr } = await supabase
        .from('quarterly_executions')
        .select('version')
        .eq('year', q.year)
        .eq('quarter', q.quarter)
        .order('version', { ascending: false })
        .limit(1);
      if (verErr) throw new Error(`Error consultando versión del trimestre: ${verErr.message}`);

      const nextVer = ((verRows?.[0]?.version as number | undefined) ?? 0) + 1;

      // Insert-first pattern: insert the new active version BEFORE deactivating older versions,
      // so a failed insert can NEVER leave a quarter without an active published record.
      const { data: inserted, error: insErr } = await supabase
        .from('quarterly_executions')
        .insert({
          year: q.year,
          quarter: q.quarter,
          version: nextVer,
          period_start: q.periodStart,
          period_end: q.periodEnd,
          sync_source: q.syncSource,
          source_hash: q.sourceHash,
          execution_data: q,
          is_active: true,
          published: true,
          created_by: userData.user?.id ?? null,
        })
        .select('id')
        .single();
      if (insErr || !inserted) {
        throw new Error(`Error guardando trimestre ${q.quarter}T ${q.year}: ${insErr?.message ?? 'sin id'}`);
      }

      const { error: deactErr } = await supabase
        .from('quarterly_executions')
        .update({ is_active: false })
        .eq('year', q.year)
        .eq('quarter', q.quarter)
        .neq('id', inserted.id);
      if (deactErr) {
        throw new Error(`Error desactivando versión previa del ${q.quarter}T: ${deactErr.message}`);
      }
    }
  }

  const nextYears = { ...currentSnapshot.years };
  for (const q of quarters) {
    const bundle = nextYears[q.year];
    if (!bundle) continue;
    const mergedQuarters = { ...bundle.quarters, [q.quarter]: q };
    const maxQ = Math.max(...Object.keys(mergedQuarters).map(Number)) as 1 | 2 | 3 | 4;
    nextYears[q.year] = {
      ...bundle,
      quarters: mergedQuarters,
      latestQuarter: maxQ,
      lastPublishedAt: new Date().toISOString(),
    };
  }

  const next: PublishedSnapshot = {
    ...currentSnapshot,
    generatedAt: new Date().toISOString(),
    years: nextYears,
  };
  if (!isSupabaseConfigured) writeLocalOverride(next);
  return next;
}

export async function saveSiteContent(
  currentSnapshot: PublishedSnapshot,
  siteContent: SiteContent,
): Promise<PublishedSnapshot> {
  const updated = { ...siteContent, updatedAt: new Date().toISOString() };
  if (isSupabaseConfigured && supabase) {
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase.from('site_content').upsert(
      {
        id: 'main',
        content: updated,
        updated_at: updated.updatedAt,
        updated_by: userData.user?.id ?? null,
      },
      { onConflict: 'id' },
    );
    if (error) throw new Error(error.message);
  }
  const next: PublishedSnapshot = {
    ...currentSnapshot,
    generatedAt: updated.updatedAt,
    siteContent: updated,
  };
  if (!isSupabaseConfigured) writeLocalOverride(next);
  return next;
}

export async function upsertAuthority(
  currentSnapshot: PublishedSnapshot,
  member: Omit<AuthorityMember, 'id'> & { id?: string },
): Promise<PublishedSnapshot> {
  let savedId = member.id ?? crypto.randomUUID();

  if (isSupabaseConfigured && supabase) {
    const payload = {
      ...(member.id ? { id: member.id } : {}),
      category: member.category,
      full_name: member.fullName,
      role_title: member.roleTitle,
      term_period: member.termPeriod ?? '',
      commissions: member.commissions ?? '',
      bio: member.bio ?? '',
      photo_url: member.photoUrl ?? '',
      sort_order: member.sortOrder,
      active: member.active,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('authorities')
      .upsert(payload, { onConflict: 'id' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    savedId = data.id;
  }

  const saved: AuthorityMember = { ...member, id: savedId };
  const others = currentSnapshot.authorities.filter((a) => a.id !== savedId);
  const next: PublishedSnapshot = {
    ...currentSnapshot,
    generatedAt: new Date().toISOString(),
    authorities: [...others, saved].sort((a, b) => a.sortOrder - b.sortOrder),
  };
  if (!isSupabaseConfigured) writeLocalOverride(next);
  return next;
}

export async function deleteAuthority(
  currentSnapshot: PublishedSnapshot,
  id: string,
): Promise<PublishedSnapshot> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('authorities').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
  const next: PublishedSnapshot = {
    ...currentSnapshot,
    generatedAt: new Date().toISOString(),
    authorities: currentSnapshot.authorities.filter((a) => a.id !== id),
  };
  if (!isSupabaseConfigured) writeLocalOverride(next);
  return next;
}

export async function uploadDocumentFile(file: File, folder: string): Promise<string> {
  if (isSupabaseConfigured && supabase) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${folder}/${Date.now()}_${safeName}`;
    const { error } = await supabase.storage.from('ucr-documents').upload(path, file, {
      upsert: true,
      contentType: file.type || undefined,
    });
    if (error) throw new Error(error.message);
    const { data } = supabase.storage.from('ucr-documents').getPublicUrl(path);
    return data.publicUrl;
  }
  // Local preview mode fallback: convert small files to Data URL
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Error leyendo el archivo'));
    reader.readAsDataURL(file);
  });
}

export async function upsertProject(
  currentSnapshot: PublishedSnapshot,
  project: Omit<BlockProject, 'id'> & { id?: string },
): Promise<PublishedSnapshot> {
  let savedId = project.id ?? crypto.randomUUID();
  if (isSupabaseConfigured && supabase) {
    const payload = {
      ...(project.id ? { id: project.id } : {}),
      title: project.title,
      summary: project.summary,
      category: project.category,
      presented_date: project.presentedDate,
      status: project.status,
      pdf_url: project.pdfUrl ?? '',
      pdf_filename: project.pdfFilename ?? '',
      published: project.published,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase
      .from('projects')
      .upsert(payload, { onConflict: 'id' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    savedId = data.id;
  }

  const saved: BlockProject = { ...project, id: savedId };
  const others = currentSnapshot.projects.filter((p) => p.id !== savedId);
  const next: PublishedSnapshot = {
    ...currentSnapshot,
    generatedAt: new Date().toISOString(),
    projects: [saved, ...others].sort((a, b) => b.presentedDate.localeCompare(a.presentedDate)),
  };
  if (!isSupabaseConfigured) writeLocalOverride(next);
  return next;
}

export async function deleteProject(
  currentSnapshot: PublishedSnapshot,
  id: string,
): Promise<PublishedSnapshot> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('projects').delete().eq('id', id);
    if (error) throw new Error(error.message);
  }
  const next: PublishedSnapshot = {
    ...currentSnapshot,
    generatedAt: new Date().toISOString(),
    projects: currentSnapshot.projects.filter((p) => p.id !== id),
  };
  if (!isSupabaseConfigured) writeLocalOverride(next);
  return next;
}

export async function submitContactMessage(msg: {
  name: string;
  email: string;
  phone?: string;
  locality: string;
  message: string;
  consentPrivacy: boolean;
}): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('contact_messages').insert({
      name: msg.name,
      email: msg.email,
      phone: msg.phone ?? '',
      locality: msg.locality,
      message: msg.message,
      consent_privacy: msg.consentPrivacy,
    });
    if (error) throw new Error(error.message);
    return;
  }

  // Local fallback storage
  const existing = loadLocalMessages();
  existing.unshift({
    id: crypto.randomUUID(),
    ...msg,
    read: false,
    createdAt: new Date().toISOString(),
  });
  localStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(existing));
}

function loadLocalMessages(): ContactMessage[] {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_MESSAGES_KEY) ?? '[]') as ContactMessage[];
  } catch {
    return [];
  }
}

export async function fetchContactMessages(): Promise<ContactMessage[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      email: r.email,
      phone: r.phone ?? '',
      locality: r.locality ?? 'Carlos Tejedor',
      message: r.message,
      consentPrivacy: r.consent_privacy,
      read: r.read,
      createdAt: r.created_at,
    }));
  }
  return loadLocalMessages();
}
