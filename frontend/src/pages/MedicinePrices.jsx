import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useLocation } from '../hooks/useLocation';
import { useMedicineRecommendation } from '../hooks/useMedicineRecommendation';
import { useDeliveryTracking } from '../hooks/useDeliveryTracking';
import { getNearbyPharmaciesFromAll } from '../services/pharmacy';

// Reusable components
import LocationBanner from '../components/medicine/LocationBanner';
import MedicineRecommendationCard from '../components/medicine/MedicineRecommendationCard';
import PharmacyCard from '../components/medicine/PharmacyCard';
import DeliveryTracker from '../components/medicine/DeliveryTracker';
import EmergencyMode from '../components/medicine/EmergencyMode';
import MedicineReminder from '../components/medicine/MedicineReminder';

import {
  Sparkles, Bell, MapPin, Pill, ArrowUpRight, ShieldCheck,
  AlertCircle, RefreshCw, Navigation, Search, CheckCircle2
} from 'lucide-react';

const TERRAELIX_PILLARS = [
  {
    id: 'report-matched',
    tag: '01 · REPORT-MATCHED',
    title: 'Grounded in Your Biomarkers',
    desc: 'Recommendations derive strictly from your parsed clinical reports—never generic guesswork.',
  },
  {
    id: 'transparent-pricing',
    tag: '02 · TRANSPARENT PRICING',
    title: 'Compare Formulations & Generics',
    desc: 'Inspect Rx vs OTC status, dosage schedules, warnings, and generic options in INR (₹).',
  },
  {
    id: 'live-dispatch',
    tag: '03 · LOCAL DISPATCH',
    title: 'GPS Retail Pharmacy Mapping',
    desc: 'Locate nearby licensed pharmacies around your detected coordinates with live order tracking.',
  },
];

