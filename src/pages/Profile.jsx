import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  ChevronRight,
  Download,
  Upload,
} from 'lucide-react';
import { loadSettings, saveSettings, loadActiveSession, loadAllProgramWeeks, loadProgramCycleStarts, restoreLocalState, clearLocalData } from '@/lib/storage';
import { COUNTDOWN_SOUNDS, HAPTIC_INTENSITIES, previewHaptic, previewRestCountdownSound, previewNotificationSound } from '@/lib/workoutFeedback';
import { requestNotificationPermission, getNotificationPermission, fireSessionReminder } from '@/lib/sessionReminders';
import { PROGRAM_LIST } from '@/lib/programData';
import { ACCENT_LIST, applyAppearance } from '@/lib/appearance';
import { useDeleteAllSessions, useDeleteAllCustomWorkouts } from '@/hooks/useTrainingData';
import { listCustomWorkouts, listSessions, listBodyweightEntries, replaceAllTrainingData, deleteAllBodyweightEntries } from '@/lib/localDatabase';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/use-toast';
import ConfirmSheet from '@/components/ConfirmSheet';

const EQUIPMENT_OPTIONS = ['Parallettes', 'Rings', 'Pull-up bar', 'Resistance bands', 'Dumbbells', 'Backpack', 'Weight belt', 'Wall', 'Bench / stable chair', 'Step / box'];

