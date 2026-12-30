import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Info } from 'lucide-react';
import type {
  ActivityBudget,
  AreaBudget,
  ParsedBudgetYear,
  ProgramBudget,
  QuarterlyExecution,
} from '../../types/budget';
import { buildAreasWithExecution } from '../../lib/rafam/analytics';
import { formatArsMillions, formatPct } from '../../lib/format';
import { norm } from '../../lib/rafam/pdfText';
import { round2 } from '../../lib/rafam/budgetParser';

interface Props {
  budget: ParsedBudgetYear;
  latestExec: QuarterlyExecution | null;
}

interface DisplayActivityRow {
  key: string;
  code?: string;
  label: string;
  approved: number;
  current?: number;
  accrued?: number;
  isAdmin?: boolean;
  isHighlight?: boolean;
  orderHint?: number;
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

function isEffectivelySymbolic(act: ActivityBudget): boolean {
  return (
    act.isSymbolic &&
    !(act.current && act.current > 1000) &&
    !(act.accrued && act.accrued > 0)
  );
}

/**
 * Group leaf activities cleanly per area & program while preserving 100% centavo-exact totals.
 * Works dynamically across budget exercises (2026, 2027, 2028+) by matching normalized names/codes.
 */
function buildGroupedActivityRows(
  areaCode: string,
  prog: ProgramBudget,
  hasExec: boolean,
): DisplayActivityRow[] | null {
  const realActs = prog.activities.filter(
    (act) => !isEffectivelySymbolic(act) && (act.approved > 0 || (act.accrued ?? 0) > 0),
  );

  // Areas/programs that stay fully collapsed at program level (no sub-activity list):
  // - Concejo Deliberante (1110200000): unified single block
  // - Seguridad (1110107000): unified Conducción y Gestión + unified Policía Comunal
  // - Desarrollo Humano (1110105000): Conducción (01) and Promoción y Desarrollo Social (61) unified
  // - Obras Públicas (1110104000): Ejecución de Proyecto de Inversión (51) unified
  if (areaCode === '1110200000') return null;
  if (areaCode === '1110107000') return null;
  if (areaCode === '1110105000' && (prog.code === '01' || prog.code === '61')) return null;
  if (areaCode === '1110104000' && prog.code === '51') return null;

  if (realActs.length <= 1) return null;

  const bucketed = (classifier: (act: ActivityBudget) => {
    key: string;
    label: string;
    isAdmin?: boolean;
    isHighlight?: boolean;
    orderHint: number;
    keepCode?: boolean;
  }): DisplayActivityRow[] => {
    const map = new Map<string, DisplayActivityRow>();
    for (const act of realActs) {
      const info = classifier(act);
      const existing = map.get(info.key);
      if (existing) {
        existing.approved = round2(existing.approved + act.approved);
        if (hasExec) {
          existing.current = round2((existing.current ?? 0) + (act.current ?? act.approved));
          existing.accrued = round2((existing.accrued ?? 0) + (act.accrued ?? 0));
        }
      } else {
        map.set(info.key, {
          key: info.key,
          code: info.keepCode ? act.code : undefined,
          label: info.label,
          approved: round2(act.approved),
          current: hasExec ? round2(act.current ?? act.approved) : undefined,
          accrued: hasExec ? round2(act.accrued ?? 0) : undefined,
          isAdmin: info.isAdmin,
          isHighlight: info.isHighlight,
          orderHint: info.orderHint,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => (a.orderHint ?? 50) - (b.orderHint ?? 50) || b.approved - a.approved,
    );
  };

  // Conducción Superior (1110101000): group the 3 Presupuestos Participativos into one row
  if (areaCode === '1110101000') {
    return bucketed((act) => {
      const na = norm(act.name);
      if (na.includes('presupuesto participativo')) {
        return {
          key: 'presupuestos_participativos',
          label: 'Presupuestos Participativos (Seré, Timote y Curarú)',
          orderHint: 15,
        };
      }
      if (isAdminActivity(act.name)) {
        return {
          key: act.code,
          label: formatActivityLabel(act.name),
          isAdmin: true,
          orderHint: 90,
          keepCode: true,
        };
      }
      return { key: act.code, label: act.name, orderHint: 25, keepCode: true };
    });
  }

  // Secretaría de Gobierno (1110102000): in Conducción y Gestión (01), group the 3 Delegaciones
  if (areaCode === '1110102000' && prog.code === '01') {
    return bucketed((act) => {
      const na = norm(act.name);
      if (na.includes('delegacion de') || (na.includes('administracion') && na.includes('delegacion'))) {
        return {
          key: 'admin_delegaciones',
          label: 'Administración de Delegaciones (Seré, Timote y Curarú)',
          orderHint: 15,
        };
      }
      if (isAdminActivity(act.name)) {
        return {
          key: act.code,
          label: formatActivityLabel(act.name),
          isAdmin: true,
          orderHint: 90,
          keepCode: true,
        };
      }
      return { key: act.code, label: act.name, orderHint: 25, keepCode: true };
    });
  }

  // Obras y Servicios Públicos (1110104000): unify items repeated across localidades
  if (areaCode === '1110104000') {
    if (prog.code === '01') {
      return bucketed((act) => {
        const na = norm(act.name);
        if (na.includes('edificios publicos')) {
          return {
            key: 'edificios_publicos',
            label: 'Edificios Públicos (todas las localidades)',
            orderHint: 10,
          };
        }
        if (na.includes('bloquera')) {
          return {
            key: 'bloqueras',
            label: 'Bloqueras Municipales',
            orderHint: 20,
          };
        }
        if (isAdminActivity(act.name)) {
          return {
            key: act.code,
            label: formatActivityLabel(act.name),
            isAdmin: true,
            orderHint: 90,
            keepCode: true,
          };
        }
        return { key: act.code, label: act.name, orderHint: 30, keepCode: true };
      });
    }
    if (prog.code === '52') {
      return bucketed((act) => {
        const na = norm(act.name);
        if (
          na.includes('servicios urbanos de') ||
          na.includes('colonia sere') ||
          na.includes('timote') ||
          na.includes('curaru')
        ) {
          return {
            key: 'servicios_urbanos_localidades',
            label: 'Servicios Urbanos en Localidades (Seré, Timote y Curarú)',
            orderHint: 20,
          };
        }
        if (isAdminActivity(act.name)) {
          return {
            key: act.code,
            label: formatActivityLabel(act.name),
            isAdmin: true,
            orderHint: 90,
            keepCode: true,
          };
        }
        return { key: act.code, label: act.name, orderHint: 10, keepCode: true };
      });
    }
  }

  // Salud (1110108000): clean grouped view for Garré, Resano, and Atención de la Salud
  if (areaCode === '1110108000') {
    const np = norm(prog.name);
    // Atención de la Salud (16): Unidades Sanitarias (all grouped) + Hogar San José + CAPS
    if (prog.code === '16' || np.includes('atencion de la salud')) {
      return bucketed((act) => {
        const na = norm(act.name);
        if (na.includes('hogar') && na.includes('san jose')) {
          return { key: 'hogar_san_jose', label: 'Hogar de Ancianos San José', orderHint: 10, keepCode: true };
        }
        if (na.includes('atencion primaria') || na.includes('caps')) {
          return {
            key: 'caps',
            label: 'Centro de Atención Primaria de la Salud (CAPS)',
            orderHint: 20,
            keepCode: true,
          };
        }
        if (na.includes('unidad sanitaria') || na.includes('posta sanitaria')) {
          return {
            key: 'unidades_sanitarias',
            label: 'Unidades Sanitarias (todas las localidades)',
            orderHint: 30,
          };
        }
        if (isAdminActivity(act.name)) {
          return {
            key: act.code,
            label: formatActivityLabel(act.name),
            isAdmin: true,
            orderHint: 90,
            keepCode: true,
          };
        }
        return { key: act.code, label: act.name, orderHint: 40, keepCode: true };
      });
    }

    // Hospital Garré (17) and Hospital Resano (18):
    // Group clinical services into "Servicios médicos y asistenciales", keep Salud Mental,
    // Mantenimiento, Estadística y facturación, and Administración del área y sueldos.
    if (prog.code === '17' || prog.code === '18' || np.includes('garre') || np.includes('resano')) {
      return bucketed((act) => {
        const na = norm(act.name);
        if (na.includes('salud mental')) {
          return {
            key: 'salud_mental',
            label: 'Servicio de Salud Mental',
            isHighlight: true,
            orderHint: 15,
            keepCode: true,
          };
        }
        if (na.includes('mantenimiento') && na.includes('edificio')) {
          return {
            key: 'mantenimiento_edificio',
            label: 'Mantenimiento y conservación del edificio',
            orderHint: 30,
            keepCode: true,
          };
        }
        if (na.includes('estadistica') || na.includes('facturacion')) {
          return {
            key: 'estadistica_facturacion',
            label: 'Estadística y facturación',
            orderHint: 40,
            keepCode: true,
          };
        }
        if (isAdminActivity(act.name)) {
          return {
            key: 'admin_sueldos',
            label: 'Administración del área y sueldos',
            isAdmin: true,
            orderHint: 90,
            keepCode: true,
          };
        }
        return {
          key: 'servicios_medicos',
          label: 'Servicios médicos y asistenciales (en general)',
          orderHint: 10,
        };
      });
    }
  }

  // Deportes, Cultura y Educación (1110109000): clean 4-5 lines each
  if (areaCode === '1110109000') {
    const np = norm(prog.name);
    if (prog.code === '21' || np.includes('deporte')) {
      return bucketed((act) => {
        const na = norm(act.name);
        if (na.includes('parque municipal')) {
          return { key: 'parque_municipal', label: 'Parque Municipal', orderHint: 10, keepCode: true };
        }
        if (na.includes('juegos')) {
          return { key: 'juegos_bonaerenses', label: 'Juegos Bonaerenses', orderHint: 30, keepCode: true };
        }
        if (isAdminActivity(act.name)) {
          return {
            key: 'admin_deporte',
            label: 'Administración del área (sueldos y gastos generales)',
            isAdmin: true,
            orderHint: 90,
            keepCode: true,
          };
        }
        return {
          key: 'actividades_deportivas',
          label: 'Actividades Deportivas (todo el partido)',
          orderHint: 20,
        };
      });
    }

    if (prog.code === '20' || np.includes('cultura')) {
      return bucketed((act) => {
        const na = norm(act.name);
        if (na.includes('talleres')) {
          return { key: 'talleres', label: 'Talleres Municipales', orderHint: 10, keepCode: true };
        }
        if (na.includes('teatro')) {
          return { key: 'teatro', label: 'Teatro Español', orderHint: 15, keepCode: true };
        }
        if (na.includes('juegos')) {
          return { key: 'juegos_cultura', label: 'Juegos Bonaerenses', orderHint: 30, keepCode: true };
        }
        if (na.includes('actividades culturales')) {
          return {
            key: 'actividades_culturales',
            label: 'Actividades Culturales (todo el partido)',
            orderHint: 20,
          };
        }
        if (isAdminActivity(act.name)) {
          return {
            key: 'admin_cultura',
            label: 'Administración del área (sueldos y gastos generales)',
            isAdmin: true,
            orderHint: 90,
            keepCode: true,
          };
        }
        return { key: act.code, label: act.name, orderHint: 25, keepCode: true };
      });
    }
  }

  // Default (Conducción Superior, Gobierno, Economía y Hacienda, Tres Algarrobos, Tercera Edad, Discapacidad, Polivalente)
  return realActs
    .map((act) => ({
      key: act.code,
      code: act.code,
      label: formatActivityLabel(act.name),
      approved: act.approved,
      current: hasExec ? act.current : undefined,
      accrued: hasExec ? act.accrued : undefined,
      isAdmin: isAdminActivity(act.name),
    }))
    .sort((a, b) => {
      const aAdm = a.isAdmin ? 1 : 0;
      const bAdm = b.isAdmin ? 1 : 0;
      if (aAdm !== bAdm) return aAdm - bAdm;
      return b.approved - a.approved;
    });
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

        {budget.validationPassed ? (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold self-start sm:self-auto">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Suma de las {areas.length} áreas = Total del presupuesto ✔
          </div>
        ) : (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold self-start sm:self-auto">
            <AlertTriangle className="w-3.5 h-3.5" />
            Validación pendiente de revisión
          </div>
        )}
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
  const execPct =
    hasExec && area.accrued !== undefined && denom > 0 ? (area.accrued / denom) * 100 : null;
  const isHealth = area.jurisdictionCode === '1110108000' || norm(area.displayName).includes('salud');
  const isHcd = area.jurisdictionCode === '1110200000';

  // Sort programs: ALWAYS place Conducción y Gestión (Prog. 01) FIRST at the top in every area,
  // followed by the remaining operational programs ordered by budget descending.
  const sortedPrograms = [...area.programs].sort((a, b) => {
    const aFirst = a.code === '01' || norm(a.name).includes('conduccion y gestion') ? 0 : 1;
    const bFirst = b.code === '01' || norm(b.name).includes('conduccion y gestion') ? 0 : 1;
    if (aFirst !== bFirst) return aFirst - bFirst;
    return b.approved - a.approved;
  });

  // Collect symbolic activities (<= $1.000 AND without real modification/execution during the year)
  const symbolicActivities = area.programs.flatMap((p) =>
    p.activities.filter((act) => isEffectivelySymbolic(act)).map((act) => ({ progName: p.name, ...act })),
  );

  // Detect Salud Mental activity dynamically inside Salud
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

          {/* 1. Programs & Grouped Activities (skipped for HCD since it is unified in one block) */}
          {!isHcd && (
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Programas y actividades del área
              </h4>
              <div className="space-y-3">
                {sortedPrograms.map((prog) => {
                  const pDenom = prog.current && prog.current > 0 ? prog.current : prog.approved;
                  const pPct =
                    hasExec && prog.accrued !== undefined && pDenom > 0
                      ? (prog.accrued / pDenom) * 100
                      : null;

                  const groupedRows = buildGroupedActivityRows(area.jurisdictionCode, prog, hasExec);

                  return (
                    <div
                      key={prog.code}
                      className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-mono text-slate-400 mr-2">
                            Prog. {prog.code}
                          </span>
                          <span className="font-bold text-slate-900 text-sm">{prog.name}</span>
                        </div>
                        <div className="flex items-center gap-4 text-xs tabular-nums">
                          <span className="text-slate-600">
                            Presup.:{' '}
                            <strong className="text-slate-900">
                              {formatArsMillions(prog.approved)}
                            </strong>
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

                      {groupedRows && groupedRows.length > 0 && (
                        <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
                          {groupedRows.map((row) => {
                            const rDenom =
                              row.current && row.current > 0 ? row.current : row.approved;
                            const rPct =
                              hasExec && row.accrued !== undefined && rDenom > 0
                                ? (row.accrued / rDenom) * 100
                                : null;
                            return (
                              <div
                                key={row.key}
                                className={`py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                                  row.isHighlight ? 'font-semibold text-[#C8102E]' : 'text-slate-700'
                                }`}
                              >
                                <span>
                                  {row.code && (
                                    <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                                      {row.code}
                                    </span>
                                  )}
                                  {row.label}
                                </span>
                                <span className="tabular-nums text-slate-700">
                                  {formatArsMillions(row.approved)}
                                  {hasExec && (
                                    <span className="ml-2 text-[#C8102E] font-semibold">
                                      · Dev. {formatArsMillions(row.accrued ?? 0)} ({formatPct(rPct)})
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
          )}

          {/* 2. Breakdown by Inciso */}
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
