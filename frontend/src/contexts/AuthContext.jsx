import { createContext, useContext, useState, useEffect } from 'react';
import apiService from '../services/api';

const AuthContext = createContext({
  user: null,
  login: () => {},
  logout: () => {},
  loading: false,
});

function readStoredUser() {
  if (typeof window === 'undefined') return null;
  const stored = localStorage.getItem('tony_health_user');
  if (!stored) return null;
  try {
    const parsed = JSON.parse(stored);
    // Require a valid JWT token so stale/legacy sessions trigger re-authentication
    if (parsed && typeof parsed === 'object' && parsed.token) {
      return parsed;
    }
    localStorage.removeItem('tony_health_user');
  } catch {
    localStorage.removeItem('tony_health_user');
  }
  return null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readStoredUser);
  const loading = false;

  useEffect(() => {
    if (!user?.token) return;
    let active = true;
    apiService.getMe()
      .then((profile) => {
        if (!active || !profile) return;
        setUser((prev) => {
          if (!prev) return prev;
          if (prev.role === profile.role && prev.is_doctor === profile.is_doctor) {
            return prev;
          }
          const updated = { ...prev, role: profile.role, is_doctor: !!profile.is_doctor };
          localStorage.setItem('tony_health_user', JSON.stringify(updated));
          return updated;
        });
      })
      .catch(() => {
        // Ignore transient offline/wake-up checks; auth interceptor handles 401
      });
    return () => { active = false; };
  }, [user?.token]);

  const login = (userData) => {
    localStorage.setItem('tony_health_user', JSON.stringify(userData));
    setUser(userData);
  };

  const logout = () => {
    localStorage.removeItem('tony_health_user');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
