import { ShieldAlert, HeartPulse, CheckCircle2, AlertTriangle } from 'lucide-react';
import { isClinicalTriageComplete } from '../../utils/clinicalTriage';

const SERIOUS_CONDITIONS = [
  { id: 'diabetes', label: 'Diabetes (Type 1 / Type 2)' },
  { id: 'heart_attack', label: 'Prior Heart Attack / CAD' },
  { id: 'hypertension', label: 'Severe Hypertension' },
  { id: 'stroke', label: 'Stroke / TIA History' },
  { id: 'kidney_disease', label: 'Kidney Disease (CKD)' },
  { id: 'liver_disease', label: 'Liver Disease' },
  { id: 'asthma_copd', label: 'Asthma / COPD' },
  { id: 'pregnancy', label: 'Pregnancy' },
];

const RED_FLAG_SYMPTOMS = [
  { id: 'active_chest_pain', label: 'Chest Pain / Tightness' },
  { id: 'shortness_of_breath', label: 'Shortness of Breath' },
  { id: 'fainting_dizziness', label: 'Fainting / Severe Dizziness' },
  { id: 'palpitations', label: 'Irregular Rapid Heartbeat' },
];

export default function ClinicalTriageStep({ intake, onChange, disabled = false }) {
  const toggleCondition = (id) => {
    if (disabled) return;
    const current = intake.serious_conditions || [];
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    onChange({
      ...intake,
      serious_conditions: next,
      confirmed_no_conditions: false,
    });
  };

  const toggleNoConditions = () => {
    if (disabled) return;
    onChange({
      ...intake,
      serious_conditions: [],
      confirmed_no_conditions: !intake.confirmed_no_conditions,
    });
  };

  const toggleSymptom = (id) => {
    if (disabled) return;
    const current = intake.red_flag_symptoms || [];
    const next = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];
    onChange({
      ...intake,
      red_flag_symptoms: next,
      confirmed_no_symptoms: false,
    });
  };

  const toggleNoSymptoms = () => {
    if (disabled) return;
    onChange({
      ...intake,
      red_flag_symptoms: [],
      confirmed_no_symptoms: !intake.confirmed_no_symptoms,
    });
  };

  const complete = isClinicalTriageComplete(intake);
  const hasAcuteRedFlag = (intake.red_flag_symptoms || []).length > 0;

  return (
    <div className="themed-card mosaic-glass-card rounded-2xl p-5 border border-indigo-500/20 space-y-4 text-left">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center flex-shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <p className="font-metric-urban text-[10px] font-black uppercase tracking-[0.16em] text-rose-500">
              Required Medical Triage · Step 02
            </p>
            <h3 className="font-display-serif text-base font-semibold text-text-main">
              Serious Condition &amp; Safety Check
            </h3>
          </div>
        </div>
        {complete && (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="w-3 h-3" /> Confirmed
          </span>
        )}
      </div>

      <p className="text-xs text-text-muted leading-relaxed">
        Before we generate any diet, exercise, or health tips, confirm whether you have any serious conditions (such as Diabetes or prior Heart Attack) or current warning symptoms.
      </p>

      {/* Serious Conditions */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-text-main">
          1. Pre-Existing Serious Conditions
        </p>
        <div className="flex flex-wrap gap-2">
          {SERIOUS_CONDITIONS.map((cond) => {
            const selected = (intake.serious_conditions || []).includes(cond.id);
            return (
              <button
                key={cond.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleCondition(cond.id)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                  selected
                    ? 'bg-rose-600 text-white border-rose-600 shadow-sm'
                    : 'bg-bg-base text-text-muted border-border-subtle hover:border-rose-400'
                }`}
              >
                {cond.label}
              </button>
            );
          })}
          <button
            type="button"
            disabled={disabled}
            onClick={toggleNoConditions}
            className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
              intake.confirmed_no_conditions
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-bg-base text-text-muted border-border-subtle hover:border-emerald-400'
            }`}
          >
            None of the above
          </button>
        </div>
      </div>

      {/* Urgent Red-Flag Symptoms */}
      <div className="space-y-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-text-main">
          2. Current Urgent Symptoms Right Now
        </p>
        <div className="flex flex-wrap gap-2">
          {RED_FLAG_SYMPTOMS.map((sym) => {
            const selected = (intake.red_flag_symptoms || []).includes(sym.id);
            return (
              <button
                key={sym.id}
                type="button"
                disabled={disabled}
                onClick={() => toggleSymptom(sym.id)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
                  selected
                    ? 'bg-amber-600 text-white border-amber-600 shadow-sm'
                    : 'bg-bg-base text-text-muted border-border-subtle hover:border-amber-400'
                }`}
              >
                {sym.label}
              </button>
            );
          })}
          <button
            type="button"
            disabled={disabled}
            onClick={toggleNoSymptoms}
            className={`text-xs font-semibold px-3 py-1.5 rounded-full border transition-all cursor-pointer ${
              intake.confirmed_no_symptoms
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-bg-base text-text-muted border-border-subtle hover:border-emerald-400'
            }`}
          >
            No urgent symptoms
          </button>
        </div>
      </div>

      {hasAcuteRedFlag && (
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            <strong>Urgent symptom noted:</strong> If you are experiencing severe chest pain or difficulty breathing right now, stop using automated tools and seek emergency hospital care immediately. Routine exercise plans will be paused for safety.
          </span>
        </div>
      )}

      {/* Optional Medications & Notes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">
            Current Medications (optional)
          </label>
          <input
            type="text"
            disabled={disabled}
            value={intake.medications || ''}
            onChange={(e) => onChange({ ...intake, medications: e.target.value })}
            placeholder="e.g., Metformin, Aspirin, Atorvastatin"
            className="w-full px-3 py-2 text-xs rounded-xl border border-border-subtle bg-bg-base text-text-main focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1">
            Additional Condition Notes (optional)
          </label>
          <input
            type="text"
            disabled={disabled}
            value={intake.notes || ''}
            onChange={(e) => onChange({ ...intake, notes: e.target.value })}
            placeholder="e.g., Recent stent 2025, fasting today"
            className="w-full px-3 py-2 text-xs rounded-xl border border-border-subtle bg-bg-base text-text-main focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {!complete && (
        <div className="flex items-center gap-2 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
          <HeartPulse className="w-3.5 h-3.5 flex-shrink-0" />
          <span>Select at least one option in both sections above (or confirm None) to unlock AI analysis.</span>
        </div>
      )}
    </div>
  );
}
