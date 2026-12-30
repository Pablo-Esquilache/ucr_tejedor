import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { SiteDataProvider } from './context/SiteDataContext';
import { AdminAuthProvider } from './context/AdminAuthContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { AuthoritiesPage } from './pages/AuthoritiesPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { BudgetPage } from './pages/BudgetPage';
import { ContactPage } from './pages/ContactPage';
import { AdminPage } from './pages/AdminPage';

export function App() {
  return (
    <AdminAuthProvider>
      <SiteDataProvider>
        <BrowserRouter>
          <Routes>
            {/* Dedicated Admin layout (no public navbar or footer) */}
            <Route path="/admin" element={<AdminPage />} />

            {/* Public institutional site */}
            <Route
              path="/*"
              element={
                <Layout>
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/quienes-somos" element={<AboutPage />} />
                    <Route
                      path="/mesa-directiva"
                      element={<AuthoritiesPage category="mesa_directiva" />}
                    />
                    <Route path="/concejales" element={<AuthoritiesPage category="concejales" />} />
                    <Route path="/proyectos" element={<ProjectsPage />} />
                    <Route path="/presupuesto" element={<BudgetPage />} />
                    <Route path="/contacto" element={<ContactPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Layout>
              }
            />
          </Routes>
        </BrowserRouter>
      </SiteDataProvider>
    </AdminAuthProvider>
  );
}
export default App;
