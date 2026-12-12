import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Phone, Globe, Loader2, Navigation, AlertCircle, Hospital, Search } from 'lucide-react';
import apiService from '../services/api';

export default function HospitalFinder() {
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [locationStatus, setLocationStatus] = useState('idle'); // idle | requesting | denied | found
  const [, setUserCoords] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchHospitals = useCallback(async (lat, lon) => {
    setLoading(true);
    setError('');
    try {
      const data = await apiService.getNearbyHospitals(lat, lon);
      setHospitals(data.hospitals || []);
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
        fetchHospitals(latitude, longitude);
      },
      () => {
        setLocationStatus('denied');
        setError('Location access denied. Please allow location access and try again.');
      }
    );
  }, [fetchHospitals]);

  // Auto-request on mount
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) requestLocation();
    });
    return () => { active = false; };
  }, [requestLocation]);

  const filtered = hospitals.filter(h =>
    h.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getDirectionsUrl = (h) =>
    `https://www.google.com/maps/dir/?api=1&destination=${h.latitude},${h.longitude}`;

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
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 themed-card mosaic-glass-card rounded-2xl flex items-center justify-center flex-shrink-0">
              <Hospital className="w-7 h-7 text-brand" />
            </div>
            <div>
              <span className="font-metric-urban text-[10px] font-bold uppercase tracking-[0.18em] opacity-65 block mb-0.5">
                LIVE GPS FACILITY LOCATOR
              </span>
              <h1 className="font-display-serif text-3xl md:text-4xl font-semibold">Nearest Hospitals &amp; Clinics</h1>
              <p className="opacity-75 text-xs sm:text-sm mt-1">Real-time GPS search · Live distance calculation · Direct navigation</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">

        {/* Status / Request Button */}
        {locationStatus === 'idle' || locationStatus === 'denied' ? (
          <div className="themed-card mosaic-glass-card rounded-2xl p-8 text-center mb-8">
            <div className="w-16 h-16 bg-blue-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Navigation className="w-8 h-8 text-blue-500" />
            </div>
            <h2 className="font-display-serif text-xl font-semibold text-text-main mb-2">Enable Location Access</h2>
            <p className="text-text-muted text-sm mb-6 max-w-md mx-auto">
              Allow location access to find hospitals and clinics nearest to your current position, with real distances calculated instantly.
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
        ) : locationStatus === 'requesting' ? (
          <div className="themed-card mosaic-glass-card rounded-2xl p-8 text-center mb-8">
            <Loader2 className="w-10 h-10 text-blue-500 animate-spin mx-auto mb-3" />
            <p className="text-text-main font-medium">Detecting your location…</p>
          </div>
        ) : null}

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 rounded-xl px-5 py-4 mb-6">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span className="font-medium text-sm">{error}</span>
          </div>
        )}

        {/* Search + Stats bar */}
        {hospitals.length > 0 && (
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-6">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
              <input
                type="text"
                placeholder="Search hospitals by name…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-11 pr-4 py-3 rounded-xl border border-border-subtle bg-bg-surface text-text-main shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
              />
            </div>
            <div className="themed-card mosaic-glass-card flex items-center gap-2 text-sm font-semibold text-text-muted rounded-xl px-4 py-3 whitespace-nowrap">
              <MapPin className="w-4 h-4 text-indigo-500" />
              {filtered.length} hospitals found nearby
            </div>
          </div>
        )}

        {/* Loading spinner */}
        {loading && (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-16 h-16 rounded-full bg-indigo-500/10 flex items-center justify-center mb-4">
              <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
            </div>
            <p className="text-text-main font-medium">Finding hospitals near you…</p>
            <p className="text-text-muted text-sm mt-1">Searching within 10 km radius</p>
          </div>
        )}

        {/* Hospital Cards (Mosaic Glass) */}
        {!loading && filtered.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filtered.map((hospital, idx) => (
              <div
                key={hospital.id || idx}
                className="themed-card mosaic-glass-card group rounded-2xl overflow-hidden"
              >
                {/* Distance badge */}
                <div className="flex items-center justify-between px-5 pt-5 pb-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-rose-500/10 flex items-center justify-center flex-shrink-0">
                      <Hospital className="w-5 h-5 text-brand" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display-serif font-semibold text-text-main text-base leading-tight group-hover:text-indigo-500 transition-colors line-clamp-1">
                        {hospital.name}
                      </h3>
                      <span className="text-xs text-text-muted font-medium">Healthcare Facility</span>
                    </div>
                  </div>
                  <span className="bg-indigo-500/10 text-indigo-600 dark:text-cyan-300 text-xs font-metric-urban font-bold px-3 py-1 rounded-full border border-indigo-500/20 whitespace-nowrap flex-shrink-0 ml-2">
                    {hospital.distance_km} km
                  </span>
                </div>

                <div className="px-5 pb-5 space-y-3">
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

                  <a
                    href={getDirectionsUrl(hospital)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full mt-3 py-2.5 rounded-full bg-slate-900 dark:bg-indigo-600 text-white text-xs font-bold hover:opacity-90 transition-all"
                  >
                    <Navigation className="w-3.5 h-3.5" /> Get Directions
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Empty state when no hospitals found */}
        {!loading && locationStatus === 'found' && filtered.length === 0 && !error && (
          <div className="themed-card mosaic-glass-card rounded-2xl p-10 text-center">
            <Hospital className="w-12 h-12 text-text-muted opacity-50 mx-auto mb-4" />
            <h3 className="font-bold text-text-main mb-2">No hospitals found</h3>
            <p className="text-text-muted text-sm">Try clearing your search or expanding the radius.</p>
          </div>
        )}
      </div>
    </div>
  );
}
