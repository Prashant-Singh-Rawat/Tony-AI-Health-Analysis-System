import { useState } from 'react';
import {
  Heart, Sun, Activity, MessageCircleHeart, CheckCircle2,
  Sparkles, Footprints, ArrowUpRight, Wifi, Battery
} from 'lucide-react';

/**
 * Framed mobile device bezel inspired by the Christ Family Church companion layout:
 * warm earthy linen/terracotta/olive palette, clean status bar + notch, responsive stacking < 900px.
 */
export function DeviceFrame({ label, children }) {
  return (
    <div className="flex flex-col items-center gap-3 w-full">
      <div className="device-bezel mx-auto">
        <div className="themed-surface church-mockup-surface rounded-[28px] overflow-hidden border border-black/10">
          {/* Status bar + Notch */}
          <div className="px-5 pt-2.5 pb-2 flex items-center justify-between text-[10px] font-metric-urban font-bold opacity-80">
            <span>9:41</span>
            <div className="w-16 h-4 rounded-full bg-[#1C1815]" aria-hidden="true" />
            <span className="inline-flex items-center gap-1">
              <Wifi className="w-3 h-3" />
              <Battery className="w-3.5 h-3.5" />
            </span>
          </div>

          {/* Screen Body */}
          <div className="px-4 pb-5 pt-2 space-y-3">{children}</div>
        </div>
      </div>
      {label && (
        <span className="font-metric-urban text-[11px] font-bold uppercase tracking-[0.16em] text-text-muted">
          {label}
        </span>
      )}
    </div>
  );
}

/**
 * Interactive Mobile Companion Showcase for PatientCorner.jsx
 * Stacks cleanly below 900px, displays Mental-Health Check-In, Guided Care Prompts, and Daily Habit Check.
 */
