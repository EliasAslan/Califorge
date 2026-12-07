import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Check,
  ChevronRight,
  Download,
  Dumbbell,
  Moon,
  Palette,
  Play,
  Sun,
  Trash2,
  Upload,
  UserRound,
  Volume2,
  Vibrate,
  Wrench,
} from 'lucide-react';
import { loadSettings, saveSettings, loadActiveSession, loadAllProgramWeeks, loadProgramCycleStarts, restoreLocalState, clearLocalData } from '@/lib/storage';
import { COUNTDOWN_SOUNDS, previewRestCountdownSound, previewNotificationSound } from '@/lib/workoutFeedback';
import { requestNotificationPermission, getNotificationPermission, fireSessionReminder } from '@/lib/sessionReminders';
import { PROGRAM_LIST } from '@/lib/programData';
import { ACCENT_LIST, applyAppearance } from '@/lib/appearance';
import { useDeleteAllSessions, useDeleteAllCustomWorkouts } from '@/hooks/useTrainingData';
import { listCustomWorkouts, listSessions, listBodyweightEntries, replaceAllTrainingData, deleteAllBodyweightEntries } from '@/lib/localDatabase';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/use-toast';

const EQUIPMENT_OPTIONS = ['Parallettes', 'Rings', 'Pull-up bar', 'Resistance bands', 'Dumbbells', 'Backpack', 'Weight belt', 'Wall', 'Bench / stable chair', 'Step / box'];

