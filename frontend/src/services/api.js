import axios from 'axios';

// Remove all hardcoded production calls to localhost. Fallback only in dev.
const envApiUrl = (import.meta.env.VITE_API_URL || '').replace(/^\uFEFF/, '').trim();
export const API_BASE_URL = import.meta.env.PROD
  ? (envApiUrl || 'https://tony-ai-health-analysis-system.onrender.com')
  : (envApiUrl || 'http://localhost:8001');

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000, // 120 seconds timeout
});

const RETRYABLE_METHODS = new Set(['get', 'head', 'options']);

// Helper to format Axios errors into user-friendly messages
export const getFriendlyErrorMessage = (error) => {
  if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
    return 'The request timed out (60-second limit). The backend might be waking up or processing a heavy report. Please try again.';
  }
  
  if (!error.response) {
    return 'Unable to connect to the backend server. It may be offline or waking up from sleep. Please try again in 30 seconds.';
  }

  const status = error.response.status;
  const detail = error.response.data?.detail;

  if (status === 401 || (status === 403 && detail === 'Not authenticated')) {
    return 'Your session has expired or is missing credentials. Please sign in again.';
  }
  if (status === 429) {
    return 'AI analysis quota exceeded. Please wait a minute and try again.';
  }
  if (status === 503 || status === 504) {
    return 'The AI service is currently unavailable or initializing. Please try again.';
  }
  if (status >= 500) {
    return detail || 'Internal server error. The backend encountered an unexpected issue. Please try again.';
  }

  return detail || error.message || 'An unexpected error occurred. Please try again.';
};

// Response interceptor: handles retries for safe methods and attaches friendly messages
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const config = error.config || {};
    const method = (config.method || 'get').toLowerCase();
    const status = error.response?.status;
    const shouldRetry =
      !config._retry &&
      RETRYABLE_METHODS.has(method) &&
      (!status || status === 408 || status === 429 || status >= 500);

    if (shouldRetry) {
      config._retry = true;
      await new Promise((resolve) => setTimeout(resolve, 2000));
      try {
        return await api(config);
      } catch (retryErr) {
        error = retryErr;
      }
    }

    // Auto-logout on 401 or missing-bearer 403 ("Not authenticated")
    const detail = error.response?.data?.detail;
    if (status === 401 || (status === 403 && detail === 'Not authenticated')) {
      localStorage.removeItem('tony_health_user');
      window.location.hash = '#/login';
    }

    // Attach friendly message to the error object
    error.friendlyMessage = getFriendlyErrorMessage(error);
    return Promise.reject(error);
  }
);

// Request interceptor to attach the Bearer token
api.interceptors.request.use(
  (config) => {
    const storedUser = localStorage.getItem('tony_health_user');
    if (storedUser) {
      try {
        const user = JSON.parse(storedUser);
        if (user.token) {
          config.headers.Authorization = `Bearer ${user.token}`;
        }
      } catch (err) {
        console.error('Failed to parse user from localStorage', err);
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

let _wakePromise = null;

/**
 * Pre-warm the Render backend (/health) and wait up to `maxWaitMs` if it is cold-starting.
 * Deduplicates concurrent wake-up calls across components.
 */
export function wakeBackend(maxWaitMs = 45000) {
  if (_wakePromise) return _wakePromise;
  _wakePromise = (async () => {
    const deadline = Date.now() + maxWaitMs;
    while (Date.now() < deadline) {
      try {
        await api.get('/health', { timeout: 15000 });
        return true;
      } catch {
        if (Date.now() >= deadline) break;
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    return false;
  })().finally(() => {
    _wakePromise = null;
  });
  return _wakePromise;
}

async function withBackendWakeRetry(fn) {
  try {
    return await fn();
  } catch (err) {
    const status = err?.response?.status;
    const isWakeableFailure = !err?.response || status === 502 || status === 503 || status === 504;
    if (!isWakeableFailure) throw err;
    const awake = await wakeBackend(45000);
    if (!awake) throw err;
    return await fn();
  }
}

export const apiService = {
  wakeBackend,

  uploadReport: async (file, userId, clinicalIntake = null) => {
    return withBackendWakeRetry(async () => {
      const formData = new FormData();
      formData.append('file', file);
      if (userId && !isNaN(parseInt(userId))) {
        formData.append('user_id', parseInt(userId));
      }
      if (clinicalIntake) {
        formData.append('clinical_intake', JSON.stringify(clinicalIntake));
      }
      const response = await api.post('/upload_report', formData);
      return response.data;
    });
  },

  getReports: async () => {
    const response = await api.get('/reports');
    return response.data;
  },

  getReportById: async (id) => {
    // Uses the configured api instance with timeout, auth token check, and friendly errors
    const response = await api.get(`/reports/${id}`);
    return response.data;
  },
  
  getUserReports: async (userId) => {
    const response = await api.get(`/users/${userId}/reports`);
    return response.data;
  },

  getHospitalConnectionStatus: async () => {
    const response = await api.get('/hospital-connection-status');
    return response.data;
  },

  getNearbyHospitals: async (latitude, longitude, options = {}) => {
    const response = await api.post('/nearby-hospitals', {
      latitude,
      longitude,
      radius_km: options.radiusKm || 10,
      specialty: options.specialty || undefined,
      api_key: options.apiKey || undefined,
    });
    return response.data;
  },

  getAnalyticsRecords: async (scope = 'clinic') => {
    const response = await api.get('/api/analytics/records', { params: { scope } });
    return response.data;
  },

  generateAndSaveExcel: async (scope = 'clinic') => {
    const response = await api.post('/api/analytics/excel/generate', null, { params: { scope } });
    return response.data;
  },

  downloadSavedExcel: async (exportId, filename) => {
    const response = await api.get(`/api/analytics/excel/exports/${exportId}/download`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename || `tony_health_records_${exportId}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
  
  googleAuth: async (token) => {
    return withBackendWakeRetry(async () => {
      const response = await api.post('/auth/google', { token });
      return response.data;
    });
  },
  
  login: async (email, password) => {
    return withBackendWakeRetry(async () => {
      const response = await api.post('/auth/login', { email, password });
      return response.data;
    });
  },

  register: async (name, email, password) => {
    return withBackendWakeRetry(async () => {
      const response = await api.post('/auth/register', { name, email, password });
      return response.data;
    });
  },

  getMe: async () => {
    const response = await api.get('/auth/me');
    return response.data;
  },

  deleteReport: async (id) => {
    const response = await api.delete(`/reports/${id}`);
    return response.data;
  }
};

export default apiService;
