import { useEffect } from 'react';
import { HashRouter as Router, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import Shell from './layouts/Shell';
import LandingPage from './pages/LandingPage';
import Dashboard from './pages/Dashboard';
import Analysis from './pages/Analysis';
import HospitalFinder from './pages/HospitalFinder';
import MedicinePrices from './pages/MedicinePrices';
import Services from './pages/Services';
import PatientCorner from './pages/PatientCorner';
import Report from './pages/Report';
import Chat from './pages/Chat';
import Login from './pages/Login';
import WorkoutTracker from './pages/WorkoutTracker';
import PatientRecords from './pages/PatientRecords';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/common/ErrorBoundary';
import MedicalCrashAnimation from './components/common/MedicalCrashAnimation';
import { wakeBackend } from './services/api';

// Simple layout wrapper for inner/dashboard paths
function ShellWrapper({ children }) {
  return (
    <ProtectedRoute>
      <Shell>{children}</Shell>
    </ProtectedRoute>
  );
}

function ConfigErrorScreen() {
  return (
    <div className="min-h-screen bg-bg-base flex items-center justify-center p-6">
      <MedicalCrashAnimation
        title="Backend Configuration Missing"
        message="This production build is missing VITE_API_URL. Set VITE_API_URL to your Render backend URL (e.g., https://tony-ai-health-analysis-system.onrender.com) and redeploy."
        onRetry={() => window.location.reload()}
        retryLabel="Reload Application"
        showHomeLink={false}
      />
    </div>
  );
}

function App() {
  // Check if API_BASE_URL is missing in production mode
  const isProd = import.meta.env.PROD;
  const hasApiUrl = !!import.meta.env.VITE_API_URL;

  useEffect(() => {
    if (!isProd || hasApiUrl) {
      wakeBackend(35000).catch(() => {});
    }
  }, [isProd, hasApiUrl]);

  if (isProd && !hasApiUrl) {
    return <ConfigErrorScreen />;
  }

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <Router>
          <Routes>
            {/* Public routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<Login />} />

            {/* Inner Dashboard pages wrapped inside the Shell layout */}
            <Route path="/dashboard" element={<ShellWrapper><Dashboard /></ShellWrapper>} />
            <Route path="/chat" element={<ShellWrapper><Chat /></ShellWrapper>} />
            <Route path="/analysis" element={<ShellWrapper><Analysis /></ShellWrapper>} />
            <Route path="/report/:id" element={<ShellWrapper><Report /></ShellWrapper>} />
            <Route path="/hospitals" element={<ShellWrapper><HospitalFinder /></ShellWrapper>} />
            <Route path="/medicines" element={<ShellWrapper><MedicinePrices /></ShellWrapper>} />
            <Route path="/services" element={<ShellWrapper><Services /></ShellWrapper>} />
            <Route path="/workout" element={<ShellWrapper><WorkoutTracker /></ShellWrapper>} />
            <Route path="/patient-corner" element={<ShellWrapper><PatientCorner /></ShellWrapper>} />
            <Route path="/records" element={<ShellWrapper><PatientRecords /></ShellWrapper>} />
          </Routes>
        </Router>
      </AuthProvider>
    </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
