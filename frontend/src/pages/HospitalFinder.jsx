import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin, Phone, Globe, Loader2, Navigation, AlertCircle,
  Hospital, Search, KeyRound, Radio, Clock, Star, RefreshCw
} from 'lucide-react';
import apiService from '../services/api';

const SPECIALTY_FILTERS = [
  { id: '', label: 'All Facilities' },
  { id: 'emergency', label: 'Emergency / ER' },
  { id: 'cardiology', label: 'Cardiology' },
  { id: 'diabetes', label: 'Diabetes Care' },
];

export default function HospitalFinder() {
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [locationStatus, setLocationStatus] = useState('idle'); // idle | requesting | denied | found
  const [userCoords, setUserCoords] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [radiusKm, setRadiusKm] = useState(10);
  const [customApiKey, setCustomApiKey] = useState('');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [connectionMeta, setConnectionMeta] = useState(null);
  const [serverStatus, setServerStatus] = useState(null);

  useEffect(() => {
    apiService.getHospitalConnectionStatus()
      .then(setServerStatus)
      .catch(() => {});
  }, []);

  const fetchHospitals = useCallback(async (lat, lon, opts = {}) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getNearbyHospitals(lat, lon, opts);
      setHospitals(data.hospitals || []);
      setConnectionMeta({
        provider: data.provider,
        real_time_api_key_configured: data.real_time_api_key_configured,
        live_open_status_available: data.live_open_status_available,
        fallback_note: data.fallback_note,
        fetched_at: data.fetched_at,
      });
    } catch {
      setError('Failed to fetch nearby hospitals. Please try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  const requestLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setLocationStatus('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setUserCoords({ lat: latitude, lon: longitude });
        setLocationStatus('found');
        fetchHospitals(latitude, longitude, {
          radiusKm,
          specialty,
          apiKey: customApiKey,
        });
      },
      () => {
        setLocationStatus('denied');
        setError('Location access denied. Please allow location access and try again.');
      }
    );
  }, [fetchHospitals, radiusKm, specialty, customApiKey]);

  // Auto-request on mount
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) requestLocation();
    });
    return () => { active = false; };
  }, [requestLocation]);

  const handleRefreshLive = () => {
    if (!userCoords) {
      requestLocation();
      return;
    }
    fetchHospitals(userCoords.lat, userCoords.lon, {
      radiusKm,
      specialty,
      apiKey: customApiKey,
    });
  };

  const filtered = hospitals.filter((h) =>
    (h.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (h.address || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getDirectionsUrl = (h) =>
    h.maps_url || `https://www.google.com/maps/dir/?api=1&destination=${h.latitude},${h.longitude}`;

  return (
    <div className="min-h-screen bg-bg-base pb-12">
      {/* Halden Editorial Header */}
      <div className="themed-surface halden-editorial-header border-x-0 border-t-0 py-10 px-6 relative overflow-hidden">
        <div className="max-w-5xl mx-auto relative z-10">
          <div className="flex items-center gap-2 opacity-70 text-xs sm:text-sm font-medium mb-4">
            <Link to="/" className="hover:text-brand transition-colors">Home</Link>
            <span>/</span>
            <span className="font-semibold">Find Hospitals</span>
          </div>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 themed-card mosaic-glass-card rounded-2xl flex items-center justify-center flex-shrink-0">
                <Hospital className="w-7 h-7 text-brand" />
              </div>
              <div>
                <span className="font-metric-urban text-[10px] font-bold uppercase tracking-[0.18em] opacity-65 block mb-0.5">
                  REAL-TIME HOSPITAL API CONNECTOR
                </span>
                <h1 className="font-display-serif text-3xl md:text-4xl font-semibold">Nearest Hospitals &amp; Clinics</h1>
                <p className="opacity-75 text-xs sm:text-sm mt-1">
                  Live Google Places / Hospital Directory API · Overpass live fallback · Direct GPS navigation
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
                  connectionMeta?.real_time_api_key_configured || serverStatus?.real_time_api_key_configured || customApiKey.trim()
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                {connectionMeta?.provider || (serverStatus?.real_time_api_key_configured ? 'Hospital Live API Ready' : 'Overpass Live Mode')}
              </span>

              <button
                type="button"
                onClick={() => setShowKeyInput((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border border-border-subtle bg-bg-surface hover:bg-bg-surface-hover cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-indigo-500" />
                {showKeyInput ? 'Hide API Key' : 'Hospital API Key'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Live API Key + Specialty / Radius Controls */}
        <div className="themed-card mosaic-glass-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {SPECIALTY_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSpecialty(f.id);
                    if (userCoords) {
                      fetchHospitals(userCoords.lat, userCoords.lon, {
                        radiusKm,
                        specialty: f.id,
                        apiKey: customApiKey,
                      });
                    }
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                    specialty === f.id
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-bg-base text-text-muted border-border-subtle hover:border-indigo-400'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                aria-label="Search radius in km"
                className="px-3 py-1.5 rounded-xl border border-border-subtle bg-bg-base text-xs font-bold text-text-main"
              >
                <option value={5}>5 km radius</option>
                <option value={10}>10 km radius</option>
                <option value={25}>25 km radius</option>
              </select>

              <button
                type="button"
                onClick={handleRefreshLive}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh Live
              </button>
            </div>
          </div>

          {showKeyInput && (
            <div className="pt-2 border-t border-border-subtle flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">
                  Google Places API Key (session-only, enables live Open Now, ratings &amp; verified hospital contacts)
                </label>
                <input
                  type="password"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder="Paste AIza... Google Places API key or configure GOOGLE_PLACES_API_KEY on backend"
                  className="w-full px-3.5 py-2 rounded-xl border border-border-subtle bg-bg-base text-xs text-text-main focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={handleRefreshLive}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
              >
                Connect &amp; Fetch Real Data
              </button>
            </div>
          )}

          {connectionMeta?.fallback_note && (
            <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
              {connectionMeta.fallback_note}
            </p>
          )}
          {connectionMeta?.fetched_at && (
            <p className="text-[11px] text-text-muted flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Last synced: {new Date(connectionMeta.fetched_at).toLocaleString()} · Source: {connectionMeta.provider}
            </p>
          )}
        </div>

        {/* Status / Request Button */}
        {(locationStatus === 'idle' || locationStatus === 'denied') && (
          <div className="themed-card mosaic-glass-card rounded-2xl p-8 text-center">
            <div className="w-16 h-16 bg-blue-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Navigation className="w-8 h-8 text-blue-500" />
            </div>
            <h2 className="font-display-serif text-xl font-semibold text-text-main mb-2">Enable Location Access</h2>
            <p className="text-text-muted text-sm mb-6 max-w-md mx-auto">
              Allow location access to find real hospitals and clinics nearest to your current GPS position.
            </p>
            <button
              onClick={requestLocation}
              className="inline-flex items-center gap-2 bg-indigo-600 text-white font-bold px-8 py-3 rounded-full hover:bg-indigo-700 transition shadow-lg cursor-pointer"
            >
              <Navigation className="w-4 h-4" /> Use My Location
            </button>
            {locationStatus === 'denied' && (
              <p className="text-rose-500 text-sm mt-3 font-medium">Location was denied. Please allow it in your browser settings.</p>
            )}
          </div>
        )}

        {locationStatus === 'requesting' && (
          <div className="themed-card mosaic-glass-card rounded-2xl p-8 text-center">
            <Loader2 className="w-10 h-10 text-blue-500 animate-spin mx-auto mb-3" />
            <p className="text-text-main font-medium">Detecting your location…</p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-xl px-5 py-4">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="font-medium text-sm">{error}</span>
          </div>
        )}

        {/* Search + Stats bar */}
        {hospitals.length > 0 && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input
                type="text"
                placeholder="Search hospitals by name or address…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3 rounded-xl border border-border-subtle bg-bg-surface text-text-main shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
            <div className="themed-card mosaic-glass-card flex items-center gap-2 text-sm font-semibold text-text-muted rounded-xl px-4 py-3 whitespace-nowrap">
              <MapPin className="w-4 h-4 text-indigo-500" />
              {filtered.length} facilities found within {radiusKm} km
            </div>
          </div>
        )}

        {/* Loading spinner */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-16 h-16 rounded-full bg-indigo-500/10 flex items-center justify-center mb-4">
              <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
            </div>
            <p className="text-text-main font-medium">Fetching real-time hospital data…</p>
            <p className="text-text-muted text-sm mt-1">Searching within {radiusKm} km radius</p>
          </div>
        )}

        {/* Hospital Cards */}
        {!loading && filtered.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filtered.map((hospital, idx) => (
              <div
                key={hospital.id || idx}
                className="themed-card mosaic-glass-card group rounded-2xl overflow-hidden"
              >
                <div className="flex items-center justify-between px-5 pt-5 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center flex-shrink-0">
                      <Hospital className="w-5 h-5 text-brand" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display-serif font-semibold text-text-main text-base leading-tight group-hover:text-indigo-500 transition-colors line-clamp-1">
                        {hospital.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <span className="text-xs text-text-muted font-medium">{hospital.type || 'Healthcare Facility'}</span>
                        {hospital.open_now === true && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            Open Now
                          </span>
                        )}
                        {hospital.open_now === false && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                            Closed
                          </span>
                        )}
                        {hospital.emergency === 'yes' && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                            Emergency
                          </span>
                        )}
                        {hospital.rating && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-500">
                            <Star className="w-3 h-3 fill-amber-500" /> {hospital.rating}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="bg-indigo-500/10 text-indigo-600 dark:text-cyan-300 text-xs font-metric-urban font-bold px-3 py-1 rounded-full border border-indigo-500/20 whitespace-nowrap flex-shrink-0 ml-2">
                    {hospital.distance_km} km
                  </span>
                </div>

                <div className="px-5 pb-5 space-y-2.5">
                  {hospital.address && (
                    <p className="flex items-start gap-2 text-xs text-text-muted">
                      <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 opacity-70" />
                      <span>{hospital.address}</span>
                    </p>
                  )}

                  {hospital.phone && hospital.phone !== 'Not available' && (
                    <a
                      href={`tel:${hospital.phone}`}
                      className="flex items-center gap-2 text-sm text-text-muted hover:text-indigo-500 transition-colors"
                    >
                      <Phone className="w-4 h-4 opacity-70" />
                      <span className="font-medium">{hospital.phone}</span>
                    </a>
                  )}

                  {hospital.website && (
                    <a
                      href={hospital.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 text-sm text-text-muted hover:text-indigo-500 transition-colors"
                    >
                      <Globe className="w-4 h-4 opacity-70" />
                      <span className="font-medium truncate">{hospital.website}</span>
                    </a>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      {hospital.data_source || connectionMeta?.provider || 'Live'}
                    </span>
                  </div>

                  <a
                    href={getDirectionsUrl(hospital)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full mt-2 py-2.5 rounded-full bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold hover:opacity-90 transition-all"
                  >
                    <Navigation className="w-3.5 h-3.5" /> Get Directions
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && locationStatus === 'found' && filtered.length === 0 && !error && (
          <div className="themed-card mosaic-glass-card rounded-2xl p-10 text-center">
            <Hospital className="w-12 h-12 text-text-muted opacity-50 mx-auto mb-4" />
            <h3 className="font-bold text-text-main mb-2">No hospitals found</h3>
            <p className="text-text-muted text-sm">Try expanding the radius or switching specialty filter.</p>
          </div>
        )}
      </div>
    </div>
  );
}
