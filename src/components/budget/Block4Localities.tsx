import { useState } from 'react';
import { ChevronDown, ChevronRight, Info, MapPin } from 'lucide-react';
import type { ParsedBudgetYear, QuarterlyExecution } from '../../types/budget';
import { buildLocalityCards } from '../../lib/rafam/analytics';
import { formatArsMillions, formatPct } from '../../lib/format';

interface Props {
  budget: ParsedBudgetYear;
  latestExec: QuarterlyExecution | null;
}

export function Block4Localities({ budget, latestExec }: Props) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const cards = buildLocalityCards(budget, latestExec);

  return (
    <section className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#C8102E]">
            Bloque 4
          </span>
          <h2 className="text-2xl font-bold text-slate-950">
            Vista territorial: gasto por localidad
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Una tarjeta independiente por cada localidad del partido. Vista transversal que no
            duplica el total municipal del Bloque 3.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {cards.map((card) => {
          const isOpen = openKey === card.key;
          return (
            <div
              key={card.key}
              className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col justify-between"
            >
              <div className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold mb-1.5 ${
                        card.key === 'tres_algarrobos'
                          ? 'bg-red-50 text-[#C8102E]'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {card.badge}
                    </span>
                    <h3 className="text-xl font-bold text-slate-950 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#C8102E]" />
                      {card.name}
                    </h3>
                  </div>

                  {card.executionPct !== null && (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold tabular-nums">
                      {formatPct(card.executionPct)} ejec.
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
                    <p className="text-[11px] text-slate-500">Presupuestado</p>
                    <p className="text-lg font-extrabold text-slate-950 tabular-nums mt-0.5">
                      {formatArsMillions(card.budgetedTotal)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-red-50/40 border border-red-200/70 p-3">
                    <p className="text-[11px] text-slate-500">Ejecutado (Dev.)</p>
                    <p className="text-lg font-extrabold text-[#C8102E] tabular-nums mt-0.5">
                      {card.accruedTotal !== null ? formatArsMillions(card.accruedTotal) : 'Sin datos'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setOpenKey(isOpen ? null : card.key)}
                  className="text-xs font-semibold text-[#C8102E] hover:underline inline-flex items-center gap-1"
                >
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                  {isOpen
                    ? 'Ocultar partidas identificadas'
                    : `Ver ${card.items.length} partidas identificadas`}
                </button>

                {isOpen && (
                  <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                    {card.items.map((it) => (
                      <div
                        key={`${it.areaName}-${it.code}`}
                        className="py-2 flex items-start justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-slate-800">{it.label}</p>
                          <p className="text-[11px] text-slate-400">
                            {it.areaName} · {it.code}
                          </p>
                        </div>
                        <div className="text-right tabular-nums shrink-0">
                          <p className="font-bold text-slate-900">{formatArsMillions(it.budgeted)}</p>
                          {it.accrued !== null && (
                            <p className="text-[11px] text-[#C8102E] font-semibold">
                              Dev. {formatArsMillions(it.accrued)}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-start gap-1.5 text-[11px] text-slate-500 leading-relaxed">
                <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>{card.note}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
