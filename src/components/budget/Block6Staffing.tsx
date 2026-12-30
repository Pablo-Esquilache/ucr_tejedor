import { Info, Users } from 'lucide-react';
import type { ParsedBudgetYear, QuarterlyExecution } from '../../types/budget';
import { buildStaffingWithExecution } from '../../lib/rafam/analytics';
import { formatArsMillions, formatPct } from '../../lib/format';

interface Props {
  budget: ParsedBudgetYear;
  latestExec: QuarterlyExecution | null;
}

export function Block6Staffing({ budget, latestExec }: Props) {
  const s = buildStaffingWithExecution(budget, latestExec);
  const denom = s.totalPersonnelCurrentInciso1 || s.totalPersonnelBudgetInciso1;
  const execPct =
    s.totalPersonnelAccruedInciso1 !== null && denom > 0
      ? (s.totalPersonnelAccruedInciso1 / denom) * 100
      : null;

  const extraShare =
    s.totalPersonnelBudgetInciso1 > 0
      ? (s.extraordinaryServicesBudget / s.totalPersonnelBudgetInciso1) * 100
      : 0;

  return (
    <section className="space-y-5">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-[#C8102E]">
          Bloque 6
        </span>
        <h2 className="text-2xl font-bold text-slate-950">Personal municipal</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Gasto salarial total (Inciso 1) y distribución de cargos de planta (Formulario 6).
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Presupuesto Personal (Inciso 1)
          </p>
          <p className="text-2xl font-extrabold text-slate-950 tabular-nums">
            {formatArsMillions(s.totalPersonnelBudgetInciso1)}
          </p>
          <p className="text-xs text-slate-600">
            Representa <strong>{formatPct(s.shareOfTotalBudgetPct)}</strong> del presupuesto total
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Ejecutado en Personal
          </p>
          {s.totalPersonnelAccruedInciso1 !== null ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-extrabold text-[#C8102E] tabular-nums">
                  {formatArsMillions(s.totalPersonnelAccruedInciso1)}
                </p>
                <span className="text-xs font-bold text-[#C8102E] tabular-nums">
                  {formatPct(execPct)}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden mt-1">
                <div
                  className="h-full bg-[#C8102E] rounded-full"
                  style={{ width: `${Math.min(100, execPct ?? 0)}%` }}
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500 pt-1">Sin datos publicados aún</p>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Servicios extraordinarios (1.3)
          </p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatArsMillions(s.extraordinaryServicesBudget)}
          </p>
          <p className="text-xs text-slate-600 tabular-nums">
            {formatPct(extraShare)} del gasto en personal
            {s.extraordinaryServicesAccrued !== null
              ? ` · Dev. ${formatArsMillions(s.extraordinaryServicesAccrued)}`
              : ''}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Cargos de planta (Form. 6)
          </p>
          <p className="text-2xl font-extrabold text-slate-950 tabular-nums flex items-center gap-2">
            <Users className="w-5 h-5 text-[#C8102E]" />
            {s.totalPositions.toLocaleString('es-AR')}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            Costo básico anual Form. 6: {formatArsMillions(s.baseAnnualCostForm6)}
          </p>
        </div>
      </div>

      {/* Salvedad explícita: Servicios técnicos y profesionales (Inciso 3.4) */}
      <div className="bg-amber-50/70 rounded-2xl border border-amber-200/90 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-900">
            <Info className="w-4 h-4 shrink-0" />
            Salvedad importante: Servicios técnicos y profesionales (Inciso 3.4)
          </div>
          <p className="text-xs text-amber-950/90 leading-relaxed max-w-3xl">
            El Inciso 1 (<strong>Gastos en personal</strong>) incluye únicamente planta permanente,
            temporarios/mensualizados, horas extras y aportes patronales. <strong>No incluye</strong>{' '}
            a los profesionales y técnicos contratados mediante facturación u honorarios (por
            ejemplo médicos de guardia/especialistas y asesorías), que RAFAM imputa aparte dentro
            del Inciso 3 (<em>Servicios no personales — Partida 3.4</em>).
          </p>
        </div>

        {s.professionalServicesBudget && s.professionalServicesBudget > 0 ? (
          <div className="flex items-center gap-5 shrink-0 bg-white rounded-xl border border-amber-200 px-4 py-3 text-xs tabular-nums">
            <div>
              <span className="block text-slate-500">Presupuestado (3.4)</span>
              <strong className="text-base text-slate-950">
                {formatArsMillions(s.professionalServicesBudget)}
              </strong>
              <span className="block text-[11px] text-slate-500">
                {formatPct((s.professionalServicesBudget / budget.totalApproved) * 100)} del total
              </span>
            </div>
            {s.professionalServicesAccrued !== null &&
              s.professionalServicesAccrued !== undefined && (
                <div className="pl-4 border-l border-amber-200">
                  <span className="block text-slate-500">Devengado (3.4)</span>
                  <strong className="text-base text-[#C8102E]">
                    {formatArsMillions(s.professionalServicesAccrued)}
                  </strong>
                  <span className="block text-[11px] font-semibold text-[#C8102E]">
                    {formatPct(
                      s.professionalServicesBudget > 0
                        ? (s.professionalServicesAccrued / s.professionalServicesBudget) * 100
                        : 0,
                    )}{' '}
                    del presup.
                  </span>
                </div>
              )}
          </div>
        ) : null}
      </div>

      {/* Cargos por Secretaría */}
      {s.byArea.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <h3 className="text-base font-bold text-slate-900">
            Distribución de cargos de planta por Secretaría (Formulario 6)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[...s.byArea]
              .sort((a, b) => b.positions - a.positions)
              .map((row) => (
                <div
                  key={row.jurisdictionName}
                  className="rounded-xl border border-slate-200/80 p-3.5 flex items-center justify-between gap-3 bg-slate-50/50"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {row.jurisdictionName}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Básico anual: {formatArsMillions(row.baseAnnualCost)}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold tabular-nums shrink-0">
                    {row.positions} cargos
                  </span>
                </div>
              ))}
          </div>

          <div className="flex items-start gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              <strong>Aclaración contable:</strong> el Formulario 6 detalla la planta de cargos y su
              sueldo básico anual, mientras que el Inciso 1 (Gastos en personal) refleja el gasto
              salarial total incluyendo horas extras/servicios extraordinarios, personal temporario,
              antigüedad, bonificaciones y aportes patronales.
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
