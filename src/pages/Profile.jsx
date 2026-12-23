import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  Upload,
} from 'lucide-react';
import {
  loadSettings, saveSettings, loadActiveSession, loadAllProgramWeeks,
  loadProgramCycleStarts, restoreLocalState, mergeLocalState, clearLocalData,
  snapshotLocalState, rollbackLocalState,
} from '@/lib/storage';
import {
  COUNTDOWN_SOUNDS, HAPTIC_INTENSITIES, previewHaptic,
  previewRestCountdownSound, previewNotificationSound, previewUiSound,
} from '@/lib/workoutFeedback';
import { requestNotificationPermission, getNotificationPermission, fireSessionReminder } from '@/lib/sessionReminders';
import { PROGRAM_LIST } from '@/lib/programData';
import { ACCENT_LIST, applyAppearance } from '@/lib/appearance';
import {
  useSessions, useCustomWorkouts, useBodyweightEntries,
} from '@/hooks/useTrainingData';
import {
  exportAllTrainingData,
  replaceAllTrainingData, mergeTrainingData, clearAllTrainingData,
  getAthleteProfile, putAthleteProfile, putProgram, putProgramVersion,
} from '@/lib/localDatabase';
import { runV3Migrations } from '@/storage/migrations';
import {
  GOAL_OPTIONS, JOINT_RESTRICTION_OPTIONS, MAX_PRIMARY_GOALS, MAX_SECONDARY_GOALS,
  normalizeAthleteProfile, sanitizeAthleteGoals, sanitizeAthleteRestrictions,
} from '@/domain/athleteProfile';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui/use-toast';
import ConfirmSheet from '@/components/ConfirmSheet';
import BackupSheet from '@/components/BackupSheet';
import AiExportImportSheet from '@/components/AiExportImportSheet';
import { CURRENT_VERSION } from '@/lib/changelog';

const EQUIPMENT_OPTIONS = ['Parallettes', 'Rings', 'Pull-up bar', 'Door / doorframe', 'Towel', 'Resistance bands', 'Dumbbells', 'Backpack', 'Weight belt', 'Wall', 'Bench / stable chair', 'Step / box'];

