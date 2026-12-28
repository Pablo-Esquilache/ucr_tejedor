import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, MapPin } from 'lucide-react';
import { useSiteData } from '../context/SiteDataContext';

const LOCALITIES = ['Carlos Tejedor', 'Tres Algarrobos', 'Colonia Seré', 'Timote', 'Curarú'];

export function AboutPage() {
  const { snapshot } = useSiteData();
  const { siteContent } = snapshot;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <div className="space-y-4">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#C8102E]">
          Institucional
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-950">Quiénes Somos</h1>
        <p className="text-lg text-slate-700 leading-relaxed font-medium">
          {siteContent.quienesSomosIntro}
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs space-y-4">
        {siteContent.quienesSomosBody.map((paragraph, i) => (
          <p key={i} className="text-slate-700 leading-relaxed text-base">
            {paragraph}
          </p>
        ))}

        <div className="pt-4 border-t border-slate-100">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
            <MapPin className="w-4 h-4 text-[#C8102E]" />
            Presencia en todo el Partido de Carlos Tejedor
          </div>
          <div className="flex flex-wrap gap-2">
            {LOCALITIES.map((loc) => (
              <span
                key={loc}
                className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-800 text-xs font-semibold"
              >
                {loc}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div>
        <h2 className="text-2xl font-bold text-slate-900 mb-5">Nuestros ejes de trabajo</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {siteContent.quienesSomosValues.map((val, i) => (
            <div
              key={i}
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-2"
            >
              <div className="flex items-center gap-2 text-[#C8102E]">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <h3 className="text-lg font-bold text-slate-900">{val.title}</h3>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{val.description}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-red-50 border border-red-200/80 rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900">¿Querés sumarte o acercar una propuesta?</h3>
          <p className="text-sm text-slate-700 mt-1">
            El Comité está abierto a todos los vecinos del distrito.
          </p>
        </div>
        <Link
          to="/contacto"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26] transition-colors shrink-0"
        >
          Contactanos <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    </div>
  );
}
