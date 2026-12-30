import { Landmark, User, Users } from 'lucide-react';
import { useSiteData } from '../context/SiteDataContext';

interface AuthoritiesPageProps {
  category: 'mesa_directiva' | 'concejales';
}

export function AuthoritiesPage({ category }: AuthoritiesPageProps) {
  const { snapshot } = useSiteData();
  const members = snapshot.authorities
    .filter((a) => a.category === category && a.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const isMesa = category === 'mesa_directiva';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#C8102E]">
          {isMesa ? 'Comité de Distrito' : 'Honorable Concejo Deliberante'}
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-950">
          {isMesa ? 'Mesa Directiva' : 'Bloque de Concejales'}
        </h1>
        <p className="text-slate-600 max-w-2xl">
          {isMesa
            ? 'Integrantes de la conducción del Comité de la Unión Cívica Radical del Partido de Carlos Tejedor.'
            : 'Concejales que representan a la Unión Cívica Radical en el Honorable Concejo Deliberante de Carlos Tejedor.'}
        </p>
      </div>

      {members.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
            {isMesa ? <Users className="w-6 h-6" /> : <Landmark className="w-6 h-6" />}
          </div>
          <h2 className="text-lg font-bold text-slate-900">Nómina en actualización</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Próximamente publicaremos aquí la nómina completa de integrantes de{' '}
            {isMesa ? 'la Mesa Directiva del Comité' : 'el Bloque de Concejales'}.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {members.map((m) => (
            <article
              key={m.id}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col"
            >
              <div className="p-6 flex items-center gap-4 border-b border-slate-100">
                {m.photoUrl ? (
                  <img
                    src={m.photoUrl}
                    alt={m.fullName}
                    className="w-16 h-16 rounded-full object-cover border-2 border-red-100 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-red-50 text-[#C8102E] flex items-center justify-center shrink-0">
                    <User className="w-7 h-7" />
                  </div>
                )}
                <div className="min-w-0">
                  <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#C8102E]">
                    {m.roleTitle}
                  </span>
                  <h2 className="text-lg font-bold text-slate-950 truncate">{m.fullName}</h2>
                  {m.termPeriod && (
                    <p className="text-xs text-slate-500 mt-0.5">Mandato: {m.termPeriod}</p>
                  )}
                </div>
              </div>
              {(m.commissions || m.bio) && (
                <div className="p-5 text-sm text-slate-600 space-y-2 flex-1">
                  {m.commissions && (
                    <p>
                      <span className="font-semibold text-slate-800">Comisiones:</span>{' '}
                      {m.commissions}
                    </p>
                  )}
                  {m.bio && <p className="leading-relaxed">{m.bio}</p>}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