export default function MedicinePrices() {
  const location = useLocation();
  const { recommendations, loading, hasData, refresh } = useMedicineRecommendation();
  const tracking = useDeliveryTracking();

  const [nearbyPharmacies, setNearbyPharmacies] = useState([]);
  const [loadingPharmacies, setLoadingPharmacies] = useState(false);
  const [showEmergency, setShowEmergency] = useState(false);
  const [showReminders, setShowReminders] = useState(false);
  const [rxFilter, setRxFilter] = useState('all'); // all | otc | rx
  const [searchTerm, setSearchTerm] = useState('');
  const [activePillar, setActivePillar] = useState(0);
  const [pillarPaused, setPillarPaused] = useState(false);

  // Auto-rotate TerraElix highlight strip (pauses on hover/focus & reduced-motion)
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || pillarPaused) return;

    const timer = setInterval(() => {
      setActivePillar((prev) => (prev + 1) % TERRAELIX_PILLARS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [pillarPaused]);

  // Load nearby pharmacies when coordinates are updated
  useEffect(() => {
    let active = true;
    if (location.coords) {
      Promise.resolve()
        .then(() => {
          if (active) setLoadingPharmacies(true);
          return getNearbyPharmaciesFromAll(location.coords.lat, location.coords.lon);
        })
        .then((data) => {
          if (active) setNearbyPharmacies(data.slice(0, 4));
        })
        .catch((e) => console.error(e))
        .finally(() => {
          if (active) setLoadingPharmacies(false);
        });
    } else {
      Promise.resolve().then(() => {
        if (active) setNearbyPharmacies([]);
      });
    }
    return () => { active = false; };
  }, [location.coords]);

  const filteredRecommendations = useMemo(() => {
    let list = recommendations;
    if (rxFilter === 'rx') {
      list = list.filter((d) => !!d.prescription_required);
    } else if (rxFilter === 'otc') {
      list = list.filter((d) => !d.prescription_required);
    }
    const q = searchTerm.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (d) =>
        (d.name || '').toLowerCase().includes(q) ||
        (d.generic_name || '').toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q)
    );
  }, [recommendations, rxFilter, searchTerm]);

  const handlePlaceOrder = (drug) => {
    tracking.startTracking({
      medicine: {
        id: drug.name,
        name: drug.name,
        price: drug.price_inr,
        provider: drug.nearby_pharmacy,
      },
      timestamp: new Date().toISOString(),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const mapLat = location.coords?.lat || 28.6139;
  const mapLon = location.coords?.lon || 77.2090;
  const mapEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${mapLon - 0.02}%2C${mapLat - 0.02}%2C${mapLon + 0.02}%2C${mapLat + 0.02}&layer=mapnik&marker=${mapLat}%2C${mapLon}`;

  return (
    <div className="min-h-screen pb-20 bg-bg-base px-4 sm:px-6 max-w-7xl mx-auto pt-6 space-y-8">
      {/* ─── TerraElix Storefront Hero ────────────────────────────────── */}
      <section className="themed-surface terraelix-stage rounded-3xl p-6 md:p-10 relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <span
              className="inline-flex items-center gap-1.5 font-metric-urban text-[10px] font-extrabold uppercase tracking-[0.18em] px-3.5 py-1.5 rounded-full"
              style={{
                backgroundColor: 'rgba(45, 90, 67, 0.12)',
                color: 'var(--terraelix-accent)',
              }}
            >
              <Sparkles className="w-3.5 h-3.5" /> TerraElix Care Dispensary · Clinical Pharmacy
            </span>
            <h1 className="font-display-serif text-3xl sm:text-4xl font-semibold tracking-tight flex items-center gap-3">
              <Pill className="w-8 h-8 flex-shrink-0" style={{ color: 'var(--terraelix-accent)' }} />
              <span>AI Medicine &amp; Pharmacy Guide</span>
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--terraelix-muted)' }}>
              Review clinician-aligned formulations matched to your uploaded medical reports, compare generic options, and locate licensed nearby retail pharmacies.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/analysis"
              className="terraelix-pill-cta rounded-full px-5 py-2.5 text-xs font-bold inline-flex items-center gap-1.5"
            >
              Analyze Report First <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={refresh}
              className="themed-card terraelix-card rounded-full px-4 py-2.5 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        {/* Multi-panel Bento Quality & Highlight Strip */}
        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8"
          onMouseEnter={() => setPillarPaused(true)}
          onMouseLeave={() => setPillarPaused(false)}
          onFocus={() => setPillarPaused(true)}
          onBlur={() => setPillarPaused(false)}
        >
          {TERRAELIX_PILLARS.map((pillar, idx) => {
            const isSelected = activePillar === idx;
            return (
              <button
                key={pillar.id}
                type="button"
                onClick={() => setActivePillar(idx)}
                className={`themed-card terraelix-card text-left rounded-2xl p-4 cursor-pointer transition-all ${
                  isSelected ? 'ring-2 ring-[var(--terraelix-accent)]' : 'opacity-85 hover:opacity-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className="font-metric-urban text-[10px] font-extrabold uppercase tracking-[0.16em]"
                    style={{ color: 'var(--terraelix-accent)' }}
                  >
                    {pillar.tag}
                  </span>
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--terraelix-accent)' }} />}
                </div>
                <h2 className="font-display-serif text-base font-semibold">{pillar.title}</h2>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--terraelix-muted)' }}>
                  {pillar.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setShowEmergency(true)}
            className="flex items-center gap-2 bg-brand hover:bg-brand-dark text-white font-extrabold px-5 py-2.5 rounded-full transition text-xs uppercase tracking-wider cursor-pointer"
          >
            Emergency Support <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowReminders(!showReminders)}
            className={`flex items-center gap-2 font-bold px-5 py-2.5 rounded-full transition text-xs border cursor-pointer ${
              showReminders
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                : 'themed-card mosaic-glass-card text-text-main'
            }`}
          >
            <Bell className="w-4 h-4" /> Pill Reminders
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-text-muted">
          <ShieldCheck className="w-4 h-4 text-emerald-500" /> Educational pricing &amp; safety reference
        </span>
      </div>

      {/* Live tracking overlay if active */}
      <DeliveryTracker tracking={tracking} />

      {/* Collapsible Action Widgets */}
      {showReminders && <MedicineReminder />}

      {/* Location Access Banner */}
      <LocationBanner location={location} />

      {/* Clinical Disclaimer Block */}
      {hasData && (
        <div className="themed-card mosaic-glass-card rounded-2xl p-4 sm:p-5 flex gap-3 text-xs text-text-main">
          <AlertCircle className="w-5 h-5 text-brand flex-shrink-0 mt-0.5" />
          <p className="leading-relaxed font-medium">
            <strong>Clinical Safety Notice:</strong> These recommendations are generated from your uploaded health records and are for informational purposes only. Consult a licensed doctor before starting, stopping, or changing any medication.
          </p>
        </div>
      )}

      {/* Recommendations Cards Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="font-metric-urban text-[10px] font-bold text-text-muted uppercase tracking-widest block">
              Dispensary Catalog
            </span>
            <h2 className="font-display-serif text-xl font-semibold text-text-main">
              Recommended Formulations
            </h2>
          </div>

          {hasData && recommendations.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'all', label: `All (${recommendations.length})` },
                { key: 'otc', label: 'OTC' },
                { key: 'rx', label: 'Rx Required' },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setRxFilter(pill.key)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                    rxFilter === pill.key
                      ? 'terraelix-pill-cta'
                      : 'themed-card mosaic-glass-card text-text-muted hover:text-text-main'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter medicines..."
                  aria-label="Filter recommended formulations"
                  className="pl-8 pr-3 py-1.5 text-xs rounded-full border border-border-subtle bg-bg-surface text-text-main outline-none focus:border-brand-primary"
                />
              </div>
            </div>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="themed-card mosaic-glass-card rounded-2xl p-6 space-y-4">
                <div className="skeleton h-5 w-1/3" />
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-5/6" />
              </div>
            ))}
          </div>
        ) : !hasData ? (
          <div className="themed-card mosaic-glass-card border-dashed rounded-3xl p-12 text-center max-w-xl mx-auto space-y-4">
            <AlertCircle className="w-12 h-12 text-brand/50 mx-auto" />
            <h3 className="font-display-serif font-semibold text-text-main text-xl">No Recommendations Available Yet</h3>
            <p className="text-xs text-text-muted max-w-sm mx-auto leading-relaxed">
              Upload a medical report or complete an AI health analysis to receive personalized medicine recommendations.
            </p>
            <Link
              to="/analysis"
              className="terraelix-pill-cta inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full text-xs font-bold"
            >
              Upload Medical PDF <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : filteredRecommendations.length === 0 ? (
          <div className="themed-card mosaic-glass-card rounded-2xl p-8 text-center text-xs text-text-muted">
            No recommendations match your active filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredRecommendations.map((drug) => (
              <MedicineRecommendationCard
                key={drug.name}
                drug={drug}
                onOrder={handlePlaceOrder}
              />
            ))}
          </div>
        )}
      </section>

      {/* Map Section */}
      <div className="themed-card mosaic-glass-card rounded-3xl p-6">
        <div className="flex items-center gap-2 mb-4">
          <MapPin className="w-5 h-5 text-brand" />
          <h3 className="font-display-serif font-semibold text-base text-text-main">Pharmacy Dispatch Mapping</h3>
        </div>
        <div className="w-full h-80 rounded-2xl overflow-hidden border border-border-subtle relative">
          <iframe
            title="OpenStreetMap Location Viewer"
            width="100%"
            height="100%"
            frameBorder="0"
            marginHeight="0"
            marginWidth="0"
            src={mapEmbedUrl}
            style={{ border: 0 }}
          />
          <div className="absolute bottom-3 right-3 bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm border border-border-subtle text-[10px] text-text-main px-2.5 py-1.5 rounded-lg font-bold shadow-sm flex items-center gap-1.5">
            <Navigation className="w-3.5 h-3.5 text-brand" /> Active Location Tracking Enabled
          </div>
        </div>
      </div>

      {/* Nearby Pharmacies Section */}
      {location.coords && (
        <div className="space-y-4">
          <span className="font-metric-urban text-[10px] font-bold text-text-muted uppercase tracking-widest block">
            Nearby Physical Retail Partners
          </span>
          {loadingPharmacies ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="themed-card mosaic-glass-card rounded-2xl p-5 space-y-2">
                  <div className="skeleton h-4 w-3/4" />
                  <div className="skeleton h-3 w-1/2" />
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {nearbyPharmacies.map((store) => (
                <PharmacyCard
                  key={store.id}
                  pharmacy={store}
                  onOrder={() => handlePlaceOrder({ name: 'Prescription Order', providerId: store.providerId, price_inr: 0 })}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Emergency Mode Modal Overlay */}
      <EmergencyMode isOpen={showEmergency} onClose={() => setShowEmergency(false)} />
    </div>
  );
}
