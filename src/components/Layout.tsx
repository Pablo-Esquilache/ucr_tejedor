import React, { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { BarChart3, ExternalLink, Facebook, Instagram, LogOut, Menu, ShieldCheck, X } from 'lucide-react';
import { useSiteData } from '../context/SiteDataContext';
import { useAdminAuth } from '../context/AdminAuthContext';

const NAV_LINKS = [
  { to: '/', label: 'Inicio', end: true },
  { to: '/quienes-somos', label: 'Quiénes Somos' },
  { to: '/mesa-directiva', label: 'Mesa Directiva' },
  { to: '/concejales', label: 'Concejales' },
  { to: '/proyectos', label: 'Proyectos' },
  { to: '/contacto', label: 'Contacto' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { snapshot } = useSiteData();
  const { isAdmin, email, signOut } = useAdminAuth();
  const { siteContent } = snapshot;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Admin-only floating session bar (invisible to public visitors!) */}
      {isAdmin && (
        <div className="bg-slate-950 text-slate-200 border-b border-slate-800 px-4 py-2 text-xs">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Sesión Admin activa{email ? ` (${email})` : ''}
            </span>
            <div className="flex items-center gap-3">
              <Link
                to="/admin"
                className="px-2.5 py-1 rounded-md bg-[#C8102E] text-white font-semibold hover:bg-[#A60D26] transition-colors"
              >
                Volver al Panel Admin
              </Link>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1 text-slate-300 hover:text-white transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                Salir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top red accent bar */}
      <div className="h-1.5 bg-[#C8102E] w-full" />

      {/* Sticky Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-18 flex items-center justify-between gap-4">
          {/* Top-left brand with LOGO UCR 3 */}
          <Link to="/" className="flex items-center gap-3 group shrink-0">
            <img
              src="/logos/logo-ucr-3.svg"
              alt="Escudo UCR Carlos Tejedor"
              className="h-10 w-10 sm:h-11 sm:w-11 object-contain transition-transform group-hover:scale-105"
            />
            <div className="leading-tight">
              <div className="font-bold text-slate-900 text-sm sm:text-base tracking-tight">
                UCR Carlos Tejedor
              </div>
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Comité de Distrito
              </div>
            </div>
          </Link>

          {/* Desktop nav */}
          <nav className="hidden lg:flex items-center gap-1">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'text-[#C8102E] bg-red-50'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            <NavLink
              to="/presupuesto"
              className={({ isActive }) =>
                `ml-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all shadow-xs ${
                  isActive
                    ? 'bg-[#9E0B23] text-white ring-2 ring-red-200'
                    : 'bg-[#C8102E] text-white hover:bg-[#A60D26]'
                }`
              }
            >
              <BarChart3 className="w-4 h-4" />
              Presupuesto
            </NavLink>
          </nav>

          {/* Mobile controls */}
          <div className="flex lg:hidden items-center gap-2">
            <Link
              to="/presupuesto"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#C8102E] text-white"
            >
              <BarChart3 className="w-3.5 h-3.5" />
              Presupuesto
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Abrir menú"
              className="p-2 rounded-lg text-slate-700 hover:bg-slate-100"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1 shadow-md">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `block px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive ? 'text-[#C8102E] bg-red-50' : 'text-slate-700 hover:bg-slate-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <NavLink
              to="/presupuesto"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#C8102E]"
            >
              <BarChart3 className="w-4 h-4" />
              Observatorio de Presupuesto
            </NavLink>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/logos/logo-ucr-3.svg"
                  alt="UCR Carlos Tejedor"
                  className="h-10 w-10 rounded-full bg-white p-0.5"
                />
                <div>
                  <p className="font-semibold text-white text-sm">
                    {siteContent.committeeName}
                  </p>
                  <p className="text-xs text-slate-400">
                    Carlos Tejedor · Tres Algarrobos · Colonia Seré · Timote · Curarú
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Comité de Distrito de la Unión Cívica Radical. Sitio institucional y Observatorio
                público de cuentas municipales sobre registros oficiales de RAFAM.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Secciones
              </h4>
              <ul className="grid grid-cols-2 gap-y-2 text-sm">
                <li>
                  <Link to="/quienes-somos" className="hover:text-white transition-colors">
                    Quiénes Somos
                  </Link>
                </li>
                <li>
                  <Link to="/presupuesto" className="hover:text-white transition-colors font-medium text-red-400">
                    Presupuesto
                  </Link>
                </li>
                <li>
                  <Link to="/mesa-directiva" className="hover:text-white transition-colors">
                    Mesa Directiva
                  </Link>
                </li>
                <li>
                  <Link to="/proyectos" className="hover:text-white transition-colors">
                    Proyectos
                  </Link>
                </li>
                <li>
                  <Link to="/concejales" className="hover:text-white transition-colors">
                    Concejales
                  </Link>
                </li>
                <li>
                  <Link to="/contacto" className="hover:text-white transition-colors">
                    Contacto
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                Comunidad y redes
              </h4>
              <div className="flex flex-col gap-2 text-sm">
                <a
                  href={siteContent.contactInstagram}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 hover:text-white transition-colors"
                >
                  <Instagram className="w-4 h-4 text-red-400" />
                  @ucrtejedor en Instagram
                </a>
                {siteContent.contactFacebook && (
                  <a
                    href={siteContent.contactFacebook}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 hover:text-white transition-colors"
                  >
                    <Facebook className="w-4 h-4 text-red-400" />
                    UCR Carlos Tejedor en Facebook
                  </a>
                )}
                <a
                  href={siteContent.bolsaEmpleoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 hover:text-white transition-colors"
                >
                  <ExternalLink className="w-4 h-4 text-red-400" />
                  Bolsa de Empleo Carlos Tejedor
                </a>
              </div>
              <p className="text-xs text-slate-400 pt-1">{siteContent.contactAddress}</p>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} Comité UCR Partido de Carlos Tejedor.</p>
            <p>Partido de Carlos Tejedor, Provincia de Buenos Aires</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