export default function Profile() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(loadSettings());
  const [clearing, setClearing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [pendingBackup, setPendingBackup] = useState(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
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
    try {
      const backup = JSON.parse(await file.text());
      if (!backup || typeof backup !== 'object' || !Array.isArray(backup.sessions) || !Array.isArray(backup.customWorkouts)) {
        throw new Error('This file is not a valid APEX backup.');
      }
      setPendingBackup(backup);
    } catch (error) {
      toast({ title: 'Import failed', description: error.message || 'Could not read this backup file.', variant: 'destructive' });
    }
  };

  const confirmImportBackup = async () => {
    if (!pendingBackup) return;
    setImporting(true);
    try {
      await replaceAllTrainingData(pendingBackup);
      clearLocalData();
      restoreLocalState(pendingBackup);
      await queryClient.invalidateQueries();
      const restored = loadSettings();
      setSettings(restored);
      applyAppearance(restored);
      setPendingBackup(null);
      toast({ title: 'Backup imported', description: 'Your local APEX data has been restored.' });
    } catch (error) {
      toast({ title: 'Import failed', description: error.message || 'Could not restore this backup file.', variant: 'destructive' });
    } finally {
      setImporting(false);
    }
  };

  const doClear = async () => {
    setClearing(true);
    try {
      await Promise.all([deleteAllSessions(), deleteAllCustomWorkouts(), deleteAllBodyweightEntries()]);
      clearLocalData();
      const reset = loadSettings();
      setSettings(reset);
      applyAppearance(reset);
      await queryClient.invalidateQueries();
      setConfirmClearOpen(false);
      toast({ title: 'Local data cleared', description: 'Your APEX training history and preferences were removed.' });
    } catch (error) {
      toast({ title: 'Could not clear data', description: error.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setClearing(false);
    }
  };


  const selectedSound = settings.restCountdownSound || 'basic';
  const visualMode = settings.workoutVisualMode || 'badge';

  return (
    <div className="apex-page animate-stagger px-5 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6">
      <header className="pb-6">
        <h1 className="text-[1.9rem] font-extrabold leading-[1.08] tracking-[-0.03em]">Settings</h1>
      </header>

      <Group label="Profile">
        <label className="apex-row">
          <span className="apex-row-label">Name</span>
          <input
            value={settings.athleteName}
            onChange={(event) => update({ athleteName: event.target.value })}
            placeholder="Your name"
            className="apex-row-input" style={{ width: "10rem" }}
          />
        </label>
        <div className="apex-row">
          <label htmlFor="bodyweight" className="apex-row-label">Bodyweight</label>
          <input
            id="bodyweight"
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            value={settings.bodyweight}
            onChange={(event) => update({ bodyweight: event.target.value === '' ? '' : Number(event.target.value) })}
            className="apex-row-input tnum" style={{ width: "4rem" }}
          />
          <Segment
            label="Weight unit"
            value={settings.units}
            options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]}
            onChange={changeUnits}
          />
        </div>
      </Group>

      <Group label="Program" footer="The program sets the structure. Daily adjustments never rewrite it.">
        {PROGRAM_LIST.map((program) => {
          const selected = settings.activeProgram === program.id;
          return (
            <button key={program.id} type="button" onClick={() => selectProgram(program.id)} aria-pressed={selected} className="apex-row">
              <span className="apex-row-label">
                {program.name}
                <span className="apex-row-hint">{program.blurb}</span>
              </span>
              <Check size={17} strokeWidth={2.5} className={selected ? 'text-[var(--brand)]' : 'invisible'} aria-hidden="true" />
            </button>
          );
        })}
        <button type="button" onClick={() => navigate('/plan')} className="apex-row">
          <span className="apex-row-label">Weekly schedule</span>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </button>
      </Group>

      <Group label="Equipment" footer="Movements you can't do with this setup are swapped or skipped.">
        <div className="apex-row-block flex flex-wrap gap-2">
          {EQUIPMENT_OPTIONS.map((item) => {
            const selected = (settings.equipment || []).includes(item);
            return (
              <button key={item} type="button" onClick={() => toggleEquipment(item)} aria-pressed={selected} className="apex-chip apex-press">
                {selected && <Check size={12} strokeWidth={2.75} aria-hidden="true" />}{item}
              </button>
            );
          })}
        </div>
      </Group>

      <Group label="Reminders">
        <ToggleRow label="Session reminders" value={settings.notifications} onChange={toggleNotifications} />
        {settings.notifications && (
          <>
            <label className="apex-row">
              <span className="apex-row-label">Time</span>
              <input
                type="time"
                value={settings.reminderTime || '08:00'}
                onChange={(event) => update({ reminderTime: event.target.value || '08:00' })}
                aria-label="Reminder time"
                className="apex-row-input tnum"
              />
            </label>
            <button type="button" onClick={sendTestReminder} className="apex-row">
              <span className="apex-row-label">
                Send a test reminder
                {getNotificationPermission() !== 'granted' && (
                  <span className="apex-row-hint">System notifications are off; you'll only hear the sound while APEX is open.</span>
                )}
              </span>
              <Bell size={15} className="text-muted-foreground" aria-hidden="true" />
            </button>
          </>
        )}
      </Group>

      <Group label="Workout feedback" footer="Choosing a countdown plays a short preview.">
        <ToggleRow label="Rest timer sound" value={settings.restSound} onChange={(value) => update({ restSound: value })} />
        <div className="apex-row">
          <span className="apex-row-label">Countdown</span>
          <Segment
            label="Rest countdown sound"
            value={selectedSound}
            options={COUNTDOWN_SOUNDS.map((sound) => ({ value: sound.id, label: sound.label.replace(/ beeps$/i, '') }))}
            onChange={(id) => { update({ restCountdownSound: id }); previewRestCountdownSound(id); }}
          />
        </div>
        <ToggleRow label="Rest timer vibration" value={settings.restVibration} onChange={(value) => update({ restVibration: value })} />
        <ToggleRow label="Interface sounds" value={settings.interfaceSound} onChange={(value) => update({ interfaceSound: value })} />
        <ToggleRow label="Haptics" value={settings.interfaceHaptics} onChange={(value) => { update({ interfaceHaptics: value }); if (value) previewHaptic(settings.hapticIntensity || 'medium', 'selection'); }} />
        <div className="apex-row">
          <span className="apex-row-label">Vibration strength</span>
          <Segment
            label="Vibration strength"
            value={settings.interfaceHaptics ? (settings.hapticIntensity || 'medium') : 'off'}
            options={HAPTIC_INTENSITIES.map((item) => ({ value: item.id, label: item.label }))}
            onChange={(id) => {
              update({
                interfaceHaptics: id !== 'off',
                hapticIntensity: id === 'off' ? (settings.hapticIntensity || 'medium') : id,
              });
              previewHaptic(id, 'confirm');
            }}
          />
        </div>
      </Group>

      <Group label="Appearance">
        <div className="apex-row">
          <span className="apex-row-label">Theme</span>
          <Segment
            label="Theme"
            value={settings.theme}
            options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
            onChange={(theme) => update({ theme })}
          />
        </div>
        <div className="apex-row">
          <span className="apex-row-label">Accent</span>
          <div className="flex items-center gap-2" role="group" aria-label="Accent colour">
            {ACCENT_LIST.map((accent) => {
              const selected = settings.accent === accent.key;
              return (
                <button
                  key={accent.key}
                  type="button"
                  aria-label={`${accent.label} accent`}
                  aria-pressed={selected}
                  title={accent.label}
                  onClick={() => update({ accent: accent.key })}
                  className="apex-press grid h-7 w-7 place-items-center rounded-full"
                  style={{
                    background: accent.color,
                    boxShadow: selected ? '0 0 0 2px hsl(var(--card)), 0 0 0 3.5px hsl(var(--foreground) / 0.7)' : 'none',
                  }}
                />
              );
            })}
          </div>
        </div>
        <div className="apex-row">
          <span className="apex-row-label">Exercise art</span>
          <Segment
            label="Workout illustration style"
            value={visualMode}
            options={[{ value: 'badge', label: 'Badge' }, { value: 'watermark', label: 'Watermark' }]}
            onChange={(mode) => update({ workoutVisualMode: mode })}
          />
        </div>
        <ToggleRow label="Reduce motion" value={settings.reduceMotion} onChange={(value) => update({ reduceMotion: value })} />
      </Group>

      <Group label="Tools">
        <button type="button" onClick={() => navigate('/build')} className="apex-row">
          <span className="apex-row-label">Routine builder</span>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </button>
      </Group>

      <Group label="Data" footer="Everything lives in this browser. Export a backup before switching devices or clearing site data.">
        <button type="button" onClick={doExport} disabled={exporting} className="apex-row disabled:opacity-50">
          <span className="apex-row-label">{exporting ? 'Preparing backup…' : 'Export backup'}</span>
          <Download size={15} className="text-muted-foreground" aria-hidden="true" />
        </button>
        <input ref={fileInputRef} type="file" accept=".json,application/json" className="hidden" onChange={handleImportFile} />
        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={importing} className="apex-row disabled:opacity-50">
          <span className="apex-row-label">{importing ? 'Importing backup…' : 'Restore backup'}</span>
          <Upload size={15} className="text-muted-foreground" aria-hidden="true" />
        </button>
      </Group>

      <Group>
        <button type="button" onClick={() => setConfirmClearOpen(true)} disabled={clearing} className="apex-row is-danger disabled:opacity-50">
          <span className="apex-row-label">{clearing ? 'Clearing data…' : 'Clear all local data'}</span>
        </button>
      </Group>

      <p className="mt-2 text-center text-[11px] text-muted-foreground/70">APEX · Personal Calisthenics · Offline-first</p>

      <ConfirmSheet
        open={Boolean(pendingBackup)}
        title="Replace local data with backup?"
        description={pendingBackup
          ? `${pendingBackup.sessions.length} workout sessions, ${pendingBackup.customWorkouts.length} custom workouts, and ${(pendingBackup.bodyweightEntries || []).length} weigh-ins will be imported. Current local data will be replaced.`
          : ''}
        confirmLabel="Restore backup"
        destructive
        busy={importing}
        onCancel={() => setPendingBackup(null)}
        onConfirm={confirmImportBackup}
      />

      <ConfirmSheet
        open={confirmClearOpen}
        title="Clear all local data?"
        description="All logged sessions, custom workouts, weigh-ins, and settings will be removed from this browser. This cannot be undone."
        confirmLabel="Clear all data"
        destructive
        busy={clearing}
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={doClear}
      />
    </div>
  );
}

function Group({ label, footer, children }) {
  return (
    <section className="apex-group">
      {label && <h2 className="apex-group-label">{label}</h2>}
      <div className="apex-group-card">{children}</div>
      {footer && <p className="apex-group-footer">{footer}</p>}
    </section>
  );
}

function Segment({ label, value, options, onChange }) {
  return (
    <div className="apex-segment" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ToggleRow({ label, value, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!value}
      onClick={() => onChange(!value)}
      className="apex-row"
    >
      <span className="apex-row-label">{label}</span>
      <span className={`apex-switch ${value ? 'is-on' : ''}`} aria-hidden="true"><span /></span>
    </button>
  );
}
