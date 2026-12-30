import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import type { PublishedYearBundle, QuarterlyExecution } from '../../types/budget';
import { formatArs, formatArsMillions, formatPct } from '../../lib/format';

interface Props {
  bundle: PublishedYearBundle;
  latestExec: QuarterlyExecution | null;
}

export function Block1Overview({ bundle, latestExec }: Props) {
  const { budget, quarters } = bundle;
  const approved = budget.totalApproved;
  const current = latestExec?.totals.current ?? approved;
  const modDiff = current - approved;
  const modPct = approved > 0 ? (modDiff / approved) * 100 : 0;

  const accrued = latestExec?.totals.accrued ?? null;
  const paid = latestExec?.totals.paid ?? null;
  const execPct = accrued !== null && current > 0 ? (accrued / current) * 100 : null;

  const collected = latestExec?.resourcesTotals.collected ?? null;
  const resEstimated = latestExec?.resourcesTotals.current || approved;
  const resPct = collected !== null && resEstimated > 0 ? (collected / resEstimated) * 100 : null;

  // Build quarterly progression chart data (1T..4T)
  const quarterlyChartData = ([1, 2, 3, 4] as const).map((q) => {
    const qData = quarters[q];
    return {
      name: q === 1 ? '1° Trim.' : q === 2 ? '2° Trim. (1° Sem.)' : q === 3 ? '3° Trim.' : '4° Trim. / Cierre',
      Aprobado: Math.round(approved / 1_000_000),
      Vigente: qData ? Math.round(qData.totals.current / 1_000_000) : null,
      Devengado: qData ? Math.round(qData.totals.accrued / 1_000_000) : null,
      Recaudado: qData && qData.resourcesTotals.collected > 0 ? Math.round(qData.resourcesTotals.collected / 1_000_000) : null,
    };
  });

  const hasAnyQuarter = Object.keys(quarters).length > 0;

  // Build Form. 12 3-year evolution chart data (clearly labeling Ejecutado / Estimado / Programado)
  const f12 = budget.form12Summary;
  const form12ChartData = f12
    ? [
        {
          label: `${f12.prev2Year} (Ejecutado)`,
          monto: Math.round(f12.prev2Executed / 1_000_000),
        },
        {
          label: `${f12.prev1Year} (Estimado)`,
          monto: Math.round(f12.prev1Estimated / 1_000_000),
        },
        {
          label: `${f12.currentYear} (Programado)`,
          monto: Math.round(f12.currentProgrammed / 1_000_000),
        },
      ]
    : [];

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#C8102E]">
            Bloque 1
          </span>
          <h2 className="text-2xl font-bold text-slate-950">
            Presupuesto total y evolución de la ejecución
          </h2>
        </div>
        <span className="text-xs text-slate-500">
          Fuente: Presupuesto de Gastos RAFAM, Form. 12 y Ejecución Trimestral
        </span>
      </div>

      {/* 4 Main KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Inicial -> Vigente */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Presupuesto inicial {budget.year}
          </p>
          <p className="text-2xl font-extrabold text-slate-950 tabular-nums">
            {formatArsMillions(approved)}
          </p>
          <p className="text-[11px] text-slate-500 tabular-nums">{formatArs(approved)}</p>
          {latestExec ? (
            <div className="pt-2 border-t border-slate-100 text-xs flex items-center justify-between">
              <span className="text-slate-600">Crédito vigente:</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatArsMillions(current)}{' '}
                <span className={modDiff >= 0 ? 'text-amber-700' : 'text-emerald-700'}>
                  ({modDiff >= 0 ? '+' : ''}
                  {formatPct(modPct)})
                </span>
              </span>
            </div>
          ) : (
            <p className="pt-2 border-t border-slate-100 text-xs text-slate-500">
              Sin modificaciones registradas aún
            </p>
          )}
        </div>

        {/* Card 2: Ejecutado (Devengado) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Gasto ejecutado (Devengado)
          </p>
          {latestExec && accrued !== null ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-extrabold text-[#C8102E] tabular-nums">
                  {formatArsMillions(accrued)}
                </p>
                <span className="text-sm font-bold text-[#C8102E] tabular-nums">
                  {formatPct(execPct)}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-[#C8102E] rounded-full transition-all"
                  style={{ width: `${Math.min(100, execPct ?? 0)}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Sobre crédito vigente · al {latestExec.periodEnd}
              </p>
            </>
          ) : (
            <div className="pt-2 text-sm font-medium text-slate-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-slate-400 shrink-0" />
              Sin datos de ejecución publicados aún
            </div>
          )}
        </div>

        {/* Card 3: Recursos recaudados */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Recursos recaudados (Percibido)
          </p>
          {latestExec && collected !== null && collected > 0 ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-extrabold text-emerald-700 tabular-nums">
                  {formatArsMillions(collected)}
                </p>
                <span className="text-sm font-bold text-emerald-700 tabular-nums">
                  {formatPct(resPct)}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all"
                  style={{ width: `${Math.min(100, resPct ?? 0)}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Sobre recurso vigente ({formatArsMillions(resEstimated)})
              </p>
            </>
          ) : (
            <div className="pt-2 text-sm font-medium text-slate-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-slate-400 shrink-0" />
              Sin datos de recaudación publicados aún
            </div>
          )}
        </div>

        {/* Card 4: Deuda Flotante oficial (Stock de Deuda) + Pagado, Devengado pend. y Consolidada */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Deuda flotante oficial (corto plazo)
          </p>
          {latestExec && paid !== null ? (
            <>
              {latestExec.debt.floatingDebtOfficial !== null ? (
                <p className="text-2xl font-extrabold text-amber-700 tabular-nums">
                  {formatArsMillions(latestExec.debt.floatingDebtOfficial)}
                </p>
              ) : (
                <p className="text-sm font-semibold text-slate-500 pt-1">
                  Sin datos oficiales de Stock de Deuda
                </p>
              )}
              <div className="space-y-1 pt-1.5 border-t border-slate-100 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Devengado pend. pago:</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatArsMillions(latestExec.totals.unpaidAccrued)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Pagado acumulado:</span>
                  <span className="font-medium text-slate-700 tabular-nums">
                    {formatArsMillions(paid)}
                  </span>
                </div>
                {latestExec.debt.consolidatedTotal !== null && (
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-500">Deuda consolidada (largo plazo):</span>
                    <span className="font-medium text-slate-700 tabular-nums">
                      {formatArsMillions(latestExec.debt.consolidatedTotal)}
                    </span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="pt-2 text-sm font-medium text-slate-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-slate-400 shrink-0" />
              Sin datos de deuda publicados aún
            </div>
          )}
        </div>
      </div>

      {/* Charts row: Quarterly Progression + Form 12 3-year */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Avance trimestral acumulado {budget.year}
              </h3>
              <p className="text-xs text-slate-500">
                En millones de pesos · Compara Aprobado, Vigente, Devengado y Recaudado
              </p>
            </div>
          </div>

          {hasAnyQuarter ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={quarterlyChartData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k M`}
                  />
                  <Tooltip
                    formatter={(val: unknown) =>
                      typeof val === 'number'
                        ? [`$${val.toLocaleString('es-AR')} M`, '']
                        : ['Sin publicar', '']
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="Aprobado" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Vigente" fill="#64748b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Devengado" fill="#c8102e" radius={[4, 4, 0, 0]} />
                  <Line
                    type="monotone"
                    dataKey="Recaudado"
                    stroke="#059669"
                    strokeWidth={2.5}
                    dot={{ r: 4 }}
                    connectNulls
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex flex-col items-center justify-center text-center bg-slate-50 rounded-xl border border-dashed border-slate-200 p-6">
              <Info className="w-6 h-6 text-slate-400 mb-2" />
              <p className="text-sm font-medium text-slate-700">
                Todavía no hay informes trimestrales cargados para {budget.year}.
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                Cuando el municipio publique el 1° Trimestre en carlostejedor.gob.ar/balances/, el
                gráfico progresivo se completará automáticamente.
              </p>
            </div>
          )}
        </div>

        {/* Form. 12 3-year evolution */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Evolución trianual del presupuesto (Form. 12)
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Valores nominales en millones · Distingue Ejecutado, Estimado y Programado
            </p>

            {form12ChartData.length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={form12ChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k M`}
                    />
                    <Tooltip
                      formatter={(val: unknown) =>
                        typeof val === 'number' ? [`$${val.toLocaleString('es-AR')} M`, 'Total'] : ''
                      }
                    />
                    <Bar dataKey="monto" name="Total anual" fill="#1e293b" radius={[6, 6, 0, 0]} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-slate-500 py-10 text-center">
                Formulario 12 no incluido en el ZIP cargado.
              </p>
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2 text-[11px] text-slate-500">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              Serie oficial incluida en el Formulario 12 del ZIP anual (sin necesidad de cargar
              ejercicios anteriores).
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
