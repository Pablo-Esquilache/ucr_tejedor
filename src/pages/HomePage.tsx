import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  ExternalLink,
  FileText,
  Landmark,
  Users,
} from 'lucide-react';
import { useSiteData } from '../context/SiteDataContext';
import { formatArsMillions, formatPct } from '../lib/format';
import { getLatestExecution } from '../lib/rafam/analytics';

export function HomePage() {
  const { snapshot } = useSiteData();
  const { siteContent, years } = snapshot;

  const availableYears = Object.keys(years)
    .map(Number)
    .sort((a, b) => b - a);
  const activeYear = availableYears[0];
  const bundle = activeYear ? years[activeYear] : null;
  const latestExec = bundle ? getLatestExecution(bundle) : null;

  const execPct =
    bundle && latestExec && latestExec.totals.current > 0
      ? (latestExec.totals.accrued / latestExec.totals.current) * 100
      : null;

  const partialCashBalance =
    latestExec && latestExec.resourcesTotals.collected > 0
      ? latestExec.resourcesTotals.collected - latestExec.totals.paid
      : null;

  return (
    <div>
      {/* Hero Institucional con LOGO UCR y LOGO UCR 2 en grande */}
      <section className="relative overflow-hidden bg-gradient-to-br from-white via-white to-red-50/70 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 border border-red-200/80 text-[#C8102E] text-xs font-semibold tracking-wide uppercase">
                <span className="w-2 h-2 rounded-full bg-[#C8102E]" />
                {siteContent.heroSubtitle}
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold text-slate-950 tracking-tight leading-[1.12]">
                Unión Cívica Radical de{' '}
                <span className="text-[#C8102E]">Carlos Tejedor</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
                {siteContent.heroDescription}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  to="/presupuesto"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#C8102E] text-white font-semibold text-sm sm:text-base shadow-sm hover:bg-[#A60D26] transition-all"
                >
                  <BarChart3 className="w-5 h-5" />
                  {activeYear ? `Ver Presupuesto ${activeYear}` : 'Ver Observatorio de Presupuesto'}
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/proyectos"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-white border border-slate-300 text-slate-800 font-semibold text-sm sm:text-base hover:bg-slate-50 transition-all"
                >
                  <FileText className="w-4 h-4 text-[#C8102E]" />
                  Proyectos del Bloque
                </Link>
              </div>
            </div>

            {/* Escudo grande en la portada principal */}
            <div className="lg:col-span-5 flex items-center justify-center">
              <div className="w-full max-w-sm bg-white rounded-3xl border border-slate-200/90 shadow-lg p-8 sm:p-10 flex items-center justify-center">
                <img
                  src="/logos/logo-ucr-1.webp"
                  alt="Escudo Unión Cívica Radical"
                  className="h-56 sm:h-64 w-auto object-contain drop-shadow-sm"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Resumen en vivo del Presupuesto activo */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6 relative z-10">
        <div className="bg-slate-900 text-white rounded-2xl shadow-xl p-6 sm:p-8 border border-slate-800">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-slate-800">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-red-400">
                <BarChart3 className="w-4 h-4" />
                Observatorio de Presupuesto Municipal
              </div>
              <h2 className="text-xl sm:text-2xl font-bold mt-1">
                {bundle
                  ? `Números clave del Presupuesto ${bundle.budget.year}`
                  : 'Seguimiento transparente de las cuentas municipales'}
              </h2>
            </div>
            <Link
              to="/presupuesto"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-slate-900 text-sm font-semibold hover:bg-slate-100 transition-colors self-start md:self-auto"
            >
              Explorar tablero completo
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {bundle ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 pt-6">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Presupuesto inicial {bundle.budget.year}
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
                  {formatArsMillions(bundle.budget.totalApproved)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {latestExec
                    ? `Crédito vigente: ${formatArsMillions(latestExec.totals.current)}`
                    : 'Fuente oficial RAFAM'}
                </p>
              </div>

              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Ejecución acumulada (Devengado)
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-1 text-red-400">
                  {execPct !== null ? formatPct(execPct) : 'Sin datos aún'}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {latestExec
                    ? `${formatArsMillions(latestExec.totals.accrued)} al ${latestExec.periodEnd}`
                    : 'A la espera del 1° trimestre'}
                </p>
              </div>

              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Personal sobre presupuesto total
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-1">
                  {formatPct(bundle.budget.staffing.shareOfTotalBudgetPct)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {bundle.budget.staffing.totalPositions} cargos · Solo Inciso 1 (no incluye
                  servicios técnicos y profesionales del Inciso 3)
                </p>
              </div>

              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Resultado de caja parcial
                </p>
                {partialCashBalance !== null ? (
                  <>
                    <p
                      className={`text-2xl sm:text-3xl font-extrabold tabular-nums mt-1 ${
                        partialCashBalance >= 0 ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {partialCashBalance >= 0 ? '+' : '−'}
                      {formatArsMillions(Math.abs(partialCashBalance))}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Recaudado menos Pagado al {latestExec?.periodEnd}. Base caja parcial: no
                      incluye facturas impagas ni remanentes de años anteriores.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-2xl sm:text-3xl font-extrabold tabular-nums mt-1 text-slate-400">
                      Sin datos aún
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Se calcula al publicar el 1° trimestre
                    </p>
                  </>
                )}
              </div>
            </div>
          ) : (
            <p className="pt-5 text-sm text-slate-300">
              Todavía no se publicó ningún ejercicio presupuestario. Ingresá al panel de
              administración para subir el archivo ZIP del presupuesto municipal.
            </p>
          )}
        </div>
      </section>

      {/* Tarjeta destacada: Bolsa de Empleo */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="p-3.5 rounded-xl bg-red-50 text-[#C8102E] shrink-0">
              <Briefcase className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#C8102E]">
                Herramienta abierta para la comunidad
              </span>
              <h3 className="text-xl font-bold text-slate-900 mt-0.5">
                Bolsa de Empleo de Carlos Tejedor
              </h3>
              <p className="text-sm text-slate-600 mt-1 max-w-2xl">
                {siteContent.bolsaEmpleoDescription}
              </p>
            </div>
          </div>
          <a
            href={siteContent.bolsaEmpleoUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors shrink-0"
          >
            Ir a la Bolsa de Empleo
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </section>

      {/* Accesos rápidos institucionales */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-12">
        <h2 className="text-2xl font-bold text-slate-900 mb-6">Conocé nuestro trabajo</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            {
              to: '/quienes-somos',
              icon: Building2,
              title: 'Quiénes Somos',
              desc: 'Historia, principios y presencia territorial del Comité en todo el partido.',
            },
            {
              to: '/mesa-directiva',
              icon: Users,
              title: 'Mesa Directiva',
              desc: 'Autoridades del Comité de Distrito de la Unión Cívica Radical.',
            },
            {
              to: '/concejales',
              icon: Landmark,
              title: 'Bloque de Concejales',
              desc: 'Nuestros representantes en el Honorable Concejo Deliberante.',
            },
            {
              to: '/proyectos',
              icon: FileText,
              title: 'Proyectos e Iniciativas',
              desc: 'Consultá y descargá los proyectos presentados por el bloque.',
            },
          ].map((card) => (
            <Link
              key={card.to}
              to={card.to}
              className="group bg-white rounded-2xl border border-slate-200 p-6 hover:border-red-300 hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-red-50 text-[#C8102E] flex items-center justify-center mb-4 group-hover:bg-[#C8102E] group-hover:text-white transition-colors">
                  <card.icon className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">{card.title}</h3>
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">{card.desc}</p>
              </div>
              <div className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#C8102E]">
                Ingresar <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
