import { GraduationCap, Info } from 'lucide-react';
import type { ParsedBudgetYear, QuarterlyExecution } from '../../types/budget';
import { buildEducationSummary } from '../../lib/rafam/analytics';
import { formatArsMillions, formatPct } from '../../lib/format';

interface Props {
  budget: ParsedBudgetYear;
  latestExec: QuarterlyExecution | null;
}

export function Block5Education({ budget, latestExec }: Props) {
  const edu = buildEducationSummary(budget, latestExec);
  const totalPct =
    edu.totalAccrued !== null && edu.totalBudgeted > 0
      ? (edu.totalAccrued / edu.totalBudgeted) * 100
      : null;

  const rows = [
    {
      title: 'Infraestructura educativa (Instituciones Educativas del Partido)',
      area: 'Obras y Servicios Públicos (Prog. 51)',
      budgeted: edu.infrastructureBudgeted,
      accrued: edu.infrastructureAccrued,
    },
    {
      title: 'Becas estudiantiles',
      area: 'Desarrollo Humano y Acción Social (Prog. 61)',
      budgeted: edu.scholarshipsBudgeted,
      accrued: edu.scholarshipsAccrued,
    },
    ...(edu.studentHouseBudgeted > 1000 ||
    (edu.studentHouseAccrued !== null && edu.studentHouseAccrued > 0)
      ? [
          {
            title: 'Casa del Estudiante',
            area: 'Desarrollo Humano y Acción Social (Prog. 61)',
            budgeted: edu.studentHouseBudgeted,
            accrued: edu.studentHouseAccrued,
          },
        ]
      : []),
  ];

  return (
    <section className="space-y-5">
      <div>
        <span className="text-xs font-bold uppercase tracking-wider text-[#C8102E]">
          Bloque 5
        </span>
        <h2 className="text-2xl font-bold text-slate-950">Presupuesto educativo</h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Seguimiento conjunto de inversión en infraestructura escolar y becas estudiantiles.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-red-50 text-[#C8102E]">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Total educativo identificado
              </p>
              <p className="text-2xl font-extrabold text-slate-950 tabular-nums">
                {formatArsMillions(edu.totalBudgeted)}
              </p>
            </div>
          </div>

          <div className="text-left sm:text-right">
            <p className="text-xs text-slate-500">Ejecutado acumulado (Devengado)</p>
            <p className="text-xl font-extrabold text-[#C8102E] tabular-nums">
              {edu.totalAccrued !== null
                ? `${formatArsMillions(edu.totalAccrued)} (${formatPct(totalPct)})`
                : 'Sin datos publicados aún'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {rows.map((r) => {
            const pct =
              r.accrued !== null && r.budgeted > 0 ? (r.accrued / r.budgeted) * 100 : null;
            return (
              <div
                key={r.title}
                className="rounded-xl border border-slate-200/90 bg-slate-50/50 p-4 space-y-2.5"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{r.title}</h3>
                  <p className="text-[11px] text-slate-500">{r.area}</p>
                </div>
                <div className="flex items-baseline justify-between text-xs tabular-nums">
                  <span>
                    Presupuestado: <strong className="text-slate-900">{formatArsMillions(r.budgeted)}</strong>
                  </span>
                  <span className="font-bold text-[#C8102E]">
                    {r.accrued !== null
                      ? `Dev. ${formatArsMillions(r.accrued)} (${formatPct(pct)})`
                      : 'Sin datos'}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[#C8102E] rounded-full"
                    style={{ width: `${Math.min(100, pct ?? 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-start gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
          <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <span>{edu.sourceNote}</span>
        </div>
      </div>
    </section>
  );
}
