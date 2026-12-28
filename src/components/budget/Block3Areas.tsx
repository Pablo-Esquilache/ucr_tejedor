import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, Info } from 'lucide-react';
import type { AreaBudget, ParsedBudgetYear, QuarterlyExecution } from '../../types/budget';
import { buildAreasWithExecution } from '../../lib/rafam/analytics';
import { formatArsMillions, formatPct } from '../../lib/format';
import { norm } from '../../lib/rafam/pdfText';

interface Props {
  budget: ParsedBudgetYear;
  latestExec: QuarterlyExecution | null;
}

function isAdminActivity(name: string): boolean {
  const n = norm(name);
  return n.includes('control y gestion administrativa') || n.includes('conduccion y gestion');
}

function formatActivityLabel(name: string): string {
  if (norm(name) === 'control y gestion administrativa') {
    return 'Administración del área (sueldos y gastos generales)';
  }
  return name;
}

export function Block3Areas({ budget, latestExec }: Props) {
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [showSymbolicMap, setShowSymbolicMap] = useState<Record<string, boolean>>({});
  const areas = buildAreasWithExecution(budget, latestExec);

  const toggleSymbolic = (key: string) =>
    setShowSymbolicMap((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#C8102E]">
            Bloque 3
          </span>
          <h2 className="text-2xl font-bold text-slate-950">Gasto por área municipal</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Las {areas.length} áreas oficiales del presupuesto. Tocá cualquier área para desplegar
            sus programas, actividades y principales rubros de gasto.
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold self-start sm:self-auto">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Suma de las {areas.length} áreas = Total del presupuesto ✔
        </div>
      </div>

      <div className="space-y-3">
        {areas.map((area) => (
          <AreaAccordionRow
            key={area.jurisdictionCode}
            area={area}
            hasExec={Boolean(latestExec)}
            isOpen={expandedCode === area.jurisdictionCode}
            onToggle={() =>
              setExpandedCode((prev) =>
                prev === area.jurisdictionCode ? null : area.jurisdictionCode,
              )
            }
            showSymbolic={Boolean(showSymbolicMap[area.jurisdictionCode])}
            onToggleSymbolic={() => toggleSymbolic(area.jurisdictionCode)}
          />
        ))}
      </div>
    </section>
  );
}

function AreaAccordionRow({
  area,
  hasExec,
  isOpen,
  onToggle,
  showSymbolic,
  onToggleSymbolic,
}: {
  area: AreaBudget;
  hasExec: boolean;
  isOpen: boolean;
  onToggle: () => void;
  showSymbolic: boolean;
  onToggleSymbolic: () => void;
}) {
  const denom = area.current && area.current > 0 ? area.current : area.approved;
  const execPct = hasExec && area.accrued !== undefined && denom > 0 ? (area.accrued / denom) * 100 : null;
  const isHealth = area.jurisdictionCode === '1110108000' || norm(area.displayName).includes('salud');
  const isSportsCulture =
    area.jurisdictionCode === '1110109000' || norm(area.displayName).includes('cultura');

  // Sort programs: main operational programs first, Conducción / Administración last
  const sortedPrograms = [...area.programs].sort((a, b) => {
    const aAdmin = isAdminActivity(a.name) ? 1 : 0;
    const bAdmin = isAdminActivity(b.name) ? 1 : 0;
    if (aAdmin !== bAdmin) return aAdmin - bAdmin;
    return b.approved - a.approved;
  });

  // Collect symbolic activities (<= $1.000) across the area
  const symbolicActivities = area.programs.flatMap((p) =>
    p.activities.filter((act) => act.isSymbolic).map((act) => ({ progName: p.name, ...act })),
  );

  // Detect Salud Mental activity dynamically inside Salud (works across 2026, 2027, etc.)
  const mentalHealthAct = isHealth
    ? area.programs
        .flatMap((p) => p.activities.map((a) => ({ progName: p.name, ...a })))
        .find((a) => norm(a.name).includes('salud mental'))
    : undefined;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full p-4 sm:p-5 text-left hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="mt-0.5 sm:mt-0 text-slate-400">
            {isOpen ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-950">{area.displayName}</h3>
              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold tabular-nums">
                {formatPct(area.sharePct)} del total
              </span>
            </div>
            <p className="text-[11px] text-slate-400 font-mono mt-0.5">
              Código RAFAM {area.jurisdictionCode}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 sm:gap-6 pl-8 sm:pl-0">
          <div className="text-left sm:text-right">
            <p className="text-[11px] text-slate-500">Presupuestado</p>
            <p className="text-sm font-bold text-slate-900 tabular-nums">
              {formatArsMillions(area.approved)}
            </p>
          </div>
          {hasExec && (
            <div className="text-left sm:text-right">
              <p className="text-[11px] text-slate-500">Ejecutado (Dev.)</p>
              <p className="text-sm font-bold text-[#C8102E] tabular-nums">
                {formatArsMillions(area.accrued)}
              </p>
            </div>
          )}
          <div className="w-28">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-500">Avance</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {execPct !== null ? formatPct(execPct) : '—'}
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#C8102E] rounded-full"
                style={{ width: `${Math.min(100, execPct ?? area.sharePct)}%` }}
              />
            </div>
          </div>
        </div>
      </button>

      {isOpen && (
        <div className="border-t border-slate-200 bg-slate-50/60 p-4 sm:p-6 space-y-6">
          {/* Special callout for Salud Mental inside Salud */}
          {mentalHealthAct && (
            <div className="rounded-xl bg-white border border-red-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#C8102E]">
                  Destacado · Salud Mental ({mentalHealthAct.code})
                </span>
                <p className="text-sm font-semibold text-slate-900 mt-0.5">
                  {mentalHealthAct.name} — dentro de {mentalHealthAct.progName}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                  <Info className="w-3.5 h-3.5 shrink-0" />
                  Refleja la partida específica imputada a esta actividad; personal compartido del
                  hospital figura en Administración del Hospital.
                </p>
              </div>
              <div className="flex items-center gap-4 shrink-0 text-sm tabular-nums">
                <div>
                  <span className="block text-[11px] text-slate-500">Presupuestado</span>
                  <strong>{formatArsMillions(mentalHealthAct.approved)}</strong>
                </div>
                {hasExec && (
                  <div>
                    <span className="block text-[11px] text-slate-500">Devengado</span>
                    <strong className="text-[#C8102E]">
                      {formatArsMillions(mentalHealthAct.accrued ?? 0)}
                    </strong>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 1. Programs & Activities */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Programas y actividades del área
            </h4>
            <div className="space-y-3">
              {sortedPrograms.map((prog) => {
                const realActs = prog.activities
                  .filter((act) => !act.isSymbolic && act.approved > 0)
                  .sort((a, b) => {
                    const aAdm = isAdminActivity(a.name) ? 1 : 0;
                    const bAdm = isAdminActivity(b.name) ? 1 : 0;
                    if (aAdm !== bAdm) return aAdm - bAdm;
                    return b.approved - a.approved;
                  });

                const pDenom = prog.current && prog.current > 0 ? prog.current : prog.approved;
                const pPct =
                  hasExec && prog.accrued !== undefined && pDenom > 0
                    ? (prog.accrued / pDenom) * 100
                    : null;

                // Optional locality chips inside Cultura / Deporte (ONLY localities with real budget > $1.000)
                const localityActs = isSportsCulture
                  ? realActs.filter((a) => {
                      const na = norm(a.name);
                      return (
                        na.includes('tejedor') ||
                        na.includes('sere') ||
                        na.includes('timote') ||
                        na.includes('curaru')
                      );
                    })
                  : [];

                return (
                  <div
                    key={prog.code}
                    className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-mono text-slate-400 mr-2">Prog. {prog.code}</span>
                        <span className="font-bold text-slate-900 text-sm">{prog.name}</span>
                      </div>
                      <div className="flex items-center gap-4 text-xs tabular-nums">
                        <span className="text-slate-600">
                          Presup.: <strong className="text-slate-900">{formatArsMillions(prog.approved)}</strong>
                        </span>
                        {hasExec && (
                          <span className="text-slate-600">
                            Dev.:{' '}
                            <strong className="text-[#C8102E]">
                              {formatArsMillions(prog.accrued ?? 0)}
                            </strong>{' '}
                            ({formatPct(pPct)})
                          </span>
                        )}
                      </div>
                    </div>

                    {localityActs.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {localityActs.map((la) => (
                          <span
                            key={la.code}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50/70 border border-red-200/60 text-[11px] text-slate-800"
                          >
                            <span className="font-semibold">{la.name}:</span>
                            <span className="tabular-nums font-bold">
                              {formatArsMillions(la.approved)}
                            </span>
                          </span>
                        ))}
                      </div>
                    )}

                    {realActs.length > 1 && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
                        {realActs.map((act) => {
                          const aDenom = act.current && act.current > 0 ? act.current : act.approved;
                          const aPct =
                            hasExec && act.accrued !== undefined && aDenom > 0
                              ? (act.accrued / aDenom) * 100
                              : null;
                          return (
                            <div
                              key={act.code}
                              className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <span className="text-slate-700">
                                <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                                  {act.code}
                                </span>
                                {formatActivityLabel(act.name)}
                              </span>
                              <span className="tabular-nums text-slate-700">
                                {formatArsMillions(act.approved)}
                                {hasExec && (
                                  <span className="ml-2 text-[#C8102E] font-semibold">
                                    · Dev. {formatArsMillions(act.accrued ?? 0)} ({formatPct(aPct)})
                                  </span>
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Breakdown by Inciso (En qué rubros gasta esta área) */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              ¿En qué rubros principales gasta esta área? (Incisos RAFAM)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {area.byInciso.map((inc) => {
                const iDenom = inc.current && inc.current > 0 ? inc.current : inc.approved;
                const iPct =
                  hasExec && inc.accrued !== undefined && iDenom > 0
                    ? (inc.accrued / iDenom) * 100
                    : null;
                return (
                  <div
                    key={inc.code}
                    className="bg-white rounded-xl border border-slate-200/80 p-3.5 text-xs space-y-1"
                  >
                    <p className="font-bold text-slate-900">{inc.citizenName}</p>
                    <p className="text-[11px] text-slate-400">
                      Inciso {inc.code} · {inc.rafamName}
                    </p>
                    <div className="pt-1.5 flex items-baseline justify-between tabular-nums">
                      <span className="text-slate-700">
                        Presup.: <strong>{formatArsMillions(inc.approved)}</strong>
                      </span>
                      {hasExec && (
                        <span className="text-[#C8102E] font-bold">
                          {formatArsMillions(inc.accrued ?? 0)} ({formatPct(iPct)})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Collapsed symbolic items ($100 / $1.000) */}
          {symbolicActivities.length > 0 && (
            <div className="pt-2 border-t border-slate-200/80">
              <button
                type="button"
                onClick={onToggleSymbolic}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1"
              >
                {showSymbolic ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                )}
                Partidas sin asignación efectiva ($100 / $1.000): {symbolicActivities.length}
              </button>
              {showSymbolic && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {symbolicActivities.map((s) => (
                    <span
                      key={s.code}
                      className="px-2 py-0.5 rounded bg-slate-200/70 text-[11px] text-slate-600"
                    >
                      {s.name} (${s.approved.toLocaleString('es-AR')})
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
