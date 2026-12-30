import { useState } from 'react';
import { ChevronDown, ChevronRight, Info } from 'lucide-react';
import type { ParsedBudgetYear, QuarterlyExecution } from '../../types/budget';
import { buildMainTaxes, buildTaxServiceComparisons } from '../../lib/rafam/analytics';
import { formatArsMillions, formatPct } from '../../lib/format';

interface Props {
  budget: ParsedBudgetYear;
  latestExec: QuarterlyExecution | null;
}

export function Block2Resources({ budget, latestExec }: Props) {
  const [expandedTax, setExpandedTax] = useState<string | null>(null);
  const taxes = buildMainTaxes(budget, latestExec);
  const comparisons = buildTaxServiceComparisons(budget, latestExec);

  const provincialBudget = budget.proceedence
    .filter((p) => p.origin === 'provincial')
    .reduce((s, p) => s + p.budgeted, 0);
  const municipalBudget = budget.proceedence
    .filter((p) => p.origin === 'municipal')
    .reduce((s, p) => s + p.budgeted, 0);
  const nationalBudget = budget.proceedence
    .filter((p) => p.origin === 'nacional')
    .reduce((s, p) => s + p.budgeted, 0);
  const totalProc = provincialBudget + municipalBudget + nationalBudget || budget.totalApproved;
  const provShare = totalProc > 0 ? (provincialBudget / totalProc) * 100 : 0;
  const muniShare = totalProc > 0 ? (municipalBudget / totalProc) * 100 : 0;
  const natShare = totalProc > 0 ? (nationalBudget / totalProc) * 100 : 0;

  const provCollected = latestExec?.proceedenceCollected.provincialCollected ?? null;
  const muniCollected = latestExec?.proceedenceCollected.municipalCollected ?? null;
  const natCollected = latestExec?.proceedenceCollected.nationalCollected ?? null;
  const hasNational = nationalBudget > 0 || (natCollected !== null && natCollected > 0);

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#C8102E]">
            Bloque 2
          </span>
          <h2 className="text-2xl font-bold text-slate-950">
            Recursos, tasas y gastos asociados
          </h2>
        </div>
        <span className="text-xs text-slate-500">
          Fuente: Cálculo de Recursos por Procedencia y Rubro + Ejecución de Recursos
        </span>
      </div>

      {/* Procedencia: Provincia vs Propios */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              ¿De dónde viene la plata? (Origen Provincial vs. Recursos Propios)
            </h3>
            <p className="text-xs text-slate-500">
              Clasificación por procedencia del recurso (sin mezclar con fuente de financiamiento)
            </p>
          </div>
          {latestExec && (
            <span className="text-xs font-medium text-slate-600">
              Recaudado al {latestExec.periodEnd}
            </span>
          )}
        </div>

        {/* Stacked percentage bar */}
        <div className="w-full h-5 rounded-full overflow-hidden flex bg-slate-100">
          <div
            className="bg-slate-800 h-full flex items-center justify-center text-[11px] font-bold text-white"
            style={{ width: `${provShare}%` }}
            title={`Origen Provincial: ${formatPct(provShare)}`}
          >
            {provShare >= 15 ? `Provincia ${formatPct(provShare)}` : ''}
          </div>
          <div
            className="bg-[#C8102E] h-full flex items-center justify-center text-[11px] font-bold text-white"
            style={{ width: `${muniShare}%` }}
            title={`Origen Municipal: ${formatPct(muniShare)}`}
          >
            {muniShare >= 12 ? `Propios ${formatPct(muniShare)}` : ''}
          </div>
          {hasNational && (
            <div
              className="bg-sky-700 h-full flex items-center justify-center text-[11px] font-bold text-white"
              style={{ width: `${natShare}%` }}
              title={`Origen Nacional: ${formatPct(natShare)}`}
            >
              {natShare >= 10 ? `Nación ${formatPct(natShare)}` : ''}
            </div>
          )}
        </div>

        <div className={`grid grid-cols-1 ${hasNational ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-4`}>
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Origen Provincial (Coparticipación y fondos)
              </span>
              <span className="text-xs font-bold text-slate-900">{formatPct(provShare)}</span>
            </div>
            <p className="text-lg font-extrabold text-slate-950 tabular-nums">
              Presupuestado: {formatArsMillions(provincialBudget)}
            </p>
            {provCollected !== null ? (
              <p className="text-xs text-slate-600 tabular-nums">
                Ingresado al corte:{' '}
                <strong className="text-emerald-700">{formatArsMillions(provCollected)}</strong> (
                {formatPct(provincialBudget > 0 ? (provCollected / provincialBudget) * 100 : 0)})
              </p>
            ) : (
              <p className="text-xs text-slate-500">Sin datos de ejecución publicados aún</p>
            )}
          </div>

          <div className="rounded-xl bg-red-50/50 border border-red-200/70 p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#C8102E]">
                Origen Municipal (Tasas, derechos y propios)
              </span>
              <span className="text-xs font-bold text-[#C8102E]">{formatPct(muniShare)}</span>
            </div>
            <p className="text-lg font-extrabold text-slate-950 tabular-nums">
              Presupuestado: {formatArsMillions(municipalBudget)}
            </p>
            {muniCollected !== null ? (
              <p className="text-xs text-slate-600 tabular-nums">
                Ingresado al corte:{' '}
                <strong className="text-emerald-700">{formatArsMillions(muniCollected)}</strong> (
                {formatPct(municipalBudget > 0 ? (muniCollected / municipalBudget) * 100 : 0)})
              </p>
            ) : (
              <p className="text-xs text-slate-500">Sin datos de ejecución publicados aún</p>
            )}
          </div>

          {hasNational && (
            <div className="rounded-xl bg-sky-50/60 border border-sky-200/80 p-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-sky-800">
                  Origen Nacional (Transferencias)
                </span>
                <span className="text-xs font-bold text-sky-900">{formatPct(natShare)}</span>
              </div>
              <p className="text-lg font-extrabold text-slate-950 tabular-nums">
                Presupuestado: {formatArsMillions(nationalBudget)}
              </p>
              {natCollected !== null ? (
                <p className="text-xs text-slate-600 tabular-nums">
                  Ingresado al corte:{' '}
                  <strong className="text-emerald-700">{formatArsMillions(natCollected)}</strong> (
                  {formatPct(nationalBudget > 0 ? (natCollected / nationalBudget) * 100 : 0)})
                </p>
              ) : (
                <p className="text-xs text-slate-500">Sin datos de ejecución publicados aún</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Taxes table (Presupuestado vs Cobrado + expandable current vs prior years) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Tasas municipales principales: Presupuestado vs. Cobrado
          </h3>
          <p className="text-xs text-slate-500">
            Tocá cualquier tasa para ver la apertura entre recaudación del ejercicio corriente y
            deudas de años anteriores.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 pr-4">Tasa</th>
                <th className="py-2.5 px-3 text-right">Presupuestado</th>
                <th className="py-2.5 px-3 text-right">Cobrado</th>
                <th className="py-2.5 pl-3 text-right w-40">% Cobro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {taxes.map((t) => {
                const isOpen = expandedTax === t.key;
                const barWidth = t.executionPct !== null ? Math.min(100, t.executionPct) : 0;
                return (
                  <tr
                    key={t.key}
                    onClick={() => setExpandedTax(isOpen ? null : t.key)}
                    className="hover:bg-slate-50/80 cursor-pointer transition-colors align-top"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                        {isOpen ? (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        {t.label}
                      </div>
                      {isOpen && (
                        <div className="mt-2 ml-5 text-xs text-slate-600 space-y-1 bg-slate-50 rounded-lg p-2.5 border border-slate-200/70">
                          <div className="flex justify-between gap-4">
                            <span>Ejercicio corriente:</span>
                            <span className="tabular-nums">
                              Presup. {formatArsMillions(t.budgetedCurrentYear)} · Cobrado{' '}
                              <strong>
                                {latestExec ? formatArsMillions(t.collectedCurrentYear) : '—'}
                              </strong>
                            </span>
                          </div>
                          <div className="flex justify-between gap-4">
                            <span>Ejercicios anteriores:</span>
                            <span className="tabular-nums">
                              Presup. {formatArsMillions(t.budgetedPriorYears)} · Cobrado{' '}
                              <strong>
                                {latestExec ? formatArsMillions(t.collectedPriorYears) : '—'}
                              </strong>
                            </span>
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-slate-700 font-medium">
                      {formatArsMillions(t.budgetedTotal)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-950">
                      {latestExec ? formatArsMillions(t.collectedTotal) : 'Sin datos'}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      {t.executionPct !== null ? (
                        <div className="space-y-1">
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              t.executionPct >= 100
                                ? 'text-emerald-700'
                                : t.executionPct >= 65
                                  ? 'text-slate-900'
                                  : 'text-amber-700'
                            }`}
                          >
                            {formatPct(t.executionPct)}
                          </span>
                          <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                t.executionPct >= 100 ? 'bg-emerald-600' : 'bg-[#C8102E]'
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recaudación de tasas y gastos asociados (4 columns + methodology notes) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Recaudación de tasas y gastos asociados
          </h3>
          <p className="text-xs text-slate-500">
            Cruza lo recaudado por cada tasa principal frente a los programas municipales
            directamente vinculados. No equivale necesariamente al costo contable integral del
            servicio.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {comparisons.map((c) => (
            <div
              key={c.key}
              className="rounded-xl border border-slate-200 p-4 flex flex-col justify-between gap-3 bg-slate-50/40"
            >
              <div className="space-y-3">
                <h4 className="font-bold text-slate-950 text-sm">{c.label}</h4>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                    <p className="text-slate-500">Presup. recaudar</p>
                    <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                      {formatArsMillions(c.budgetedRevenue)}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg p-2.5 border border-slate-200/80">
                    <p className="text-slate-500">Presup. gastar</p>
                    <p className="font-bold text-slate-900 tabular-nums mt-0.5">
                      {formatArsMillions(c.budgetedExpense)}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg p-2.5 border border-emerald-200/80">
                    <p className="text-slate-500">Recaudado real</p>
                    <p className="font-bold text-emerald-700 tabular-nums mt-0.5">
                      {c.collectedRevenue !== null ? formatArsMillions(c.collectedRevenue) : 'Sin datos'}
                    </p>
                  </div>
                  <div className="bg-white rounded-lg p-2.5 border border-red-200/80">
                    <p className="text-slate-500">Devengado real</p>
                    <p className="font-bold text-[#C8102E] tabular-nums mt-0.5">
                      {c.accruedExpense !== null ? formatArsMillions(c.accruedExpense) : 'Sin datos'}
                    </p>
                  </div>
                </div>

                <div className="text-xs flex items-center justify-between pt-1 border-t border-slate-200/70">
                  <span className="text-slate-600">Relación tasa / gasto asociado:</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {c.coverageExecutedPct !== null
                      ? `${formatPct(c.coverageExecutedPct)} (ejec.)`
                      : `${formatPct(c.coverageBudgetedPct)} (presup.)`}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-1.5 text-[11px] text-slate-500 leading-relaxed pt-2 border-t border-slate-200/70">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{c.methodologyNote}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
