import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  Globe,
  Loader2,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useSiteData } from '../context/SiteDataContext';
import { useAdminAuth } from '../context/AdminAuthContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  clearLocalOverride,
  deleteAuthority,
  deleteBudgetYear,
  deleteProject,
  fetchContactMessages,
  saveBudgetYear,
  saveQuarterlyExecutions,
  saveSiteContent,
  uploadDocumentFile,
  upsertAuthority,
  upsertProject,
} from '../lib/repository';
import { parseBudgetZip } from '../lib/rafam/budgetParser';
import { parseSefFiles } from '../lib/rafam/executionParser';
import { budgetStatusLabel, formatArsMillions } from '../lib/format';
import type { BudgetStatus, ParsedBudgetYear, QuarterlyExecution } from '../types/budget';
import type { ContactMessage, SiteContent } from '../types/site';

type AdminTab = 'budgets' | 'balances' | 'authorities' | 'projects' | 'institutional' | 'messages';

export function AdminPage() {
  const { snapshot, setSnapshot, sourceMode, refresh } = useSiteData();
  const { isAdmin, email: sessionEmail, checking: authChecking, refreshAuth, signOut } = useAdminAuth();
  const [localPreviewMode, setLocalPreviewMode] = useState(false);

  // Login form
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [tab, setTab] = useState<AdminTab>('budgets');
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const notify = (type: 'ok' | 'err', msg: string) => {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 6000);
  };

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setLoggingIn(true);
    setLoginError('');
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });
      if (error) throw error;
      const { data: adminRow } = await supabase
        .from('admin_users')
        .select('role')
        .eq('user_id', data.user.id)
        .maybeSingle();
      if (!adminRow) {
        await supabase.auth.signOut();
        throw new Error(
          'Tu cuenta no figura en la tabla admin_users. Agregá tu user_id en Supabase.',
        );
      }
      await refreshAuth();
    } catch (err) {
      setLoginError((err as Error).message);
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await signOut();
    setLocalPreviewMode(false);
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-slate-500">
        Verificando sesión...
      </div>
    );
  }

  // Gate: require Supabase Admin auth when configured, or explicit local preview mode in DEV only
  if (isSupabaseConfigured && !isAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <div className="h-1.5 bg-[#C8102E] w-full" />
        <div className="max-w-md w-full mx-auto px-4 py-16">
          <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm space-y-6">
            <div className="text-center space-y-2">
              <img src="/logos/logo-ucr-3.svg" alt="UCR" className="w-12 h-12 mx-auto" />
              <h1 className="text-2xl font-bold text-slate-950">Panel de Administración</h1>
              <p className="text-xs text-slate-500">
                Acceso exclusivo para cuentas autorizadas del Comité UCR Carlos Tejedor.
              </p>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#C8102E]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Contraseña</label>
                <input
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#C8102E]"
                />
              </div>
              {loginError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {loginError}
                </div>
              )}
              <button
                type="submit"
                disabled={loggingIn}
                className="w-full py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26] disabled:opacity-60"
              >
                {loggingIn ? 'Ingresando...' : 'Iniciar sesión'}
              </button>
            </form>

            <div className="pt-2 border-t border-slate-100 text-center">
              <Link to="/" className="text-xs font-medium text-slate-500 hover:text-slate-800">
                ← Volver al sitio público
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isSupabaseConfigured && !localPreviewMode) {
    if (!import.meta.env.DEV) {
      return (
        <div className="max-w-lg mx-auto px-4 py-16">
          <div className="bg-white rounded-2xl border border-red-200 p-8 shadow-sm space-y-4">
            <h1 className="text-xl font-bold text-slate-950">Panel Admin no configurado</h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Faltan las variables de entorno <code className="font-mono">VITE_SUPABASE_URL</code> y{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> en el entorno de producción.
              Por seguridad, el acceso administrativo permanece deshabilitado hasta configurarlas.
            </p>
          </div>
        </div>
      );
    }
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <img src="/logos/logo-ucr-3.svg" alt="UCR" className="w-11 h-11" />
            <div>
              <h1 className="text-xl font-bold text-slate-950">Panel Admin — Modo Prueba Local</h1>
              <p className="text-xs text-slate-500">
                Todavía no se configuró <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>
              </p>
            </div>
          </div>

          <p className="text-sm text-slate-600 leading-relaxed">
            La base de datos Supabase ya tiene sus tablas y políticas RLS desplegadas. Mientras
            pegás la clave <strong>Publishable / Anon Key</strong> en <code className="font-mono">.env</code> y
            en Netlify, podés ingresar en <strong>Modo Prueba Local</strong> para probar la carga
            de ZIPs RAFAM, sincronizar balances del municipio, cargar autoridades/proyectos y
            descargar el archivo <code className="font-mono">published-snapshot.json</code>.
          </p>

          <button
            type="button"
            onClick={() => setLocalPreviewMode(true)}
            className="w-full py-3 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26]"
          >
            Ingresar en Modo Prueba Local
          </button>
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'budgets', label: 'Presupuestos (ZIP)', icon: FileArchive },
    { id: 'balances', label: 'Balances Trimestrales', icon: Globe },
    { id: 'authorities', label: 'Mesa y Concejales', icon: Users },
    { id: 'projects', label: 'Proyectos (PDF)', icon: FileText },
    { id: 'institutional', label: 'Quiénes Somos / Contacto', icon: Save },
    { id: 'messages', label: 'Mensajes y Respaldos', icon: Mail },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <div className="h-1.5 bg-[#C8102E] w-full" />
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Dedicated Admin Header */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logos/logo-ucr-3.svg" alt="UCR" className="w-10 h-10 shrink-0" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#C8102E]" />
                <h1 className="text-xl font-bold text-slate-950">Panel de Administración</h1>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    isSupabaseConfigured
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {isSupabaseConfigured
                    ? `Supabase en vivo (${sessionEmail})`
                    : `Prueba local (${sourceMode})`}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Subí archivos ZIP de RAFAM, sincronizá balances de carlostejedor.gob.ar y editá el
                contenido institucional.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Ver sitio público
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              Salir
            </button>
          </div>
        </div>

      {toast && (
        <div
          className={`p-3.5 rounded-xl border text-sm font-medium flex items-center gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'budgets' && (
        <BudgetsAdminTab
          snapshot={snapshot}
          setSnapshot={setSnapshot}
          notify={notify}
        />
      )}
      {tab === 'balances' && (
        <BalancesAdminTab
          snapshot={snapshot}
          setSnapshot={setSnapshot}
          notify={notify}
        />
      )}
      {tab === 'authorities' && (
        <AuthoritiesAdminTab
          snapshot={snapshot}
          setSnapshot={setSnapshot}
          notify={notify}
        />
      )}
      {tab === 'projects' && (
        <ProjectsAdminTab
          snapshot={snapshot}
          setSnapshot={setSnapshot}
          notify={notify}
        />
      )}
      {tab === 'institutional' && (
        <InstitutionalAdminTab
          snapshot={snapshot}
          setSnapshot={setSnapshot}
          notify={notify}
        />
      )}
      {tab === 'messages' && (
        <MessagesAndBackupTab
          snapshot={snapshot}
          refresh={refresh}
          notify={notify}
        />
      )}
      </div>
    </div>
  );
}

/* ============================================================================
   TAB 1: BUDGET ZIP UPLOADER & VALIDATION PREVIEW
   ============================================================================ */
function BudgetsAdminTab({
  snapshot,
  setSnapshot,
  notify,
}: {
  snapshot: ReturnType<typeof useSiteData>['snapshot'];
  setSnapshot: ReturnType<typeof useSiteData>['setSnapshot'];
  notify: (t: 'ok' | 'err', m: string) => void;
}) {
  const [parsing, setParsing] = useState(false);
  const [progress, setProgress] = useState({ msg: '', pct: 0 });
  const [preview, setPreview] = useState<ParsedBudgetYear | null>(null);
  const [status, setStatus] = useState<BudgetStatus>('proyecto');
  const [statusDate, setStatusDate] = useState(new Date().toISOString().slice(0, 10));
  const [publishing, setPublishing] = useState(false);

  async function handleZipFile(file: File | undefined) {
    if (!file) return;
    setParsing(true);
    setPreview(null);
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = await parseBudgetZip(buf, {
        status,
        statusDate,
        onProgress: (msg, pct) => setProgress({ msg, pct }),
      });
      setPreview(parsed);
      notify('ok', `ZIP procesado: Ejercicio ${parsed.year} detectado.`);
    } catch (err) {
      notify('err', `Error procesando el ZIP: ${(err as Error).message}`);
    } finally {
      setParsing(false);
    }
  }

  async function handlePublish() {
    if (!preview) return;
    if (!preview.validationPassed) {
      notify(
        'err',
        'No se puede publicar un presupuesto que no supera los controles de integridad. Revisá los archivos del ZIP.',
      );
      return;
    }
    setPublishing(true);
    try {
      const toSave: ParsedBudgetYear = { ...preview, status, statusDate };
      const next = await saveBudgetYear(snapshot, toSave);
      setSnapshot(next);
      setPreview(null);
      notify('ok', `Presupuesto ${toSave.year} publicado en el Observatorio ✔`);
    } catch (err) {
      notify('err', `Error publicando: ${(err as Error).message}`);
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete(year: number) {
    if (!confirm(`¿Seguro que querés eliminar el ejercicio ${year} y sus trimestres?`)) return;
    try {
      const next = await deleteBudgetYear(snapshot, year);
      setSnapshot(next);
      notify('ok', `Ejercicio ${year} eliminado.`);
    } catch (err) {
      notify('err', (err as Error).message);
    }
  }

  const yearsList = Object.values(snapshot.years).sort((a, b) => b.budget.year - a.budget.year);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-950">Cargar ZIP anual del Presupuesto RAFAM</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            El archivo se lee directamente en tu navegador (sin límites de tamaño del servidor).
            Podés subir el ZIP con o sin Ordenanza Fiscal/Impositiva.
          </p>
        </div>

        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-2xl p-8 cursor-pointer hover:border-[#C8102E] hover:bg-red-50/30 transition-colors">
          <Upload className="w-8 h-8 text-[#C8102E] mb-2" />
          <span className="text-sm font-semibold text-slate-800">
            Arrastrá o hacé clic para elegir el ZIP del Presupuesto (ej. Presupuesto_2027.zip)
          </span>
          <span className="text-xs text-slate-500 mt-1">Solo archivos .zip con PDFs de RAFAM</span>
          <input
            type="file"
            accept=".zip"
            className="hidden"
            onChange={(e) => void handleZipFile(e.target.files?.[0])}
          />
        </label>

        {parsing && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Loader2 className="w-4 h-4 animate-spin text-[#C8102E]" />
              {progress.msg} ({progress.pct}%)
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
              <div className="h-full bg-[#C8102E]" style={{ width: `${progress.pct}%` }} />
            </div>
          </div>
        )}

        {preview && (
          <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Vista previa de validación — Paso 1 de 2
                </span>
                <h3 className="text-xl font-bold text-slate-950">
                  Ejercicio {preview.year} · Total {formatArsMillions(preview.totalApproved)}
                </h3>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  preview.validationPassed
                    ? 'bg-emerald-600 text-white'
                    : 'bg-amber-500 text-white'
                }`}
              >
                {preview.validationPassed ? 'Validación exacta ✔' : 'Revisar diferencias'}
              </span>
            </div>

            <ul className="space-y-1 text-xs text-slate-700">
              {preview.validationNotes.map((note, i) => (
                <li key={i}>• {note}</li>
              ))}
              <li>
                • Planta de personal detectada: <strong>{preview.staffing.totalPositions} cargos</strong>{' '}
                (Inciso 1: {formatArsMillions(preview.staffing.totalPersonnelBudgetInciso1)})
              </li>
              <li>
                • Documentos RAFAM leídos: <strong>{preview.sourceDocuments.length}</strong>
              </li>
            </ul>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-emerald-200/70">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estado formal del ejercicio
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as BudgetStatus)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="proyecto">Proyecto presentado</option>
                  <option value="aprobado">Aprobado por HCD</option>
                  <option value="en_ejecucion">En ejecución</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Fecha de sanción / presentación
                </label>
                <input
                  type="date"
                  value={statusDate}
                  onChange={(e) => setStatusDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePublish}
                disabled={publishing || !preview.validationPassed}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26] disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4" />
                {publishing ? 'Publicando...' : `Publicar Presupuesto ${preview.year}`}
              </button>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              {!preview.validationPassed && (
                <span className="text-xs font-semibold text-amber-800">
                  Publicación bloqueada hasta que cierren todas las validaciones.
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Published years list */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-bold text-slate-950">Ejercicios publicados en la web</h2>
        {yearsList.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay años publicados.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {yearsList.map((b) => (
              <div
                key={b.budget.year}
                className="py-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-slate-950">
                      Presupuesto {b.budget.year}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {budgetStatusLabel(b.budget.status)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Total {formatArsMillions(b.budget.totalApproved)} · Trimestres cargados:{' '}
                    {Object.keys(b.quarters).length > 0
                      ? Object.keys(b.quarters)
                          .map((q) => `${q}T`)
                          .join(', ')
                      : 'Ninguno aún'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDelete(b.budget.year)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-red-700 hover:bg-red-50 border border-red-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   TAB 2: MUNICIPAL BALANCES SYNC + MANUAL SEF UPLOAD FALLBACK
   ============================================================================ */
function BalancesAdminTab({
  snapshot,
  setSnapshot,
  notify,
}: {
  snapshot: ReturnType<typeof useSiteData>['snapshot'];
  setSnapshot: ReturnType<typeof useSiteData>['setSnapshot'];
  notify: (t: 'ok' | 'err', m: string) => void;
}) {
  const years = Object.keys(snapshot.years)
    .map(Number)
    .sort((a, b) => b - a);
  const [targetYear, setTargetYear] = useState<number>(years[0] ?? new Date().getFullYear());
  const [working, setWorking] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [previewQuarters, setPreviewQuarters] = useState<QuarterlyExecution[]>([]);
  const [syncSummary, setSyncSummary] = useState<{
    found: number;
    duplicates: string[];
    ignored: { filename: string; reason: string }[];
  } | null>(null);

  async function handleWebSync() {
    setWorking(true);
    setPreviewQuarters([]);
    setSyncSummary(null);
    setProgressMsg(`Consultando carlostejedor.gob.ar/balances/ para ${targetYear}...`);

    try {
      const listRes = await fetch(`/api/sync-balances?mode=list&year=${targetYear}`);
      if (!listRes.ok) {
        throw new Error(`No se pudo consultar el sincronizador (HTTP ${listRes.status})`);
      }
      const listData = (await listRes.json()) as {
        count: number;
        links: { url: string; label: string; filename: string }[];
      };

      if (listData.links.length === 0) {
        notify('err', `No se encontraron PDFs publicados para ${targetYear} en el sitio municipal.`);
        setWorking(false);
        return;
      }

      // Download relevant quarterly PDFs (skip Sumas y Saldos and Tesorería for speed if huge, or include all needed)
      const neededLinks = listData.links.filter((l) => {
        const lower = `${l.filename} ${l.label}`.toLowerCase();
        return !lower.includes('sumas-y-saldos') && !lower.includes('sumas y saldos') && !lower.includes('tesoreria') && !lower.includes('tesorería');
      });

      const downloaded: { filename: string; bytes: Uint8Array }[] = [];
      for (let i = 0; i < neededLinks.length; i++) {
        const link = neededLinks[i];
        setProgressMsg(`Descargando ${i + 1}/${neededLinks.length}: ${link.filename}...`);
        const proxyRes = await fetch(
          `/api/sync-balances?mode=proxy&url=${encodeURIComponent(link.url)}`,
        );
        if (!proxyRes.ok) continue;
        const buf = new Uint8Array(await proxyRes.arrayBuffer());
        downloaded.push({ filename: link.filename, bytes: buf });
      }

      const result = await parseSefFiles(downloaded, {
        syncSource: 'municipal_web',
        targetYear,
        onProgress: (msg) => setProgressMsg(msg),
      });

      setPreviewQuarters(result.quarters);
      setSyncSummary({
        found: listData.links.length,
        duplicates: result.duplicatesSkipped,
        ignored: result.ignoredFiles,
      });
      notify(
        'ok',
        `Sincronización lista: ${result.quarters.length} trimestre(s) detectados para revisar y publicar.`,
      );
    } catch (err) {
      notify('err', `Error sincronizando: ${(err as Error).message}`);
    } finally {
      setWorking(false);
      setProgressMsg('');
    }
  }

  async function handleManualUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setWorking(true);
    setPreviewQuarters([]);
    try {
      const inputs: { filename: string; bytes: Uint8Array }[] = [];
      for (const f of Array.from(files)) {
        inputs.push({ filename: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
      }
      const result = await parseSefFiles(inputs, {
        syncSource: 'manual_upload',
        targetYear,
        onProgress: (msg) => setProgressMsg(msg),
      });
      setPreviewQuarters(result.quarters);
      setSyncSummary({
        found: inputs.length,
        duplicates: result.duplicatesSkipped,
        ignored: result.ignoredFiles,
      });
      notify('ok', `Procesados ${result.quarters.length} trimestre(s) desde subida manual.`);
    } catch (err) {
      notify('err', `Error procesando archivos: ${(err as Error).message}`);
    } finally {
      setWorking(false);
      setProgressMsg('');
    }
  }

  async function handlePublishQuarters() {
    if (previewQuarters.length === 0) return;
    setWorking(true);
    try {
      const next = await saveQuarterlyExecutions(snapshot, previewQuarters);
      setSnapshot(next);
      setPreviewQuarters([]);
      setSyncSummary(null);
      notify('ok', 'Ejecución trimestral publicada y actualizada en la web ✔');
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-950">
              Sincronizar avance financiero desde el municipio
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Consulta <code className="font-mono">carlostejedor.gob.ar/balances/</code>, clasifica
              cada PDF por su encabezado interno de RAFAM, deduplica repetidos y genera vista previa
              antes de publicar.
            </p>
          </div>

          {years.length > 0 && (
            <select
              value={targetYear}
              onChange={(e) => setTargetYear(Number(e.target.value))}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold"
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  Ejercicio {y}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={working || years.length === 0}
            onClick={handleWebSync}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26] disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${working ? 'animate-spin' : ''}`} />
            Sincronizar {targetYear} desde carlostejedor.gob.ar
          </button>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
            <Upload className="w-4 h-4 text-slate-500" />
            Respaldo manual (subir ZIP o PDFs)
            <input
              type="file"
              accept=".zip,.pdf"
              multiple
              className="hidden"
              onChange={(e) => void handleManualUpload(e.target.files)}
            />
          </label>
        </div>

        {working && progressMsg && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[#C8102E]" />
            {progressMsg}
          </div>
        )}

        {syncSummary && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1 text-slate-700">
            <p>
              <strong>Informe de lectura:</strong> {syncSummary.found} archivos detectados ·{' '}
              {syncSummary.duplicates.length} duplicados ignorados por hash ·{' '}
              {syncSummary.ignored.length} omitidos.
            </p>
          </div>
        )}

        {previewQuarters.length > 0 && (
          <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
            <h3 className="text-base font-bold text-slate-950">
              Vista previa de trimestres detectados (revisá antes de publicar)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {previewQuarters.map((q) => (
                <div
                  key={`${q.year}-${q.quarter}`}
                  className="bg-white rounded-xl border border-slate-200 p-4 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-sm text-slate-900">
                      {q.label} {q.year}
                    </strong>
                    <span className="text-slate-500">al {q.periodEnd}</span>
                  </div>
                  <p>
                    Crédito vigente: <strong>{formatArsMillions(q.totals.current)}</strong>
                  </p>
                  <p>
                    Devengado: <strong className="text-[#C8102E]">{formatArsMillions(q.totals.accrued)}</strong>{' '}
                    · Pagado: <strong>{formatArsMillions(q.totals.paid)}</strong>
                  </p>
                  <p>
                    Recursos percibidos:{' '}
                    <strong className="text-emerald-700">
                      {formatArsMillions(q.resourcesTotals.collected)}
                    </strong>
                  </p>
                  {q.warnings.map((w, idx) => (
                    <p key={idx} className="text-[11px] text-amber-700">
                      ⚠ {w}
                    </p>
                  ))}
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={working}
              onClick={handlePublishQuarters}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26]"
            >
              <CheckCircle2 className="w-4 h-4" />
              Publicar actualización en el Observatorio
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   TAB 3: MESA DIRECTIVA & CONCEJALES
   ============================================================================ */
function AuthoritiesAdminTab({
  snapshot,
  setSnapshot,
  notify,
}: {
  snapshot: ReturnType<typeof useSiteData>['snapshot'];
  setSnapshot: ReturnType<typeof useSiteData>['setSnapshot'];
  notify: (t: 'ok' | 'err', m: string) => void;
}) {
  const [category, setCategory] = useState<'mesa_directiva' | 'concejales'>('mesa_directiva');
  const [fullName, setFullName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [termPeriod, setTermPeriod] = useState('');
  const [commissions, setCommissions] = useState('');
  const [bio, setBio] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [saving, setSaving] = useState(false);

  async function handlePhoto(file: File | undefined) {
    if (!file) return;
    try {
      const url = await uploadDocumentFile(file, 'authorities');
      setPhotoUrl(url);
      notify('ok', 'Foto cargada ✔');
    } catch (err) {
      notify('err', (err as Error).message);
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await upsertAuthority(snapshot, {
        category,
        fullName: fullName.trim(),
        roleTitle: roleTitle.trim(),
        termPeriod: termPeriod.trim(),
        commissions: commissions.trim(),
        bio: bio.trim(),
        photoUrl,
        sortOrder: Number(sortOrder) || 0,
        active: true,
      });
      setSnapshot(next);
      setFullName('');
      setRoleTitle('');
      setTermPeriod('');
      setCommissions('');
      setBio('');
      setPhotoUrl('');
      setSortOrder((v) => v + 1);
      notify('ok', 'Integrante agregado ✔');
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(id: string) {
    try {
      const next = await deleteAuthority(snapshot, id);
      setSnapshot(next);
      notify('ok', 'Integrante eliminado.');
    } catch (err) {
      notify('err', (err as Error).message);
    }
  }

  const list = snapshot.authorities.filter((a) => a.category === category);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleAdd}
        className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
      >
        <h2 className="text-lg font-bold text-slate-950">Agregar integrante</h2>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setCategory('mesa_directiva')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold ${
              category === 'mesa_directiva'
                ? 'bg-[#C8102E] text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            Mesa Directiva
          </button>
          <button
            type="button"
            onClick={() => setCategory('concejales')}
            className={`flex-1 py-2 rounded-xl text-xs font-bold ${
              category === 'concejales'
                ? 'bg-[#C8102E] text-white'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            Concejales
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre y apellido *</label>
          <input
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Cargo *</label>
            <input
              required
              placeholder={category === 'mesa_directiva' ? 'Presidente' : 'Concejal'}
              value={roleTitle}
              onChange={(e) => setRoleTitle(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Orden</label>
            <input
              type="number"
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Período / Mandato (opcional)
          </label>
          <input
            placeholder="Ej. 2025 – 2029"
            value={termPeriod}
            onChange={(e) => setTermPeriod(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>

        {category === 'concejales' && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Comisiones (opcional)
            </label>
            <input
              placeholder="Ej. Presupuesto y Hacienda, Obras Públicas"
              value={commissions}
              onChange={(e) => setCommissions(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Foto (opcional)</label>
          <input
            type="file"
            accept="image/*"
            onChange={(e) => void handlePhoto(e.target.files?.[0])}
            className="text-xs text-slate-600"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26]"
        >
          <Plus className="w-4 h-4" />
          Guardar integrante
        </button>
      </form>

      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-bold text-slate-950">
          {category === 'mesa_directiva' ? 'Mesa Directiva cargada' : 'Concejales cargados'} (
          {list.length})
        </h2>
        {list.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no cargaste integrantes en esta sección.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {list.map((m) => (
              <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-sm text-slate-900">{m.fullName}</p>
                  <p className="text-xs text-slate-500">
                    {m.roleTitle} {m.termPeriod ? `· ${m.termPeriod}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemove(m.id)}
                  className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   TAB 4: PROYECTOS DEL BLOQUE (CON PDF DESCARGABLE)
   ============================================================================ */
function ProjectsAdminTab({
  snapshot,
  setSnapshot,
  notify,
}: {
  snapshot: ReturnType<typeof useSiteData>['snapshot'];
  setSnapshot: ReturnType<typeof useSiteData>['setSnapshot'];
  notify: (t: 'ok' | 'err', m: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Presupuesto y Hacienda');
  const [presentedDate, setPresentedDate] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState('Presentado');
  const [summary, setSummary] = useState('');
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfFilename, setPdfFilename] = useState('');
  const [saving, setSaving] = useState(false);

  async function handlePdf(file: File | undefined) {
    if (!file) return;
    try {
      const url = await uploadDocumentFile(file, 'projects');
      setPdfUrl(url);
      setPdfFilename(file.name);
      notify('ok', `PDF "${file.name}" adjuntado ✔`);
    } catch (err) {
      notify('err', (err as Error).message);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const next = await upsertProject(snapshot, {
        title: title.trim(),
        category,
        presentedDate,
        status,
        summary: summary.trim(),
        pdfUrl,
        pdfFilename,
        published: true,
      });
      setSnapshot(next);
      setTitle('');
      setSummary('');
      setPdfUrl('');
      setPdfFilename('');
      notify('ok', 'Proyecto publicado ✔');
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(id: string) {
    try {
      const next = await deleteProject(snapshot, id);
      setSnapshot(next);
      notify('ok', 'Proyecto eliminado.');
    } catch (err) {
      notify('err', (err as Error).message);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSave}
        className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4"
      >
        <h2 className="text-lg font-bold text-slate-950">Publicar proyecto</h2>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Título *</label>
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Afectación específica de la Tasa de Red Vial Rural"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tema</label>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fecha</label>
            <input
              type="date"
              value={presentedDate}
              onChange={(e) => setPresentedDate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Estado</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          >
            <option>Presentado</option>
            <option>En comisión</option>
            <option>Aprobado</option>
            <option>Propuesta del Comité</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Resumen breve</label>
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Archivo PDF para descargar
          </label>
          <input
            type="file"
            accept=".pdf"
            onChange={(e) => void handlePdf(e.target.files?.[0])}
            className="text-xs text-slate-600"
          />
          {pdfFilename && (
            <p className="text-xs text-emerald-700 mt-1">Adjunto: {pdfFilename}</p>
          )}
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26]"
        >
          <Plus className="w-4 h-4" />
          Publicar proyecto
        </button>
      </form>

      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-bold text-slate-950">
          Proyectos publicados ({snapshot.projects.length})
        </h2>
        {snapshot.projects.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no cargaste proyectos.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {snapshot.projects.map((p) => (
              <div key={p.id} className="py-3 flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-sm text-slate-900">{p.title}</p>
                  <p className="text-xs text-slate-500">
                    {p.category} · {p.presentedDate} · {p.status}
                    {p.pdfFilename ? ` · PDF: ${p.pdfFilename}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemove(p.id)}
                  className="p-2 rounded-lg text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   TAB 5: INSTITUTIONAL TEXTS & CONTACT DETAILS
   ============================================================================ */
function InstitutionalAdminTab({
  snapshot,
  setSnapshot,
  notify,
}: {
  snapshot: ReturnType<typeof useSiteData>['snapshot'];
  setSnapshot: ReturnType<typeof useSiteData>['setSnapshot'];
  notify: (t: 'ok' | 'err', m: string) => void;
}) {
  const [form, setForm] = useState<SiteContent>(snapshot.siteContent);
  const [bodyText, setBodyText] = useState(snapshot.siteContent.quienesSomosBody.join('\n\n'));
  const [saving, setSaving] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated: SiteContent = {
        ...form,
        quienesSomosBody: bodyText
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean),
      };
      const next = await saveSiteContent(snapshot, updated);
      setSnapshot(next);
      notify('ok', 'Textos institucionales y contacto actualizados ✔');
    } catch (err) {
      notify('err', (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSave}
      className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5 max-w-4xl"
    >
      <h2 className="text-lg font-bold text-slate-950">Editar textos de Inicio, Quiénes Somos y Contacto</h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Subtítulo de portada</label>
          <input
            value={form.heroSubtitle}
            onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Link Bolsa de Empleo</label>
          <input
            value={form.bolsaEmpleoUrl}
            onChange={(e) => setForm({ ...form, bolsaEmpleoUrl: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Texto principal de portada (Inicio)
        </label>
        <textarea
          rows={2}
          value={form.heroDescription}
          onChange={(e) => setForm({ ...form, heroDescription: e.target.value })}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Introducción Quiénes Somos</label>
        <textarea
          rows={2}
          value={form.quienesSomosIntro}
          onChange={(e) => setForm({ ...form, quienesSomosIntro: e.target.value })}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          Cuerpo Quiénes Somos (separar párrafos con línea en blanco)
        </label>
        <textarea
          rows={6}
          value={bodyText}
          onChange={(e) => setBodyText(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
        />
      </div>

      <div className="space-y-3 pt-2 border-t border-slate-100">
        <h3 className="text-sm font-bold text-slate-900">
          Tarjetas de "Nuestros ejes de trabajo" (Quiénes Somos)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {form.quienesSomosValues.map((val, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
            >
              <input
                value={val.title}
                onChange={(e) => {
                  const next = [...form.quienesSomosValues];
                  next[idx] = { ...next[idx], title: e.target.value };
                  setForm({ ...form, quienesSomosValues: next });
                }}
                placeholder={`Título eje ${idx + 1}`}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-semibold"
              />
              <textarea
                rows={3}
                value={val.description}
                onChange={(e) => {
                  const next = [...form.quienesSomosValues];
                  next[idx] = { ...next[idx], description: e.target.value };
                  setForm({ ...form, quienesSomosValues: next });
                }}
                placeholder={`Descripción eje ${idx + 1}`}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Dirección del Comité</label>
          <input
            value={form.contactAddress}
            onChange={(e) => setForm({ ...form, contactAddress: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Horarios</label>
          <input
            value={form.contactHours}
            onChange={(e) => setForm({ ...form, contactHours: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Email del Comité (donde llegan los mensajes del formulario)
          </label>
          <input
            type="email"
            value={form.contactEmail}
            onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Teléfono / WhatsApp</label>
          <input
            value={form.contactPhone}
            onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Instagram</label>
          <input
            value={form.contactInstagram}
            onChange={(e) => setForm({ ...form, contactInstagram: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Facebook</label>
          <input
            value={form.contactFacebook ?? ''}
            onChange={(e) => setForm({ ...form, contactFacebook: e.target.value })}
            placeholder="https://www.facebook.com/ucrtejedor"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26]"
      >
        <Save className="w-4 h-4" />
        {saving ? 'Guardando...' : 'Guardar cambios'}
      </button>
    </form>
  );
}

/* ============================================================================
   TAB 6: CONTACT MESSAGES + SNAPSHOT BACKUP EXPORT
   ============================================================================ */
function MessagesAndBackupTab({
  snapshot,
  refresh,
  notify,
}: {
  snapshot: ReturnType<typeof useSiteData>['snapshot'];
  refresh: () => Promise<void>;
  notify: (t: 'ok' | 'err', m: string) => void;
}) {
  const [messages, setMessages] = useState<ContactMessage[]>([]);

  useEffect(() => {
    fetchContactMessages()
      .then(setMessages)
      .catch(() => setMessages([]));
  }, []);

  function downloadBackup() {
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `published-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('ok', 'Respaldo JSON descargado ✔');
  }

  async function resetLocal() {
    clearLocalOverride();
    await refresh();
    notify('ok', 'Datos locales restablecidos al snapshot publicado.');
  }

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
        <h2 className="text-lg font-bold text-slate-950">Copia de seguridad (Backup manual)</h2>
        <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
          Descargá en tu computadora un respaldo completo (presupuestos cargados, autoridades,
          proyectos y textos) en un solo archivo <code className="font-mono">.json</code>, ya que el
          plan gratuito de Supabase no hace copias de seguridad automáticas.
        </p>
        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={downloadBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
          >
            <Download className="w-4 h-4" />
            Descargar respaldo (published-snapshot.json)
          </button>
          {!isSupabaseConfigured && (
            <button
              type="button"
              onClick={() => void resetLocal()}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Restablecer prueba local
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <h2 className="text-lg font-bold text-slate-950">
          Mensajes recibidos desde Contacto ({messages.length})
        </h2>
        {messages.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay mensajes recibidos.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {messages.map((m) => (
              <div key={m.id} className="py-4 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <strong className="text-sm text-slate-900">
                    {m.name} ({m.locality})
                  </strong>
                  <span className="text-slate-400">
                    {new Date(m.createdAt).toLocaleString('es-AR')}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {m.email} {m.phone ? `· ${m.phone}` : ''}
                </p>
                <p className="text-sm text-slate-700 pt-1">{m.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