function formatLastBackup(iso) {
  if (!iso) return 'Not backed up yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not backed up yet';
  return `Last backed up ${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
}

export default function Profile() {
  const navigate = useNavigate();
  const [settings, setSettings] = useState(loadSettings());
  const [clearing, setClearing] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupSheetMode, setBackupSheetMode] = useState(null); // 'export' | 'restore' | null
  const [aiSheetOpen, setAiSheetOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [openSection, setOpenSection] = useState({
    trainingPrefs: false,
    builtinPrograms: false,
    displayMotion: false,
    audioHaptics: false,
  });
  const toggleSection = (key) => setOpenSection((prev) => ({ ...prev, [key]: !prev[key] }));
  const [athleteProfile, setAthleteProfile] = useState(() => normalizeAthleteProfile(null));

  useEffect(() => {
    let cancelled = false;
    getAthleteProfile('default').then((stored) => {
      if (!cancelled && stored) setAthleteProfile(normalizeAthleteProfile(stored));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const updateProfile = async (patch) => {
    const next = normalizeAthleteProfile({
      ...athleteProfile,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    setAthleteProfile(next);
    try {
      await putAthleteProfile(next);
    } catch { /* non-fatal */ }
  };

  const toggleGoal = (tier, goalId) => {
    const current = athleteProfile.goals;
    const list = current[tier] || [];
    const nextTier = list.includes(goalId)
      ? list.filter((id) => id !== goalId)
      : [...list, goalId];
    updateProfile({
      goals: sanitizeAthleteGoals({
        ...current,
        [tier]: nextTier,
      }),
    });
  };

  const toggleAvoidJoint = (jointId) => {
    const current = athleteProfile.restrictions.avoidJoints || [];
    const nextJoints = current.includes(jointId)
      ? current.filter((id) => id !== jointId)
      : [...current, jointId];
    updateProfile({
      restrictions: sanitizeAthleteRestrictions({
        ...athleteProfile.restrictions,
        avoidJoints: nextJoints,
      }),
    });
  };
  const queryClient = useQueryClient();
  const { data: sessions = [] } = useSessions();
  const { data: customWorkouts = [] } = useCustomWorkouts();
  const { data: bodyweightEntries = [] } = useBodyweightEntries();

  const update = (patchOrFn) => {
    setSettings((prev) => {
      const patch = typeof patchOrFn === 'function' ? patchOrFn(prev) : patchOrFn;
      if (!patch) return prev;
      const next = { ...prev, ...patch };
      saveSettings(next);
      if ('theme' in patch || 'accent' in patch) applyAppearance(next);
      return next;
    });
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
      toast({ title: 'Notifications not supported', description: 'This browser cannot show notifications. The in-app sound still works while Califorge is open.', variant: 'destructive' });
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
    update((prev) => {
      const equipment = prev.equipment || [];
      return {
        equipment: equipment.includes(item)
          ? equipment.filter((entry) => entry !== item)
          : [...equipment, item],
      };
    });
  };

  const changeUnits = (units) => {
    update((prev) => {
      if (units === prev.units) return null;
      const currentWeight = Number(prev.bodyweight);
      const convertedWeight = Number.isFinite(currentWeight) && currentWeight > 0
        ? Number((units === 'lb' ? currentWeight * 2.2046226218 : currentWeight / 2.2046226218).toFixed(1))
        : prev.bodyweight;
      return { units, bodyweight: convertedWeight };
    });
  };

  const selectProgram = (programId) => {
    if (programId === settings.activeProgram) return;
    update({ activeProgram: programId });
    toast({ title: 'Program updated', description: 'Your selected program is now active. Your previous program data is preserved.' });
  };

  const buildBackupPayload = async () => {
    const trainingData = await exportAllTrainingData();
    const exportedAt = new Date().toISOString();
    return {
      app: 'Califorge',
      ...trainingData,
      settings: loadSettings(),
      programWeeks: loadAllProgramWeeks(),
      programCycleStarts: loadProgramCycleStarts(),
      activeSession: loadActiveSession(),
      exportedAt,
    };
  };

  const doDownloadBackup = async () => {
    setBackupBusy(true);
    try {
      const data = await buildBackupPayload();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `califorge-backup-${data.exportedAt.slice(0, 10)}.json`;
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
      update({ lastBackupAt: data.exportedAt });
      toast({
        title: 'Backup downloaded',
        description: `${data.sessions.length} sessions, ${data.customWorkouts.length} routines, and ${data.bodyweightEntries.length} weigh-ins saved.`,
      });
      setBackupSheetMode(null);
    } catch (error) {
      toast({ title: 'Backup failed', description: error.message || 'Could not read local training data.', variant: 'destructive' });
    } finally {
      setBackupBusy(false);
    }
  };

  const doCopyBackup = async () => {
    setBackupBusy(true);
    try {
      const data = await buildBackupPayload();
      const json = JSON.stringify(data, null, 2);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(json);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = json;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      update({ lastBackupAt: data.exportedAt });
      toast({
        title: 'Backup copied',
        description: 'Paste it somewhere safe or into Restore backup on another device.',
      });
      return true;
    } catch (error) {
      toast({ title: 'Copy failed', description: error.message || 'Clipboard access was blocked. Try Download JSON instead.', variant: 'destructive' });
      return false;
    } finally {
      setBackupBusy(false);
    }
  };

  const doRestoreBackup = async (backup, mode) => {
    setBackupBusy(true);
    try {
      if (mode === 'merge') {
        const result = await mergeTrainingData(backup);
        mergeLocalState(backup);
        await runV3Migrations({ resetState: Number(backup.formatVersion || 0) < 5 });
        await queryClient.invalidateQueries();
        const refreshed = loadSettings();
        setSettings(refreshed);
        setBackupSheetMode(null);
        const totalAdded = result.addedSessions + result.addedWorkouts + result.addedWeighIns;
        toast({
          title: totalAdded > 0 ? 'Backup merged' : 'Already up to date',
          description: totalAdded > 0
            ? `Added ${result.addedSessions} sessions, ${result.addedWorkouts} routines, and ${result.addedWeighIns} weigh-ins.`
            : 'All records from that backup were already in this browser.',
        });
      } else {
        const localSnapshot = snapshotLocalState();
        const localActiveSession = loadActiveSession();
        const dbSnapshot = await exportAllTrainingData();
        await replaceAllTrainingData(backup);
        try {
          clearLocalData();
          restoreLocalState(backup, { localActiveSession });
        } catch (localError) {
          rollbackLocalState(localSnapshot);
          try { await replaceAllTrainingData(dbSnapshot); } catch { /* best effort */ }
          throw new Error(`Restore cancelled because preferences could not be saved: ${localError?.message || 'browser storage is unavailable.'}`);
        }
        await runV3Migrations({ resetState: Number(backup.formatVersion || 0) < 5 || !Array.isArray(backup.enrollments) || backup.enrollments.length === 0 });
        await queryClient.invalidateQueries();
        const restored = loadSettings();
        setSettings(restored);
        applyAppearance(restored);
        setBackupSheetMode(null);
        toast({ title: 'Backup restored', description: 'Your local Califorge data has been replaced with the backup snapshot.' });
      }
    } catch (error) {
      toast({ title: 'Restore failed', description: error.message || 'Could not restore this backup.', variant: 'destructive' });
    } finally {
      setBackupBusy(false);
    }
  };

  const doClear = async () => {
    setClearing(true);
    try {
      await clearAllTrainingData();
      clearLocalData();
      const reset = loadSettings();
      setSettings(reset);
      applyAppearance(reset);
      await queryClient.invalidateQueries();
      setConfirmClearOpen(false);
      toast({ title: 'Local data cleared', description: 'Your Califorge training history and preferences were removed.' });
    } catch (error) {
      toast({ title: 'Could not clear data', description: error.message || 'Please try again.', variant: 'destructive' });
    } finally {
      setClearing(false);
    }
  };

  const selectedSound = settings.restCountdownSound || 'basic';
  const visualMode = settings.workoutVisualMode || 'badge';

  return (
    <div className="cf-page animate-stagger pt-[max(1.5rem,env(safe-area-inset-top))] pb-8">
      <header className="pb-6">
        <h1 className="text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em]">Settings</h1>
      </header>

      <Group label="Profile">
        <label className="cf-row">
          <span className="cf-row-label">Name</span>
          <input
            value={settings.athleteName}
            onChange={(event) => update({ athleteName: event.target.value })}
            placeholder="Your name"
            className="cf-row-input" style={{ width: '10rem' }}
          />
        </label>
        <div className="cf-row">
          <label htmlFor="bodyweight" className="cf-row-label">Bodyweight</label>
          <input
            id="bodyweight"
            type="number"
            min="0"
            step="0.1"
            inputMode="decimal"
            placeholder="Optional"
            value={settings.bodyweight ?? ''}
            onChange={(event) => update({ bodyweight: event.target.value === '' ? null : Number(event.target.value) })}
            className="cf-row-input tnum" style={{ width: '4.5rem' }}
          />
          <Segment
            label="Weight unit"
            value={settings.units}
            options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]}
            onChange={changeUnits}
          />
        </div>
        <button type="button" onClick={() => navigate('/onboarding?mode=edit&returnTo=/profile')} className="cf-row">
          <span className="cf-row-label">
            Guided athlete setup
            <span className="cf-row-hint">Edit goals, focus, experience, schedule, and equipment</span>
          </span>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </button>
        <DisclosureRow
          label="Training preferences"
          summary={`${(settings.equipment || []).length} equipment · ${athleteProfile.goals.primary.length + athleteProfile.goals.secondary.length} goals · ${athleteProfile.restrictions.avoidJoints.length} joints`}
          open={openSection.trainingPrefs}
          onToggle={() => toggleSection('trainingPrefs')}
        >
          <div className="space-y-4">
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Equipment</p>
              <div className="flex flex-wrap gap-2">
                {EQUIPMENT_OPTIONS.map((item) => {
                  const selected = (settings.equipment || []).includes(item);
                  return (
                    <button key={item} type="button" onClick={() => toggleEquipment(item)} aria-pressed={selected} className="cf-chip cf-press">
                      {selected && <Check size={12} strokeWidth={2.75} aria-hidden="true" />}{item}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Main goals (up to {MAX_PRIMARY_GOALS})</p>
              <div className="flex flex-wrap gap-2">
                {GOAL_OPTIONS.map((goal) => {
                  const selected = athleteProfile.goals.primary.includes(goal.id);
                  const maxed = !selected && athleteProfile.goals.primary.length >= MAX_PRIMARY_GOALS;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      disabled={maxed}
                      onClick={() => toggleGoal('primary', goal.id)}
                      aria-pressed={selected}
                      className="cf-chip cf-press disabled:opacity-40"
                    >
                      {selected && <Check size={12} strokeWidth={2.75} aria-hidden="true" />}{goal.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Secondary goals (up to {MAX_SECONDARY_GOALS})</p>
              <div className="flex flex-wrap gap-2">
                {GOAL_OPTIONS.filter((g) => !athleteProfile.goals.primary.includes(g.id)).map((goal) => {
                  const selected = athleteProfile.goals.secondary.includes(goal.id);
                  const maxed = !selected && athleteProfile.goals.secondary.length >= MAX_SECONDARY_GOALS;
                  return (
                    <button
                      key={goal.id}
                      type="button"
                      disabled={maxed}
                      onClick={() => toggleGoal('secondary', goal.id)}
                      aria-pressed={selected}
                      className="cf-chip cf-press disabled:opacity-40"
                    >
                      {selected && <Check size={12} strokeWidth={2.75} aria-hidden="true" />}{goal.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground">Sensitive joints to protect</p>
              <div className="flex flex-wrap gap-2">
                {JOINT_RESTRICTION_OPTIONS.map((joint) => {
                  const selected = athleteProfile.restrictions.avoidJoints.includes(joint.id);
                  return (
                    <button
                      key={joint.id}
                      type="button"
                      onClick={() => toggleAvoidJoint(joint.id)}
                      aria-pressed={selected}
                      className="cf-chip cf-press"
                    >
                      {selected && <Check size={12} strokeWidth={2.75} aria-hidden="true" />}{joint.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </DisclosureRow>
      </Group>

      <Group label="Program">
        <button type="button" onClick={() => navigate('/programs/create')} className="cf-row">
          <span className="cf-row-label">
            Create or import a program
            <span className="cf-row-hint">Build a personalized plan or use External AI</span>
          </span>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => navigate('/plan')} className="cf-row">
          <span className="cf-row-label">Weekly schedule &amp; saved plans</span>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </button>
        <DisclosureRow
          label="Built-in templates"
          summary={PROGRAM_LIST.find((p) => p.id === settings.activeProgram)?.name || 'Custom plan active'}
          open={openSection.builtinPrograms}
          onToggle={() => toggleSection('builtinPrograms')}
        >
          <div className="-mx-4 -my-3.5 divide-y divide-border/70">
            {PROGRAM_LIST.map((program) => {
              const selected = settings.activeProgram === program.id;
              return (
                <button key={program.id} type="button" onClick={() => selectProgram(program.id)} aria-pressed={selected} className="cf-row">
                  <span className="cf-row-label">
                    {program.name}
                    <span className="cf-row-hint">{program.blurb}</span>
                  </span>
                  <Check size={17} strokeWidth={2.5} className={selected ? 'text-[var(--brand)]' : 'invisible'} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </DisclosureRow>
      </Group>

      <Group label="Reminders &amp; feedback">
        <ToggleRow label="Session reminders" value={settings.notifications} onChange={toggleNotifications} />
        {settings.notifications && (
          <>
            <label className="cf-row">
              <span className="cf-row-label">Reminder time</span>
              <input
                type="time"
                value={settings.reminderTime || '08:00'}
                onChange={(event) => update({ reminderTime: event.target.value || '08:00' })}
                aria-label="Reminder time"
                className="cf-row-input tnum"
              />
            </label>
            <button type="button" onClick={sendTestReminder} className="cf-row">
              <span className="cf-row-label">
                Send test reminder
                {getNotificationPermission() !== 'granted' && (
                  <span className="cf-row-hint">System notifications are off; sound plays while Califorge is open.</span>
                )}
              </span>
              <Bell size={15} className="text-muted-foreground" aria-hidden="true" />
            </button>
          </>
        )}
        <DisclosureRow
          label="Sounds &amp; haptics"
          summary={`${settings.restSound ? 'Timer audio on' : 'Timer muted'} · ${settings.interfaceHaptics ? `Haptics ${settings.hapticIntensity || 'medium'}` : 'Haptics off'}`}
          open={openSection.audioHaptics}
          onToggle={() => toggleSection('audioHaptics')}
        >
          <div className="-mx-4 -my-3.5 divide-y divide-border/70">
            <ToggleRow label="Rest timer sound" value={settings.restSound} onChange={(value) => update({ restSound: value })} />
            <div className="cf-row">
              <span className="cf-row-label">Countdown cue</span>
              <Segment
                label="Rest countdown sound"
                value={selectedSound}
                options={COUNTDOWN_SOUNDS.map((sound) => ({ value: sound.id, label: sound.label.replace(/ beeps$/i, '') }))}
                onChange={(id) => { update({ restCountdownSound: id }); previewRestCountdownSound(id); }}
              />
            </div>
            <ToggleRow label="Rest timer vibration" value={settings.restVibration} onChange={(value) => update({ restVibration: value })} />
            <ToggleRow
              label="Workout chimes"
              value={settings.interfaceSound}
              onChange={(value) => {
                update({ interfaceSound: value });
                if (value) previewUiSound('setComplete');
              }}
            />
            <ToggleRow label="Haptics" value={settings.interfaceHaptics} onChange={(value) => { update({ interfaceHaptics: value }); if (value) previewHaptic(settings.hapticIntensity || 'medium', 'selection'); }} />
            <div className="cf-row">
              <span className="cf-row-label">Vibration strength</span>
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
          </div>
        </DisclosureRow>
      </Group>

      <Group label="Appearance">
        <div className="cf-row">
          <span className="cf-row-label">Theme</span>
          <Segment
            label="Theme"
            value={settings.theme}
            options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]}
            onChange={(theme) => update({ theme })}
          />
        </div>
        <div className="cf-row">
          <span className="cf-row-label">Accent</span>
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
                  className="cf-press grid h-7 w-7 place-items-center rounded-full"
                  style={{
                    background: accent.color,
                    boxShadow: selected ? '0 0 0 2px hsl(var(--card)), 0 0 0 3.5px hsl(var(--foreground) / 0.7)' : 'none',
                  }}
                />
              );
            })}
          </div>
        </div>
        <DisclosureRow
          label="Display &amp; motion"
          summary={`${visualMode === 'watermark' ? 'Watermark' : 'Badge'} art · ${settings.reduceMotion ? 'Reduced motion' : 'Standard motion'}`}
          open={openSection.displayMotion}
          onToggle={() => toggleSection('displayMotion')}
        >
          <div className="-mx-4 -my-3.5 divide-y divide-border/70">
            <div className="cf-row">
              <span className="cf-row-label">Exercise art</span>
              <Segment
                label="Workout illustration style"
                value={visualMode}
                options={[{ value: 'badge', label: 'Badge' }, { value: 'watermark', label: 'Watermark' }]}
                onChange={(mode) => update({ workoutVisualMode: mode })}
              />
            </div>
            <ToggleRow label="Reduce motion" value={settings.reduceMotion} onChange={(value) => update({ reduceMotion: value })} />
          </div>
        </DisclosureRow>
      </Group>

      <Group label="Data &amp; tools" footer="Everything stays on this device. Export a backup before switching browsers or clearing site data.">
        <button type="button" onClick={() => setBackupSheetMode('export')} className="cf-row">
          <span className="cf-row-label">
            Export backup
            <span className="cf-row-hint tnum">
              {sessions.length} {sessions.length === 1 ? 'session' : 'sessions'} · {formatLastBackup(settings.lastBackupAt)}
            </span>
          </span>
          <Download size={15} className="text-muted-foreground" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setBackupSheetMode('restore')} className="cf-row">
          <span className="cf-row-label">
            Restore backup
            <span className="cf-row-hint">JSON file or pasted backup</span>
          </span>
          <Upload size={15} className="text-muted-foreground" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setAiSheetOpen(true)} className="cf-row">
          <span className="cf-row-label">
            Quick External AI export &amp; import
            <span className="cf-row-hint">Copy coaching prompt or paste JSON</span>
          </span>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => navigate('/build')} className="cf-row">
          <span className="cf-row-label">Routine builder</span>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => navigate('/profile/updates')} className="cf-row">
          <span className="cf-row-label">
            Version history
            <span className="cf-row-hint tnum">v{CURRENT_VERSION}</span>
          </span>
          <ChevronRight size={16} className="text-muted-foreground" aria-hidden="true" />
        </button>
      </Group>

      <Group>
        <button type="button" onClick={() => setConfirmClearOpen(true)} disabled={clearing} className="cf-row is-danger disabled:opacity-50">
          <span className="cf-row-label">{clearing ? 'Clearing data…' : 'Clear all local data'}</span>
        </button>
      </Group>

      <p className="mt-2 text-center text-xs text-muted-foreground/70">Califorge v{CURRENT_VERSION} · Personal Calisthenics · Offline-first</p>

      <BackupSheet
        mode={backupSheetMode}
        counts={{
          sessions: sessions.length,
          customWorkouts: customWorkouts.length,
          bodyweightEntries: bodyweightEntries.length,
        }}
        lastBackupAt={settings.lastBackupAt}
        busy={backupBusy}
        onClose={() => setBackupSheetMode(null)}
        onDownloadFile={doDownloadBackup}
        onCopyJson={doCopyBackup}
        onRestoreBackup={doRestoreBackup}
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

      <AiExportImportSheet
        open={aiSheetOpen}
        athleteProfile={athleteProfile}
        settings={settings}
        sessions={sessions}
        bodyweightEntries={bodyweightEntries}
        busy={aiBusy}
        onClose={() => setAiSheetOpen(false)}
        onSaveDraftProgram={async ({ program, versionRecord }) => {
          setAiBusy(true);
          try {
            await putProgram(program);
            await putProgramVersion(versionRecord);
            setAiSheetOpen(false);
            toast({
              title: 'Draft program saved',
              description: `${program.name} (${program.durationWeeks} weeks) saved locally without altering your active program.`,
            });
          } catch (error) {
            toast({ title: 'Could not save draft', description: error?.message || 'Try again.', variant: 'destructive' });
          } finally {
            setAiBusy(false);
          }
        }}
      />
    </div>
  );
}

function Group({ label, footer, children }) {
  return (
    <section className="cf-group">
      {label && <h2 className="cf-group-label">{label}</h2>}
      <div className="cf-group-card">{children}</div>
      {footer && <p className="cf-group-footer">{footer}</p>}
    </section>
  );
}

function Segment({ label, value, options, onChange }) {
  return (
    <div className="cf-segment" role="group" aria-label={label}>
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
      className="cf-row"
    >
      <span className="cf-row-label">{label}</span>
      <span className={`cf-switch ${value ? 'is-on' : ''}`} aria-hidden="true"><span /></span>
    </button>
  );
}

function DisclosureRow({ label, summary, open, onToggle, children }) {
  return (
    <div className="border-t border-border/70 first:border-t-0">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="cf-row"
      >
        <span className="cf-row-label">
          {label}
          {summary && <span className="cf-row-hint">{summary}</span>}
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-muted-foreground transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="animate-drawer border-t border-border/60 bg-secondary/15 px-4 py-3.5">
          {children}
        </div>
      )}
    </div>
  );
}