export default function Profile() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(loadSettings());
  const [clearing, setClearing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const fileInputRef = useRef(null);
  const queryClient = useQueryClient();
  const { mutateAsync: deleteAllSessions } = useDeleteAllSessions();
  const { mutateAsync: deleteAllCustomWorkouts } = useDeleteAllCustomWorkouts();

  const update = (patch) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
    if ('theme' in patch || 'accent' in patch) applyAppearance(next);
  };

  const toggleNotifications = async (value) => {
    if (!value) {
      update({ notifications: false });
      return;
    }
    const permission = await requestNotificationPermission();
    if (permission === 'granted') {
      update({ notifications: true });
      toast({ title: 'Session reminders on', description: 'You will get a reminder with the notification sound on planned training days.' });
      return;
    }
    if (permission === 'unsupported') {
      toast({ title: 'Notifications not supported', description: 'This browser cannot show notifications. The in-app sound still works while APEX is open.', variant: 'destructive' });
    } else {
      toast({ title: 'Notifications blocked', description: 'Allow notifications in your browser settings, then turn reminders on again.', variant: 'destructive' });
    }
  };

  const sendTestReminder = async () => {
    const planned = await fireSessionReminder(new Date(), { markSent: false });
    if (planned) {
      toast({ title: 'Test reminder sent', description: `Today's session: ${planned.workoutName}.` });
    } else {
      toast({ title: 'No session today', description: 'Today is a planned rest day, so there is nothing to remind you about. Try the sound preview instead.' });
      previewNotificationSound();
    }
  };

  const toggleEquipment = (item) => {
    const equipment = settings.equipment || [];
    update({ equipment: equipment.includes(item) ? equipment.filter((entry) => entry !== item) : [...equipment, item] });
  };

  const changeUnits = (units) => {
    if (units === settings.units) return;
    const currentWeight = Number(settings.bodyweight);
    const convertedWeight = Number.isFinite(currentWeight) && currentWeight > 0
      ? Number((units === 'lb' ? currentWeight * 2.2046226218 : currentWeight / 2.2046226218).toFixed(1))
      : settings.bodyweight;
    update({ units, bodyweight: convertedWeight });
  };

  const selectProgram = (programId) => {
    if (programId === settings.activeProgram) return;
    update({ activeProgram: programId });
    toast({ title: 'Training plan updated', description: 'Your selected program is now active. Your previous program data is preserved.' });
  };

  const doExport = async () => {
    setExporting(true);
    try {
      const [sessions, customWorkouts, bodyweightEntries] = await Promise.all([listSessions(), listCustomWorkouts(), listBodyweightEntries()]);
      const data = {
        app: 'APEX',
        formatVersion: 3,
        sessions,
        customWorkouts,
        bodyweightEntries,
        settings: loadSettings(),
        programWeeks: loadAllProgramWeeks(),
        programCycleStarts: loadProgramCycleStarts(),
        activeSession: loadActiveSession(),
        exportedAt: new Date().toISOString(),
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `apex-backup-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      toast({ title: 'Backup exported', description: `${sessions.length} sessions, ${customWorkouts.length} routines and ${bodyweightEntries.length} weigh-ins saved.` });
    } catch (error) {
      toast({ title: 'Backup failed', description: error.message || 'Could not read local training data.', variant: 'destructive' });
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setImporting(true);
    try {
      const backup = JSON.parse(await file.text());
      if (!backup || typeof backup !== 'object' || !Array.isArray(backup.sessions) || !Array.isArray(backup.customWorkouts)) {
        throw new Error('This file is not a valid APEX backup.');
      }
      const confirmed = window.confirm(`Replace current local data with this backup?\n\n${backup.sessions.length} workout sessions, ${backup.customWorkouts.length} custom workouts and ${(backup.bodyweightEntries || []).length} weigh-ins will be imported. This cannot be undone.`);
      if (!confirmed) return;
      await replaceAllTrainingData(backup);
      clearLocalData();
      restoreLocalState(backup);
      await queryClient.invalidateQueries();
      const restored = loadSettings();
      setSettings(restored);
      applyAppearance(restored);
      toast({ title: 'Backup imported', description: 'Your local APEX data has been restored.' });
    } catch (error) {
      toast({ title: 'Import failed', description: error.message || 'Could not read this backup file.', variant: 'destructive' });
    } finally {
      setImporting(false);
    }
  };

  const doClear = async () => {
    if (!window.confirm('Delete all sessions, custom workouts, settings and local data? This cannot be undone.')) return;
    setClearing(true);
    try {
      await Promise.all([deleteAllSessions(), deleteAllCustomWorkouts(), deleteAllBodyweightEntries()]);
      clearLocalData();
      const reset = loadSettings();
      setSettings(reset);
      applyAppearance(reset);
      await queryClient.invalidateQueries();
      toast({ title: 'Local data cleared', description: 'Your APEX training history and preferences were removed.' });
    } catch (error) {
      toast({ title: 'Could not clear data', description: error.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setClearing(false);
    }
  };


  return (
    <div className="apex-page animate-stagger px-5 pt-[max(1.35rem,env(safe-area-inset-top))] pb-6">
      <header className="pt-1 pb-6">
        <h1 className="text-[1.75rem] font-bold leading-[1.12] tracking-[-0.025em]">Settings</h1>
        <p className="mt-1.5 text-xs text-muted-foreground">Shape the app around how you train.</p>
      </header>

      <section className="liquid-glass mb-6 rounded-[22px] p-4 sm:p-5">
        <div className="flex items-center gap-3.5">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-[15px] bg-[var(--pastel-pink)] text-[var(--pastel-ink)]">
            <UserRound size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor="athlete-name" className="text-xs font-medium text-muted-foreground">Athlete profile</label>
            <input
              id="athlete-name"
              value={settings.athleteName}
              onChange={(event) => update({ athleteName: event.target.value })}
              placeholder="Your name"
              className="apex-name-input"
            />
          </div>
        </div>
        <div className="mt-4 border-t border-border/50 pt-4">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-muted-foreground">Bodyweight</span>
            <span className="text-[11px] text-muted-foreground/80">Used in training records</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              step="0.1"
              value={settings.bodyweight}
              onChange={(event) => update({ bodyweight: event.target.value === '' ? '' : Number(event.target.value) })}
              className="liquid-glass-subtle h-12 min-w-0 flex-1 rounded-xl px-3.5 text-sm font-bold tnum text-foreground outline-none transition-colors focus:border-[var(--pastel-butter)]/60"
              aria-label="Bodyweight"
            />
            <UnitToggle value={settings.units} onChange={changeUnits} />
          </div>
        </div>
      </section>

      <SettingsSection icon={Activity} title="Training plan" subtitle="Your program sets the structure. Daily adjustments won't rewrite it.">
        <div className="space-y-2">
          {PROGRAM_LIST.map((program) => {
            const selected = settings.activeProgram === program.id;
            return (
              <button
                key={program.id}
                type="button"
                onClick={() => selectProgram(program.id)}
                aria-pressed={selected}
                className={`apex-press flex w-full items-center gap-3 rounded-2xl p-3.5 text-left transition-all ${
                  selected
                    ? 'border border-[var(--pastel-butter)]/70 bg-[var(--pastel-butter)]/15 shadow-sm'
                    : 'liquid-glass-subtle hover:border-white/20'
                }`}
              >
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${
                  selected
                    ? 'bg-[var(--pastel-butter)] text-[var(--pastel-ink)]'
                    : 'liquid-glass-subtle text-muted-foreground'
                }`}>
                  <Dumbbell size={17} />
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    {program.name}
                    {selected && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--pastel-butter)] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-[var(--pastel-ink)]">
                        <Check size={10} strokeWidth={3} /> ACTIVE
                      </span>
                    )}
                  </span>
                  <span className="mt-1 block text-[11px] leading-relaxed text-muted-foreground">{program.blurb}</span>
                </span>
                <span className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] transition-colors ${
                  selected
                    ? 'border-[var(--pastel-butter)] bg-[var(--pastel-butter)] text-[var(--pastel-ink)]'
                    : 'border-border'
                }`}>
                  {selected && <Check size={10} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" onClick={() => navigate('/plan')} className="apex-settings-link apex-press mt-3">
          View weekly schedule <ChevronRight size={15} />
        </button>
      </SettingsSection>

      <SettingsSection icon={Dumbbell} title="Available equipment" subtitle="Workouts replace or remove movements when your equipment is unavailable.">
        <div className="flex flex-wrap gap-2">
          {EQUIPMENT_OPTIONS.map((item) => {
            const selected = (settings.equipment || []).includes(item);
            return (
              <button
                key={item}
                type="button"
                onClick={() => toggleEquipment(item)}
                aria-pressed={selected}
                className={`apex-press inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs transition-all ${
                  selected
                    ? 'border border-[var(--pastel-mint)] bg-[var(--pastel-mint)] font-bold text-[var(--pastel-ink)] shadow-sm'
                    : 'liquid-glass-subtle font-medium text-muted-foreground hover:text-foreground'
                }`}
              >
                {selected && <Check size={12} strokeWidth={2.5} />}{item}
              </button>
            );
          })}
        </div>
      </SettingsSection>

      <SettingsSection icon={Volume2} title="Training preferences" subtitle="Small details that make sessions feel right.">
        <div>
          <ToggleRow label="Workout notifications" description="Daily reminder for planned sessions, with the notification sound" value={settings.notifications} onChange={toggleNotifications} />
          {settings.notifications && (
            <div className="mt-1 mb-3 ml-[52px] space-y-2 pr-1">
              <label className="flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-muted-foreground">Reminder time</span>
                <input
                  type="time"
                  value={settings.reminderTime || '08:00'}
                  onChange={(event) => update({ reminderTime: event.target.value || '08:00' })}
                  aria-label="Reminder time"
                  className="liquid-glass-subtle h-10 w-32 rounded-xl px-3 text-xs font-bold tnum text-foreground outline-none focus:border-[var(--pastel-butter)]/60"
                />
              </label>
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {getNotificationPermission() === 'granted'
                  ? 'Reminds you on planned training days while APEX is running. Browsers may delay background checks; closing the app stops reminders.'
                  : 'Browser notifications are not enabled — you will hear the sound while APEX is open, but no system notification will appear.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => previewNotificationSound()}
                  className="liquid-glass-subtle apex-press inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground hover:border-white/25"
                >
                  <Play size={12} /> Sound preview
                </button>
                <button
                  type="button"
                  onClick={sendTestReminder}
                  className="liquid-glass-subtle apex-press inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground hover:border-white/25"
                >
                  <Bell size={12} /> Test reminder
                </button>
              </div>
            </div>
          )}
          <ToggleRow label="Interface sounds" description="Soft cues for selections and completed sets" value={settings.interfaceSound} onChange={(value) => update({ interfaceSound: value })} />
          <ToggleRow label="Interface haptics" description="Subtle feedback for key actions" value={settings.interfaceHaptics} onChange={(value) => update({ interfaceHaptics: value })} icon={Vibrate} />
          <ToggleRow label="Rest timer sound" description="Play a sound when rest ends" value={settings.restSound} onChange={(value) => update({ restSound: value })} />
          <div className="mt-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">Rest countdown sound</p>
            <div className="space-y-2">
              {COUNTDOWN_SOUNDS.map((sound) => {
                const selected = (settings.restCountdownSound || 'basic') === sound.id;
                return (
                  <div
                    key={sound.id}
                    className={`flex w-full items-center gap-3 rounded-2xl p-3.5 transition-all ${
                      selected
                        ? 'border border-[var(--pastel-mint)]/70 bg-[var(--pastel-mint)]/15 shadow-sm'
                        : 'liquid-glass-subtle'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => { update({ restCountdownSound: sound.id }); previewRestCountdownSound(sound.id); }}
                      aria-pressed={selected}
                      aria-label={`${sound.label} countdown${selected ? ', selected' : ''}`}
                      className="apex-press flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl transition-colors ${
                        selected
                          ? 'bg-[var(--pastel-mint)] text-[var(--pastel-ink)]'
                          : 'liquid-glass-subtle text-muted-foreground'
                      }`}>
                        <Volume2 size={17} />
                      </span>
                      <span className="min-w-0 flex-1 text-left">
                        <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                          {sound.label}
                          {selected && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--pastel-mint)] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider text-[var(--pastel-ink)]">
                              <Check size={10} strokeWidth={3} /> ACTIVE
                            </span>
                          )}
                        </span>
                        <span className="mt-1 block text-[11px] leading-relaxed text-muted-foreground">{sound.description}</span>
                      </span>
                      <span className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.5px] transition-colors ${
                        selected
                          ? 'border-[var(--pastel-mint)] bg-[var(--pastel-mint)] text-[var(--pastel-ink)]'
                          : 'border-border'
                      }`}>
                        {selected && <Check size={10} strokeWidth={3} />}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => previewRestCountdownSound(sound.id)}
                      aria-label={`Preview ${sound.label}`}
                      title={`Preview ${sound.label}`}
                      className="liquid-glass-subtle apex-press inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-foreground hover:border-white/25"
                    >
                      <Play size={12} /> Preview
                    </button>
                  </div>
                );
              })}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Selecting a sound plays a preview. Previews work even when the rest timer sound toggle is off.
              {!settings.restSound && ' Turn the rest timer sound toggle on to hear the countdown during workouts.'}
            </p>
          </div>
          <ToggleRow label="Rest timer vibration" description="Vibrate when rest ends" value={settings.restVibration} onChange={(value) => update({ restVibration: value })} icon={Vibrate} />
          <ToggleRow label="Reduce motion" description="Use fewer interface animations" value={settings.reduceMotion} onChange={(value) => update({ reduceMotion: value })} icon={Activity} />
        </div>
      </SettingsSection>

      <SettingsSection icon={Palette} title="Appearance" subtitle="Keep it comfortable and easy to read.">
        <div>
          <p className="mb-2 text-xs font-medium text-muted-foreground">Theme</p>
          <div className="grid grid-cols-2 gap-2">
            <ThemeOption label="Dark" selected={settings.theme === 'dark'} icon={Moon} onClick={() => update({ theme: 'dark' })} />
            <ThemeOption label="Light" selected={settings.theme === 'light'} icon={Sun} onClick={() => update({ theme: 'light' })} />
          </div>
        </div>
        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Accent colour</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {ACCENT_LIST.map((accent) => {
              const selected = settings.accent === accent.key;
              return (
                <button
                  key={accent.key}
                  type="button"
                  aria-label={`${accent.label} accent`}
                  aria-pressed={selected}
                  onClick={() => update({ accent: accent.key })}
                  className={`apex-press flex min-h-[76px] min-w-0 flex-col items-center justify-center gap-1.5 rounded-xl px-1 py-2.5 text-[11px] transition-all ${
                    selected
                      ? 'liquid-glass-subtle font-bold text-foreground ring-1 ring-[var(--pastel-butter)]/60'
                      : 'border border-transparent font-medium text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <span
                    className={`grid h-7 w-7 place-items-center rounded-full shadow-sm transition-transform ${
                      selected ? 'scale-110 ring-2 ring-white/30' : ''
                    }`}
                    style={{ background: accent.color }}
                  >
                    {selected && <Check size={14} color={accent.fg} strokeWidth={3} />}
                  </span>
                  <span>{accent.label}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-muted-foreground">Workout illustration style</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => update({ workoutVisualMode: 'badge' })}
              aria-pressed={(settings.workoutVisualMode || 'badge') === 'badge'}
              className={`apex-press rounded-2xl p-3.5 text-left transition-all ${
                (settings.workoutVisualMode || 'badge') === 'badge'
                  ? 'border border-[var(--pastel-butter)]/70 bg-[var(--pastel-butter)]/15 shadow-sm'
                  : 'liquid-glass-subtle opacity-80 hover:opacity-100'
              }`}
            >
              <span className="block text-sm font-semibold">Hero Badge</span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">High-contrast card beside title</span>
            </button>
            <button
              type="button"
              onClick={() => update({ workoutVisualMode: 'watermark' })}
              aria-pressed={settings.workoutVisualMode === 'watermark'}
              className={`apex-press rounded-2xl p-3.5 text-left transition-all ${
                settings.workoutVisualMode === 'watermark'
                  ? 'border border-[var(--pastel-butter)]/70 bg-[var(--pastel-butter)]/15 shadow-sm'
                  : 'liquid-glass-subtle opacity-80 hover:opacity-100'
              }`}
            >
              <span className="block text-sm font-semibold">Watermark</span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">Graphic behind exercise title</span>
            </button>
          </div>
        </div>
      </SettingsSection>

      <SettingsSection icon={Wrench} title="Tools" subtitle="Utilities for building your own training sessions.">
        <button
          type="button"
          onClick={() => navigate('/build')}
          className="liquid-glass-subtle apex-press flex min-h-[64px] w-full items-center gap-3 rounded-2xl p-3 text-left transition-all hover:border-white/25"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--pastel-mint)]/20 text-foreground">
            <Dumbbell size={17} />
          </span>
          <span className="min-w-0 flex-1 text-left"><span className="block text-sm font-semibold">Routine builder</span><span className="mt-0.5 block text-[11px] text-muted-foreground">Create and save a custom workout</span></span>
          <ChevronRight size={17} className="text-muted-foreground" />
        </button>
      </SettingsSection>

      <SettingsSection icon={Download} title="Data & backups" subtitle="Your training data lives in this browser. Export a backup before changing devices or clearing site data.">
        <button
          type="button"
          onClick={doExport}
          disabled={exporting}
          className="liquid-glass-subtle apex-press flex min-h-[64px] w-full items-center gap-3 rounded-2xl p-3 text-left transition-all hover:border-white/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--pastel-butter)]/20 text-foreground">
            <Download size={17} />
          </span>
          <span className="min-w-0 flex-1 text-left"><span className="block text-sm font-semibold">{exporting ? 'Preparing backup…' : 'Export backup'}</span><span className="mt-0.5 block text-[11px] text-muted-foreground">Download your workouts and settings as JSON</span></span>
          <ChevronRight size={17} className="text-muted-foreground" />
        </button>
        <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImportFile} />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={importing}
          className="liquid-glass-subtle apex-press mt-2 flex min-h-[64px] w-full items-center gap-3 rounded-2xl p-3 text-left transition-all hover:border-white/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--pastel-pink)]/20 text-foreground">
            <Upload size={17} />
          </span>
          <span className="min-w-0 flex-1 text-left"><span className="block text-sm font-semibold">{importing ? 'Importing backup…' : 'Restore backup'}</span><span className="mt-0.5 block text-[11px] text-muted-foreground">Replace local data with a previous backup</span></span>
          <ChevronRight size={17} className="text-muted-foreground" />
        </button>
        <button type="button" onClick={doClear} disabled={clearing} className="apex-settings-danger apex-press mt-3 rounded-xl hover:bg-destructive/10">
          <Trash2 size={16} /> {clearing ? 'Clearing data…' : 'Clear all local data'}
        </button>
      </SettingsSection>

      <div className="mt-8 flex items-center justify-between border-t border-border/50 pt-4 text-[11px] text-muted-foreground/80">
        <span>APEX · Personal Calisthenics</span>
        <span>Offline-first</span>
      </div>
    </div>
  );
}

function SettingsSection({ icon: Icon, title, subtitle, children }) {
  return (
    <section className="apex-settings-section">
      <div className="mb-3 flex items-start gap-3">
        <span className="liquid-glass-subtle grid h-9 w-9 shrink-0 place-items-center rounded-xl text-foreground">
          <Icon size={16} />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight">{title}</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{subtitle}</p>
        </div>
      </div>
      <div className="liquid-glass rounded-[22px] p-4 sm:p-[18px]">{children}</div>
    </section>
  );
}

function UnitToggle({ value, onChange }) {
  return (
    <div className="liquid-glass-subtle flex h-12 items-center gap-1 rounded-xl p-1" aria-label="Weight unit">
      {['kg', 'lb'].map((unit) => {
        const selected = value === unit;
        return (
          <button
            key={unit}
            type="button"
            onClick={() => onChange(unit)}
            aria-pressed={selected}
            className={`apex-press h-full min-w-[44px] rounded-lg text-xs font-bold uppercase transition-colors ${
              selected
                ? 'bg-[var(--pastel-butter)] text-[var(--pastel-ink)] shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {unit}
          </button>
        );
      })}
    </div>
  );
}

function ToggleRow({ label, description, value, onChange, icon: Icon = Check }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!value}
      aria-label={`${label}: ${value ? 'On' : 'Off'}`}
      onClick={() => onChange(!value)}
      className="apex-toggle-row apex-press"
    >
      <span className="apex-toggle-icon" aria-hidden="true"><Icon size={16} /></span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-semibold">{label}</span>
        <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{description}</span>
      </span>
      <span className={`apex-switch ${value ? 'is-on' : ''}`} aria-hidden="true">
        <span />
      </span>
    </button>
  );
}

function ThemeOption({ label, selected, icon: Icon, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`apex-press flex h-12 items-center gap-2.5 rounded-xl px-3.5 text-left text-xs transition-all ${
        selected
          ? 'border border-[var(--pastel-pink)] bg-[var(--pastel-pink)] font-bold text-[var(--pastel-ink)] shadow-sm'
          : 'liquid-glass-subtle font-semibold text-muted-foreground hover:text-foreground'
      }`}
    >
      <Icon size={17} />
      <span>{label}</span>
      {selected && <Check size={14} strokeWidth={2.5} className="ml-auto" />}
    </button>
  );
}