export function MobileCompanionShowcase() {
  const [selectedMood, setSelectedMood] = useState('Calm');
  const [checkedHabits, setCheckedHabits] = useState(['10-min mindful walk', 'Evening hydration']);

  const toggleHabit = (habit) => {
    setCheckedHabits((prev) =>
      prev.includes(habit) ? prev.filter((h) => h !== habit) : [...prev, habit]
    );
  };

  return (
    <section
      aria-label="Mobile Care Companion Preview"
      className="themed-surface church-mockup-surface rounded-3xl p-6 md:p-10 border border-border-subtle space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <span
            className="inline-flex items-center gap-1.5 font-metric-urban text-[10px] font-extrabold uppercase tracking-[0.18em] px-3 py-1 rounded-full"
            style={{
              backgroundColor: 'rgba(182, 109, 72, 0.16)',
              color: 'var(--church-terracotta)',
            }}
          >
            <Heart className="w-3.5 h-3.5" /> Mobile Care Companion · Interactive Preview
          </span>
          <h2 className="font-display-serif text-2xl sm:text-3xl font-semibold tracking-tight">
            Daily Check-Ins & Guided Care in Your Pocket
          </h2>
          <p className="text-xs sm:text-sm opacity-75 leading-relaxed">
            Designed with calm, tactile contrast for daily mental-health reflections, care prompts, and gentle movement habits across mobile and desktop viewports.
          </p>
        </div>
        <span className="font-metric-urban text-[11px] font-bold uppercase tracking-[0.14em] opacity-65">
          Illustrative Companion UI
        </span>
      </div>

      {/* Responsive grid: 1 column below 900px, 3 columns above 900px */}
      <div className="grid grid-cols-1 min-[901px]:grid-cols-3 gap-8 items-start">
        {/* Device 1: Mental-Health Check-In */}
        <DeviceFrame label="01 · Mental-Health Check-In">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-metric-urban text-[9px] font-bold uppercase tracking-[0.16em] opacity-65">
                MORNING REFLECTION
              </p>
              <h3 className="font-display-serif text-base font-semibold">How is your mind today?</h3>
            </div>
            <Sun className="w-4 h-4" style={{ color: 'var(--church-terracotta)' }} />
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1">
            {['Calm', 'Steady', 'Tense'].map((mood) => {
              const active = selectedMood === mood;
              return (
                <button
                  key={mood}
                  type="button"
                  onClick={() => setSelectedMood(mood)}
                  className="py-2 rounded-xl text-[11px] font-semibold transition-colors cursor-pointer border"
                  style={{
                    backgroundColor: active ? 'var(--church-olive)' : 'rgba(255,255,255,0.55)',
                    color: active ? '#FFFFFF' : 'var(--church-espresso)',
                    borderColor: active ? 'var(--church-olive)' : 'rgba(46,39,32,0.12)',
                  }}
                >
                  {mood}
                </button>
              );
            })}
          </div>

          <div
            className="rounded-2xl p-3.5 space-y-1.5 border"
            style={{
              backgroundColor: 'rgba(182, 109, 72, 0.10)',
              borderColor: 'rgba(182, 109, 72, 0.25)',
            }}
          >
            <p className="font-metric-urban text-[9px] font-bold uppercase tracking-[0.15em]" style={{ color: 'var(--church-terracotta)' }}>
              BREATHING CUE · {selectedMood.toUpperCase()}
            </p>
            <p className="text-[11px] leading-relaxed opacity-85">
              4-second inhale, 6-second exhale for three calm cycles before checking today&apos;s vitals.
            </p>
          </div>
        </DeviceFrame>

        {/* Device 2: Guided Care Prompts */}
        <DeviceFrame label="02 · Guided Care Prompts">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-metric-urban text-[9px] font-bold uppercase tracking-[0.16em] opacity-65">
                TELEHEALTH PREP
              </p>
              <h3 className="font-display-serif text-base font-semibold">Doctor Visit Guide</h3>
            </div>
            <MessageCircleHeart className="w-4 h-4" style={{ color: 'var(--church-olive)' }} />
          </div>

          <div className="space-y-2">
            {[
              'Ask about fasting lipid target ranges',
              'Review blood pressure log timing',
              'Confirm next CBC follow-up window',
            ].map((prompt) => (
              <div
                key={prompt}
                className="rounded-xl p-2.5 text-[11px] font-medium border flex items-center justify-between gap-2"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.6)',
                  borderColor: 'rgba(46,39,32,0.10)',
                }}
              >
                <span className="leading-snug">{prompt}</span>
                <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0 opacity-60" />
              </div>
            ))}
          </div>
        </DeviceFrame>

        {/* Device 3: Daily Habit & Movement */}
        <DeviceFrame label="03 · Daily Habit Check">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-metric-urban text-[9px] font-bold uppercase tracking-[0.16em] opacity-65">
                GENTLE ROUTINE
              </p>
              <h3 className="font-display-serif text-base font-semibold">Care Checklist</h3>
            </div>
            <Footprints className="w-4 h-4" style={{ color: 'var(--church-terracotta)' }} />
          </div>

          <div className="space-y-2">
            {[
              '10-min mindful walk',
              'Evening hydration',
              'Medication check-in',
            ].map((habit) => {
              const checked = checkedHabits.includes(habit);
              return (
                <button
                  key={habit}
                  type="button"
                  onClick={() => toggleHabit(habit)}
                  className="w-full text-left rounded-xl p-2.5 text-[11px] font-semibold border flex items-center gap-2.5 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: checked ? 'rgba(78, 98, 71, 0.14)' : 'rgba(255,255,255,0.55)',
                    borderColor: checked ? 'var(--church-olive)' : 'rgba(46,39,32,0.10)',
                  }}
                >
                  <CheckCircle2
                    className="w-4 h-4 flex-shrink-0"
                    style={{ color: checked ? 'var(--church-olive)' : 'rgba(46,39,32,0.35)' }}
                  />
                  <span className={checked ? 'line-through opacity-75' : ''}>{habit}</span>
                </button>
              );
            })}
          </div>
        </DeviceFrame>
      </div>
    </section>
  );
}

