import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Copy, FileCode2, X } from 'lucide-react';
import useDialogFocusTrap from '@/hooks/useDialogFocusTrap';
import {
  AI_PROMPT_TEMPLATES,
  buildAiContextPacket,
  buildExternalAiPrompt,
} from '@/ai/contextBuilder';
import { validateAiProgramImport } from '@/ai/importValidator';
import { buildBuiltinProgramTemplates } from '@/domain/programs';
import { loadCurrentWeek } from '@/lib/storage';

// Calm, zero-backend External AI export/import sheet.
// Privacy-first: display name and workout notes are excluded unless opted in.
export default function AiExportImportSheet({
  open,
  athleteProfile,
  settings,
  sessions = [],
  bodyweightEntries = [],
  busy = false,
  onClose,
  onSaveDraftProgram,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const [tab, setTab] = useState('export'); // 'export' | 'import'
  const [templateId, setTemplateId] = useState('design_program');
  const [includeDisplayName, setIncludeDisplayName] = useState(false);
  const [includeNotes, setIncludeNotes] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pastedJson, setPastedJson] = useState('');

  useDialogFocusTrap(open, dialogRef, closeRef);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      setPastedJson('');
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

  const activeProgram = useMemo(() => {
    const templates = buildBuiltinProgramTemplates();
    const pid = settings?.activeProgram || 'skill';
    return templates[pid] || templates.skill;
  }, [settings?.activeProgram]);

  const contextPacket = useMemo(
    () => buildAiContextPacket({
      athleteProfile: {
        ...athleteProfile,
        displayName: settings?.athleteName || athleteProfile?.displayName,
        equipment: settings?.equipment || athleteProfile?.equipment || [],
        bodyweightKg: Number(settings?.bodyweight) || athleteProfile?.bodyweightKg || 70,
        units: settings?.units === 'lb' ? 'lb' : 'kg',
      },
      activeProgram,
      currentWeek: loadCurrentWeek(activeProgram.id),
      sessions,
      bodyweightEntries,
      options: { includeDisplayName, includeNotes },
    }),
    [activeProgram, athleteProfile, bodyweightEntries, includeDisplayName, includeNotes, sessions, settings],
  );

  const promptText = useMemo(
    () => buildExternalAiPrompt({ templateId, contextPacket }),
    [templateId, contextPacket],
  );

  const packetKb = useMemo(
    () => (new Blob([JSON.stringify(contextPacket)]).size / 1024).toFixed(1),
    [contextPacket],
  );

  const validation = useMemo(() => {
    if (!pastedJson.trim()) return null;
    return validateAiProgramImport(pastedJson, {
      equipment: settings?.equipment || athleteProfile?.equipment || [],
      avoidExerciseIds: athleteProfile?.restrictions?.avoidExerciseIds || [],
    });
  }, [athleteProfile?.equipment, athleteProfile?.restrictions?.avoidExerciseIds, pastedJson, settings?.equipment]);

  if (!open) return null;

  const handleCopyPrompt = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(promptText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = promptText;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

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
        className="cf-sheet max-h-[88dvh] w-full max-w-[460px] overflow-y-auto rounded-t-[24px] px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] animate-scale-in sm:rounded-[24px] sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-border sm:hidden" aria-hidden="true" />

        <div className="flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-lg font-semibold leading-snug tracking-[-0.02em] text-foreground">
            External AI export and import
          </h2>
          <button
            ref={closeRef}
            type="button"
            disabled={busy}
            onClick={() => onClose?.()}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-secondary/50 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-45"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border border-border/70 bg-secondary/30 p-1" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'export'}
            onClick={() => setTab('export')}
            className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'export' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Export prompt
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'import'}
            onClick={() => setTab('import')}
            className={`h-9 rounded-lg text-xs font-semibold transition-colors ${
              tab === 'import' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Import JSON
          </button>
        </div>

        {tab === 'export' ? (
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Prompt template</p>
              {AI_PROMPT_TEMPLATES.map((tpl) => {
                const selected = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setTemplateId(tpl.id)}
                    className={`flex w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      selected
                        ? 'border-foreground/30 bg-secondary text-foreground'
                        : 'border-border/70 bg-secondary/20 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-foreground">{tpl.label}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">{tpl.description}</span>
                    </span>
                    {selected && <Check size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-foreground" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 rounded-xl border border-border/70 bg-secondary/20 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">Privacy redaction</span>
                <span className="tabular-nums text-muted-foreground">{packetKb} KB packet</span>
              </div>
              <label className="flex cursor-pointer items-center justify-between gap-3 text-xs text-muted-foreground">
                <span>Include display name</span>
                <input
                  type="checkbox"
                  checked={includeDisplayName}
                  onChange={(e) => setIncludeDisplayName(e.target.checked)}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between gap-3 text-xs text-muted-foreground">
                <span>Include workout notes</span>
                <input
                  type="checkbox"
                  checked={includeNotes}
                  onChange={(e) => setIncludeNotes(e.target.checked)}
                />
              </label>
            </div>

            <button
              type="button"
              onClick={handleCopyPrompt}
              className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity hover:opacity-90"
              style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              {copied ? <Check size={16} strokeWidth={1.5} aria-hidden="true" /> : <Copy size={16} strokeWidth={1.5} aria-hidden="true" />}
              <span>{copied ? 'Prompt copied' : 'Copy prompt and context'}</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <div>
              <label htmlFor="ai-import-json" className="text-xs font-medium text-muted-foreground">
                Paste program JSON returned by ChatGPT, Claude, or Gemini
              </label>
              <textarea
                id="ai-import-json"
                rows={6}
                value={pastedJson}
                onChange={(e) => setPastedJson(e.target.value)}
                placeholder='{ "name": "6-Week Pull Focus", "durationWeeks": 6, ... }'
                className="mt-2 w-full rounded-xl border border-border bg-secondary/25 p-3 font-mono text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {validation && !validation.valid && (
              <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <p className="font-semibold">Cannot import yet</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {validation.errors.slice(0, 4).map((err) => <li key={err}>{err}</li>)}
                </ul>
              </div>
            )}

            {validation && validation.warnings.length > 0 && (
              <div className="rounded-xl border border-border bg-secondary/40 p-3 text-xs text-muted-foreground">
                <p className="flex items-center gap-1.5 font-medium text-foreground">
                  <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>Warnings ({validation.warnings.length})</span>
                </p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {validation.warnings.slice(0, 4).map((w) => <li key={w}>{w}</li>)}
                </ul>
              </div>
            )}

            {validation?.valid && validation.diff && (
              <div className="rounded-xl border border-border/70 bg-secondary/25 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <FileCode2 size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>{validation.diff.name}</span>
                </p>
                <p className="mt-1 tabular-nums text-muted-foreground">
                  {validation.diff.durationWeeks} weeks · {validation.diff.phaseCount} phases · {validation.diff.workoutCount} workouts · {validation.diff.exerciseCount} exercises
                </p>
                <p className="mt-1 text-muted-foreground">
                  Saves as a new imported draft. Your active program and history stay untouched.
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={busy || !validation?.valid}
              onClick={() => validation?.valid && onSaveDraftProgram?.({
                program: validation.program,
                versionRecord: validation.versionRecord,
              })}
              className="cf-press inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-45"
              style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              <span>{busy ? 'Saving…' : 'Save as imported draft'}</span>
            </button>
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}
