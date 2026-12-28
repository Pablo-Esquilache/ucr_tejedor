import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Download, FileText, Search, Settings } from 'lucide-react';
import { useSiteData } from '../context/SiteDataContext';
import { formatShortDate } from '../lib/format';

export function ProjectsPage() {
  const { snapshot } = useSiteData();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todos');

  const projects = snapshot.projects.filter((p) => p.published);

  const categories = useMemo(() => {
    const set = new Set<string>(['Todos']);
    projects.forEach((p) => set.add(p.category || 'General'));
    return Array.from(set);
  }, [projects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (category !== 'Todos' && (p.category || 'General') !== category) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [projects, search, category]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#C8102E]">
          Labor Legislativa y Propuestas
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-950">Proyectos del Bloque</h1>
        <p className="text-slate-600 max-w-2xl">
          Consultá y descargá las ordenanzas, pedidos de informes, resoluciones y propuestas
          presentadas por la Unión Cívica Radical de Carlos Tejedor.
        </p>
      </div>

      {projects.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  category === cat
                    ? 'bg-[#C8102E] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar proyecto..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#C8102E]"
            />
          </div>
        </div>
      )}

      {projects.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Sección lista para publicar proyectos</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Desde el panel de administración podés cargar cada proyecto con su resumen, categoría y
            archivo PDF para que los vecinos puedan leerlo o descargarlo.
          </p>
          <div className="pt-2">
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              Subir proyectos en el Admin
            </Link>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-600">
          No encontramos proyectos con ese filtro.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((proj) => (
            <article
              key={proj.id}
              className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs flex flex-col justify-between gap-4 hover:border-red-200 transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="px-2.5 py-0.5 rounded-full bg-red-50 text-[#C8102E] font-semibold">
                    {proj.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Calendar className="w-3.5 h-3.5" />
                    {formatShortDate(proj.presentedDate)}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-950 leading-snug">{proj.title}</h2>
                {proj.summary && (
                  <p className="text-sm text-slate-600 leading-relaxed">{proj.summary}</p>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-500">Estado: {proj.status}</span>
                {proj.pdfUrl ? (
                  <a
                    href={proj.pdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    download={proj.pdfFilename || undefined}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C8102E] text-white text-xs font-semibold hover:bg-[#A60D26] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Ver / Descargar PDF
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">Sin archivo adjunto</span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
