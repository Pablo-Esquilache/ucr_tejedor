import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Settings,
} from 'lucide-react';
import { useSiteData } from '../context/SiteDataContext';
import { budgetStatusLabel, formatShortDate } from '../lib/format';
import { getLatestExecution } from '../lib/rafam/analytics';
import { Block1Overview } from '../components/budget/Block1Overview';
import { Block2Resources } from '../components/budget/Block2Resources';
import { Block3Areas } from '../components/budget/Block3Areas';
import { Block4Localities } from '../components/budget/Block4Localities';
import { Block5Education } from '../components/budget/Block5Education';
import { Block6Staffing } from '../components/budget/Block6Staffing';

export function BudgetPage() {
  const { snapshot, loading } = useSiteData();
  const availableYears = Object.keys(snapshot.years)
    .map(Number)
    .sort((a, b) => b - a);

  const [selectedYear, setSelectedYear] = useState<number | null>(availableYears[0] ?? null);

  useEffect(() => {
    if (availableYears.length > 0 && (!selectedYear || !snapshot.years[selectedYear])) {
      setSelectedYear(availableYears[0]);
    }
  }, [availableYears.join(','), selectedYear, snapshot.years]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center text-slate-500">
        Cargando Observatorio de Presupuesto...
      </div>
    );
  }

  if (availableYears.length === 0 || !selectedYear || !snapshot.years[selectedYear]) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-red-50 text-[#C8102E] flex items-center justify-center">
            <BarChart3 className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-950">
            Observatorio de Presupuesto Municipal
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Todavía no hay ningún ejercicio cargado. Ingresá al panel de administración y arrastrá
            el archivo ZIP del Presupuesto RAFAM para publicar los gráficos automáticamente.
          </p>
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26]"
          >
            <Settings className="w-4 h-4" />
            Ir al Panel Admin
          </Link>
        </div>
      </div>
    );
  }

  const bundle = snapshot.years[selectedYear];
  const latestExec = getLatestExecution(bundle);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
      {/* Top Control Header */}
      <header className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#C8102E]">
                Observatorio de Cuentas Públicas
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-semibold">
                {budgetStatusLabel(bundle.budget.status)}
                {bundle.budget.statusDate ? ` · ${formatShortDate(bundle.budget.statusDate)}` : ''}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-950">
              Presupuesto Municipal {bundle.budget.year} — Carlos Tejedor
            </h1>
          </div>

          {/* Year selector (only shows uploaded years) */}
          {availableYears.length > 1 ? (
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl self-start">
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSelectedYear(yr)}
                  className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-colors ${
                    yr === selectedYear
                      ? 'bg-white text-[#C8102E] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>
          ) : (
            <div className="px-4 py-1.5 rounded-xl bg-red-50 border border-red-200 text-[#C8102E] text-sm font-bold self-start">
              Ejercicio {selectedYear}
            </div>
          )}
        </div>

        {/* Quarter coverage strip + single unified cutoff date */}
        <div className="pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200/80">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Presupuesto {selectedYear}
            </span>
            {([1, 2, 3, 4] as const).map((q) => {
              const loaded = Boolean(bundle.quarters[q]);
              return (
                <span
                  key={q}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold border ${
                    loaded
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                      : 'bg-slate-50 text-slate-400 border-slate-200'
                  }`}
                >
                  {loaded ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                  {q === 4 ? 'Cierre' : `${q}° Trim.`}
                </span>
              );
            })}
          </div>

          <div className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
            <Calendar className="w-4 h-4 text-[#C8102E]" />
            {latestExec ? (
              <span>
                Corte de ejecución: <strong>{latestExec.periodEnd}</strong> ({latestExec.label})
              </span>
            ) : (
              <span>Sin ejecución trimestral publicada aún</span>
            )}
          </div>
        </div>
      </header>

      {/* The 6 Agreed Blocks */}
      <Block1Overview bundle={bundle} latestExec={latestExec} />
      <Block2Resources budget={bundle.budget} latestExec={latestExec} />
      <Block3Areas budget={bundle.budget} latestExec={latestExec} />
      <Block4Localities budget={bundle.budget} latestExec={latestExec} />
      <Block5Education budget={bundle.budget} latestExec={latestExec} />
      <Block6Staffing budget={bundle.budget} latestExec={latestExec} />

      {/* Sources, Ordinances & Attribution Footer */}
      <section className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#C8102E]" />
            Documentos oficiales y trazabilidad ({selectedYear})
          </h3>
          <a
            href="https://carlostejedor.gob.ar/balances/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8102E] hover:underline"
          >
            Ver portal oficial de Balances del Municipio
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="flex flex-wrap gap-2">
          {bundle.budget.sourceDocuments.map((doc) => (
            <span
              key={doc.filename}
              className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700"
            >
              {doc.filename} {doc.pages ? `(${doc.pages} págs.)` : ''}
            </span>
          ))}
          {latestExec?.sourceDocuments.map((doc) => (
            <span
              key={`exec-${doc.filename}`}
              className="px-2.5 py-1 rounded-lg bg-red-50/50 border border-red-200/70 text-[11px] text-slate-700"
            >
              {doc.filename} {doc.period ? `· ${doc.period}` : ''}
            </span>
          ))}
          {bundle.budget.downloadableOrdinances.map((ord) => (
            <span
              key={ord.filename}
              className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium"
            >
              {ord.label}: {ord.filename}
            </span>
          ))}
        </div>

        <p className="text-xs text-slate-500 pt-3 border-t border-slate-100 leading-relaxed">
          <strong>Autoría y fuente:</strong> Todos los números base provienen de reportes oficiales
          R.A.F.A.M. de la Municipalidad de Carlos Tejedor (Presupuesto anual y Balances trimestrales
          publicados en carlostejedor.gob.ar/balances/). El procesamiento, los cruces territoriales,
          los gráficos y las notas metodológicas son elaboración propia del Comité de la Unión Cívica
          Radical de Carlos Tejedor.
        </p>
      </section>
    </div>
  );
}
