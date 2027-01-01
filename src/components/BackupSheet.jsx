import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, FileUp, Layers, RefreshCw, X } from 'lucide-react';
import useDialogFocusTrap from '@/hooks/useDialogFocusTrap';

function parseBackupJson(raw) {
  const text = String(raw || '').trim();
  if (!text) return { backup: null, error: null };
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sessions)) {
      return { backup: null, error: 'Not a valid Califorge backup (missing workout sessions).' };
    }
    if (parsed.customWorkouts != null && !Array.isArray(parsed.customWorkouts)) {
      return { backup: null, error: 'Backup routine list is malformed.' };
    }
    if (parsed.bodyweightEntries != null && !Array.isArray(parsed.bodyweightEntries)) {
      return { backup: null, error: 'Backup weigh-in list is malformed.' };
    }
    const optionalArrays = ['programs', 'programVersions', 'enrollments', 'weekInstances', 'weeklyReviews'];
    if (optionalArrays.some((key) => parsed[key] != null && !Array.isArray(parsed[key]))) {
      return { backup: null, error: 'Backup program or progression records are malformed.' };
    }
    if (parsed.athleteProfile != null && (typeof parsed.athleteProfile !== 'object' || Array.isArray(parsed.athleteProfile))) {
      return { backup: null, error: 'Backup athlete profile is malformed.' };
    }
    // Older backups (v1-v4) may omit routines, weigh-ins, or v3 stores; default cleanly.
    return {
      backup: {
        ...parsed,
        customWorkouts: parsed.customWorkouts || [],
        bodyweightEntries: parsed.bodyweightEntries || [],
      },
      error: null,
    };
  } catch {
    return { backup: null, error: 'Could not parse JSON. Check that the entire backup was copied.' };
  }
}

function formatBackupDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// Theme-consistent bottom sheet / centered modal for Backup Export & Restore.
// Supports JSON file download/upload, copy-paste JSON backup, preview counts,
// and Merge (recommended) vs Replace restore modes.
export default function BackupSheet({
  mode, // 'export' | 'restore' | null
  counts = { sessions: 0, customWorkouts: 0, bodyweightEntries: 0 },
  lastBackupAt = null,
  busy = false,
  onClose,
  onDownloadFile,
  onCopyJson,
  onRestoreBackup, // (backup, 'merge' | 'replace') => Promise<void>
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const [pastedText, setPastedText] = useState('');
  const [loadedFileName, setLoadedFileName] = useState('');
  const [fileBackup, setFileBackup] = useState(null);
  const [fileError, setFileError] = useState('');
  const [restoreMode, setRestoreMode] = useState('merge');
  const [copied, setCopied] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const copiedTimerRef = useRef(null);
  const errorId = useId();

  useEffect(() => () => window.clearTimeout(copiedTimerRef.current), []);
  // Any change to the backup or mode re-arms the destructive confirmation.
  useEffect(() => { setConfirmReplace(false); }, [restoreMode, pastedText, fileBackup]);

  const open = mode === 'export' || mode === 'restore';
  useDialogFocusTrap(open, dialogRef);

  useEffect(() => {
    if (!open) {
      setPastedText('');
      setLoadedFileName('');
      setFileBackup(null);
      setFileError('');
      setRestoreMode('merge');
      setCopied(false);
      return undefined;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, onClose]);

  if (!open) return null;

  const pastedResult = parseBackupJson(pastedText);
  const activeBackup = fileBackup || pastedResult.backup;
  const activeError = fileError || pastedResult.error;

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const { backup, error } = parseBackupJson(text);
      if (error || !backup) {
        setFileBackup(null);
        setLoadedFileName('');
        setFileError(error || 'This file is not a valid Califorge backup.');
        return;
      }
      setPastedText('');
      setFileError('');
      setFileBackup(backup);
      setLoadedFileName(file.name);
    } catch {
      setFileBackup(null);
      setLoadedFileName('');
      setFileError('Could not read the selected file.');
    }
  };

  const handleCopy = async () => {
    const ok = await onCopyJson?.();
    if (ok) {
      setCopied(true);
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const lastDate = formatBackupDate(lastBackupAt);

  return createPortal(
    <div
      className="cf-scrim fixed inset-0 z-[110] flex items-end justify-center p-0 animate-fade-in sm:items-center sm:p-4"
      onClick={() => { if (!busy) onClose?.(); }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="cf-sheet w-full max-w-[460px] max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-[24px] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-scale-in sm:rounded-[24px] sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border sm:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={titleId} className="text-lg font-extrabold leading-snug tracking-[-0.02em] text-foreground">
              {mode === 'export' ? 'Export backup' : 'Restore backup'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {mode === 'export'
                ? 'Save your workout logs, custom routines, weigh-ins, and settings as JSON.'
                : 'Load a backup file or paste copied backup JSON to merge or restore.'}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onClose?.()}
            aria-label="Close"
            className="cf-press flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground hover:text-foreground disabled:opacity-45"
          >
            <X size={16} />
          </button>
        </div>

        {mode === 'export' ? (
          <div className="mt-4 space-y-3.5">
            <div className="rounded-2xl border border-border bg-secondary/45 px-4 py-3">
              <p className="text-[11px] font-semibold text-muted-foreground">Included in backup</p>
              <p className="tnum mt-1 text-sm font-bold text-foreground">
                {counts.sessions} {counts.sessions === 1 ? 'session' : 'sessions'} · {counts.customWorkouts} {counts.customWorkouts === 1 ? 'routine' : 'routines'} · {counts.bodyweightEntries} {counts.bodyweightEntries === 1 ? 'weigh-in' : 'weigh-ins'}
              </p>
              <p className="mt-1 text-[11.5px] text-muted-foreground">
                {lastDate ? `Last backed up ${lastDate}` : 'Not backed up yet'}
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={busy}
                onClick={onDownloadFile}
                className="cf-press flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 text-sm font-bold text-[var(--brand-fg)] disabled:opacity-45"
              >
                <Download size={16} aria-hidden="true" />
                {busy ? 'Preparing backup…' : 'Download JSON file'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCopy}
                className="cf-press flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-45"
              >
                {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                {copied ? 'Copied backup JSON' : 'Copy backup JSON'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {/* File picker + Paste input */}
            <div className="space-y-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={handleFileChange}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="cf-press flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-45"
              >
                <FileUp size={16} aria-hidden="true" />
                {loadedFileName ? `Loaded: ${loadedFileName}` : 'Choose JSON backup file'}
              </button>

              <div>
                <label htmlFor="cf-backup-paste" className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                  Or paste backup JSON
                </label>
                <textarea
                  id="cf-backup-paste"
                  aria-invalid={Boolean(activeError)}
                  aria-describedby={activeError ? errorId : undefined}
                  rows={4}
                  value={pastedText}
                  onChange={(e) => {
                    setFileBackup(null);
                    setLoadedFileName('');
                    setFileError('');
                    setPastedText(e.target.value);
                  }}
                  placeholder='{"app":"Califorge","sessions":[...]}'
                  className="w-full rounded-xl border border-border bg-background px-3 py-2.5 font-mono text-xs text-foreground placeholder:text-muted-foreground/60 focus:border-foreground/40 focus:outline-none"
                />
              </div>
            </div>

            {activeError && (
              <p id={errorId} role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
                {activeError}
              </p>
            )}

            {activeBackup && (
              <div className="space-y-3 rounded-2xl border border-border bg-secondary/45 p-3.5">
                <div>
                  <p className="text-[11px] font-semibold text-muted-foreground">Backup preview</p>
                  <p className="tnum mt-1 text-sm font-bold text-foreground">
                    {activeBackup.sessions.length} {activeBackup.sessions.length === 1 ? 'session' : 'sessions'} · {activeBackup.customWorkouts.length} {activeBackup.customWorkouts.length === 1 ? 'routine' : 'routines'} · {(activeBackup.bodyweightEntries || []).length} {(activeBackup.bodyweightEntries || []).length === 1 ? 'weigh-in' : 'weigh-ins'}
                  </p>
                  {activeBackup.exportedAt && formatBackupDate(activeBackup.exportedAt) && (
                    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                      Exported {formatBackupDate(activeBackup.exportedAt)}
                    </p>
                  )}
                </div>

                {/* Merge vs Replace mode */}
                <div
                  className="space-y-1.5"
                  role="radiogroup"
                  aria-label="Restore mode"
                  onKeyDown={(event) => {
                    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                    event.preventDefault();
                    const next = restoreMode === 'merge' ? 'replace' : 'merge';
                    setRestoreMode(next);
                    event.currentTarget.querySelector(`[data-mode="${next}"]`)?.focus();
                  }}
                >
                  <button
                    type="button"
                    role="radio"
                    data-mode="merge"
                    tabIndex={restoreMode === 'merge' ? 0 : -1}
                    aria-checked={restoreMode === 'merge'}
                    onClick={() => setRestoreMode('merge')}
                    className={`cf-press flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                      restoreMode === 'merge'
                        ? 'border-[var(--brand)] bg-card'
                        : 'border-border bg-card/50 hover:bg-card'
                    }`}
                  >
                    <Layers size={15} className="mt-0.5 shrink-0 text-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-foreground">Merge with current data</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                        Keeps existing workouts and adds missing records without duplicates.
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="radio"
                    data-mode="replace"
                    tabIndex={restoreMode === 'replace' ? 0 : -1}
                    aria-checked={restoreMode === 'replace'}
                    onClick={() => setRestoreMode('replace')}
                    className={`cf-press flex w-full items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                      restoreMode === 'replace'
                        ? 'border-destructive bg-card'
                        : 'border-border bg-card/50 hover:bg-card'
                    }`}
                  >
                    <RefreshCw size={15} className="mt-0.5 shrink-0 text-destructive" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-foreground">Replace all local data</span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
                        Overwrites current workouts, routines, and settings with this snapshot.
                      </span>
                    </span>
                  </button>
                </div>

                {restoreMode === 'replace' && confirmReplace && (
                  <div role="alert" className="rounded-xl border border-destructive/50 bg-destructive/10 p-3 text-xs leading-snug text-foreground">
                    <p className="font-bold text-destructive">This can't be undone.</p>
                    <p className="mt-1 text-muted-foreground">
                      Your {counts.sessions} {counts.sessions === 1 ? 'session' : 'sessions'}, {counts.customWorkouts} {counts.customWorkouts === 1 ? 'routine' : 'routines'} and {counts.bodyweightEntries ?? 0} weigh-ins on this device will be deleted and replaced. A workout in progress is kept.
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (restoreMode === 'replace' && !confirmReplace) {
                      setConfirmReplace(true);
                      return;
                    }
                    onRestoreBackup?.(activeBackup, restoreMode);
                  }}
                  className={`cf-press flex h-12 w-full items-center justify-center rounded-xl px-4 text-sm font-bold transition-opacity hover:opacity-90 disabled:opacity-45 ${
                    restoreMode === 'replace'
                      ? 'bg-destructive text-destructive-foreground'
                      : 'bg-[var(--brand)] text-[var(--brand-fg)]'
                  }`}
                >
                  {busy
                    ? 'Restoring…'
                    : restoreMode === 'merge'
                      ? 'Merge backup'
                      : confirmReplace
                        ? 'Yes, delete and replace my data'
                        : 'Replace all local data'}
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}