/**
 * Compact framed mobile prompt card for Chat.jsx sidebar.
 */
export function ChatMobileCompanionCard({ agentName, prompts = [], onSelectPrompt }) {
  return (
    <DeviceFrame label="Mobile Prompt Companion">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-metric-urban text-[9px] font-bold uppercase tracking-[0.16em] opacity-65">
            GUIDED CHECK-IN
          </p>
          <h4 className="font-display-serif text-sm font-semibold truncate max-w-[175px]">
            {agentName}
          </h4>
        </div>
        <Sparkles className="w-4 h-4" style={{ color: 'var(--church-terracotta)' }} />
      </div>

      <p className="text-[11px] opacity-75 leading-relaxed">
        Tap a gentle care prompt to start a guided conversation:
      </p>

      <div className="space-y-1.5">
        {prompts.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onSelectPrompt?.(p)}
            className="w-full text-left rounded-xl p-2.5 text-[11px] font-semibold border flex items-center justify-between gap-2 cursor-pointer transition-transform hover:-translate-y-0.5"
            style={{
              backgroundColor: 'rgba(255,255,255,0.65)',
              borderColor: 'rgba(46,39,32,0.12)',
            }}
          >
            <span className="line-clamp-2">{p}</span>
            <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0 opacity-60" />
          </button>
        ))}
      </div>
    </DeviceFrame>
  );
}

/**
 * Live framed mobile companion card for WorkoutTracker.jsx synced with real tracker state.
 */
export function WorkoutMobileCompanionCard({ status, workoutType, formattedTime, distanceKm, pace }) {
  return (
    <DeviceFrame label="Mobile Companion Sync">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-metric-urban text-[9px] font-bold uppercase tracking-[0.16em] opacity-65">
            DAILY MOVEMENT
          </p>
          <h4 className="font-display-serif text-base font-semibold capitalize">
            {workoutType} Session
          </h4>
        </div>
        <span
          className="font-metric-urban text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full"
          style={{
            backgroundColor: status === 'tracking' ? 'var(--church-olive)' : 'rgba(182, 109, 72, 0.16)',
            color: status === 'tracking' ? '#FFFFFF' : 'var(--church-terracotta)',
          }}
        >
          {status}
        </span>
      </div>

      <div
        className="rounded-2xl p-3.5 text-center border space-y-1"
        style={{
          backgroundColor: 'rgba(255,255,255,0.65)',
          borderColor: 'rgba(46,39,32,0.12)',
        }}
      >
        <p className="font-metric-urban text-[9px] font-bold uppercase tracking-[0.16em] opacity-60">
          ELAPSED DURATION
        </p>
        <p className="font-metric-urban text-2xl font-black tabular-nums">{formattedTime}</p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div
          className="rounded-xl p-2.5 border"
          style={{
            backgroundColor: 'rgba(255,255,255,0.55)',
            borderColor: 'rgba(46,39,32,0.10)',
          }}
        >
          <p className="font-metric-urban text-[9px] font-bold uppercase opacity-60">DISTANCE</p>
          <p className="font-metric-urban text-sm font-extrabold tabular-nums">{distanceKm} km</p>
        </div>
        <div
          className="rounded-xl p-2.5 border"
          style={{
            backgroundColor: 'rgba(255,255,255,0.55)',
            borderColor: 'rgba(46,39,32,0.10)',
          }}
        >
          <p className="font-metric-urban text-[9px] font-bold uppercase opacity-60">PACE</p>
          <p className="font-metric-urban text-sm font-extrabold tabular-nums">{pace} /km</p>
        </div>
      </div>

      <div className="flex items-center gap-2 text-[10px] opacity-75 pt-1">
        <Activity className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'var(--church-olive)' }} />
        <span>Synced with live GPS tracker</span>
      </div>
    </DeviceFrame>
  );
}
