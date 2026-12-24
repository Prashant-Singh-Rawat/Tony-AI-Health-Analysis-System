import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import MedicalLoadingAnimation from './common/MedicalLoadingAnimation';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-base flex items-center justify-center p-6">
        <MedicalLoadingAnimation
          size="md"
          title="Verifying Clinical Session…"
          subtitle="Securing access to your health portal"
        />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
