import React from 'react';
import { BrowserRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { Toaster } from 'react-hot-toast';
import Sidebar, { MobileTopBar } from './components/layout/Sidebar';
import EmergencyModal from './components/EmergencyModal';
import ProtectedRoute from './components/auth/ProtectedRoute';
import { useAuthStore } from './store/authStore';
// Code-split internal dashboards and heavy pages to eliminate waterfall delays & memory footprint
const LandingPage = React.lazy(() => import('./pages/LandingPage'));
const LoginPage = React.lazy(() => import('./pages/LoginPage'));
const AssistantPage = React.lazy(() => import('./pages/AssistantPage'));
const NavigationResultPage = React.lazy(() => import('./pages/NavigationResultPage'));
const MapPage = React.lazy(() => import('./pages/MapPage'));
const JourneyPage = React.lazy(() => import('./pages/JourneyPage'));
const AppointmentsPage = React.lazy(() => import('./pages/AppointmentsPage'));
const ServicesPage = React.lazy(() => import('./pages/ServicesPage'));
const AdminPage = React.lazy(() => import('./pages/AdminPage'));
const ReportsPage = React.lazy(() => import('./pages/ReportsPage'));
const DoctorDashboardPage = React.lazy(() => import('./pages/DoctorDashboardPage'));
const SecurityAuditPage = React.lazy(() => import('./pages/SecurityAuditPage'));
const PatientsPage = React.lazy(() => import('./pages/PatientsPage'));

function PageLoadingFallback() {
  return (
    <div className="flex-1 min-h-[50vh] flex flex-col items-center justify-center p-8 space-y-3">
      <div className="w-8 h-8 border-3 border-[#125B50]/20 border-t-[#125B50] rounded-full animate-spin" />
      <p className="text-xs font-medium text-[#64748B] tracking-wide">
        Loading clinical workspace...
      </p>
    </div>
  );
}
import PatientDashboardBackground from './components/3d/PatientDashboardBackground';
import NovaFloatingWidget from './components/chat/NovaFloatingWidget';
import LatencyTestPanel from './components/dev/LatencyTestPanel';
import { useThemeStore } from './store/themeStore';

function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isLanding = location.pathname === '/';
  const isLogin = location.pathname === '/login';
  const { theme } = useThemeStore();
  const isDark = theme.startsWith('dark');
  const isPrimaryAdmin = user?.email?.trim().toLowerCase() === 'yakshmahida2510@gmail.com';

  React.useEffect(() => {
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDark]);

  if (isLanding) {
    return (
      <React.Suspense fallback={<PageLoadingFallback />}>
        <LandingPage />
      </React.Suspense>
    );
  }

  if (isLogin) {
    return (
      <React.Suspense fallback={<PageLoadingFallback />}>
        <LoginPage />
      </React.Suspense>
    );
  }

  return (
    <div className={`relative flex min-h-screen ${isDark ? 'dark bg-[#0E181A] text-[#F4F8F6]' : 'bg-[#F6FAF7] text-[#153238]'}`}>
      {/* Background Layer */}
      <PatientDashboardBackground />

      {/* Sidebar */}
      <Sidebar />

      {/* Mobile top bar */}
      <MobileTopBar />

      {/* Main content area */}
      <main className="relative z-10 flex-1 flex flex-col min-h-screen lg:ml-64 pt-14 lg:pt-0">
        {isPrimaryAdmin && (
          <div className="fixed top-3 right-4 z-40">
            <button
              type="button"
              onClick={() => navigate(location.pathname === '/admin' ? '/assistant' : '/admin')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#125B50] hover:bg-[#0C443C] text-white text-xs font-extrabold shadow-lg border border-teal-400/30 transition-all cursor-pointer"
            >
              <Shield className="w-3.5 h-3.5" />
              <span>{location.pathname === '/admin' ? 'Back to Portal' : 'Admin Portal'}</span>
            </button>
          </div>
        )}
        <div className="flex-1">
          <React.Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              {/* Shared Wayfinding & AI Assistant Routes (all authenticated roles) */}
              <Route
                path="/assistant"
                element={
                  <ProtectedRoute allowedRoles={['patient', 'doctor', 'admin']}>
                    <AssistantPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/navigation"
                element={
                  <ProtectedRoute allowedRoles={['patient', 'doctor', 'admin']}>
                    <NavigationResultPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/journey"
                element={
                  <ProtectedRoute allowedRoles={['patient', 'admin']}>
                    <JourneyPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/map"
                element={
                  <ProtectedRoute allowedRoles={['patient', 'doctor', 'admin']}>
                    <MapPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/appointments"
                element={
                  <ProtectedRoute allowedRoles={['patient', 'doctor', 'admin']}>
                    <AppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/services"
                element={
                  <ProtectedRoute allowedRoles={['patient', 'doctor', 'admin']}>
                    <ServicesPage />
                  </ProtectedRoute>
                }
              />

              {/* Medical Records (Patient View / Doctor Clinical View) */}
              <Route
                path="/reports"
                element={
                  <ProtectedRoute allowedRoles={['patient', 'doctor', 'admin']}>
                    <ReportsPage />
                  </ProtectedRoute>
                }
              />

              {/* Doctor Protected Route */}
              <Route
                path="/doctor"
                element={
                  <ProtectedRoute allowedRoles={['doctor', 'admin']}>
                    <DoctorDashboardPage />
                  </ProtectedRoute>
                }
              />

              {/* Staff Protected Route (Patient Management) */}
              <Route
                path="/patients"
                element={
                  <ProtectedRoute allowedRoles={['doctor', 'admin']}>
                    <PatientsPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Protected Route */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminPage />
                  </ProtectedRoute>
                }
              />

              {/* Security Audit Protected Route */}
              <Route
                path="/security-audit"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <SecurityAuditPage />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </React.Suspense>
        </div>
      </main>

      {/* Emergency Modal (global overlay) */}
      <EmergencyModal />

      {/* Real-Time Talking AI Assistant (NOVA) */}
      <NovaFloatingWidget />

      {/* Developer Latency Profiler & Test Panel */}
      <LatencyTestPanel />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/*" element={<AppLayout />} />
      </Routes>
      {/* Global Toast notifications across all views (including Landing and Login) */}
      <Toaster
        position="top-right"
        toastOptions={{
          style: { fontSize: '13px', borderRadius: '12px', border: '1px solid #E2E8F0' },
          duration: 3000,
        }}
      />
    </BrowserRouter>
  );
}
