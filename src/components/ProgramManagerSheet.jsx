import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Pencil, Plus, X } from 'lucide-react';
import useDialogFocusTrap from '@/hooks/useDialogFocusTrap';

const ORIGIN_LABELS = {
  builtin: 'Built-in',
  cloned: 'Cloned',
  imported: 'Imported',
  personalized: 'Personalized',
};

// Calm program manager: lists built-in and saved user programs, distinguishes
// origin and version, switches active enrollment safely, and supports
// copy-on-write editing of user programs without mutating built-in templates.
export default function ProgramManagerSheet({
  open,
  activeProgramId,
  builtinPrograms = [],
  userPrograms = [],
  busy = false,
  onClose,
  onSelectProgram,
  onCloneProgram,
  onSaveEdit,
  onCreateNew,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const [editing, setEditing] = useState(null); // { program, name, blurb }

  useDialogFocusTrap(open, dialogRef, closeRef);

  useEffect(() => {
    if (!open) {
      setEditing(null);
      return undefined;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        if (editing) setEditing(null);
        else onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, editing, onClose]);

  if (!open) return null;

  const allPrograms = [
    ...builtinPrograms,
    ...userPrograms.slice().sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))),
  ];

  const handleSaveEdit = async () => {
    if (!editing || !editing.name.trim()) return;
    await onSaveEdit?.(editing.program, {
      name: editing.name.trim(),
      blurb: editing.blurb.trim(),
    });
    setEditing(null);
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
          <div className="flex items-baseline gap-2">
            <h2 id={titleId} className="text-lg font-semibold leading-snug tracking-[-0.02em] text-foreground">
              {editing ? `Edit ${editing.program.name}` : 'Programs'}
            </h2>
            {!editing && (
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {allPrograms.length}
              </span>
            )}
          </div>
          <button
            ref={closeRef}
            type="button"
            disabled={busy}
            onClick={() => (editing ? setEditing(null) : onClose?.())}
            aria-label="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-secondary/50 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-45"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>

        {editing ? (
          <div className="mt-4 space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Saving creates version {Number(editing.program.version || 1) + 1} and keeps earlier version snapshots intact for past sessions.
            </p>
            <div>
              <label htmlFor="edit-prog-name" className="text-xs font-medium text-muted-foreground">
                Program name
              </label>
              <input
                id="edit-prog-name"
                type="text"
                value={editing.name}
                onChange={(e) => setEditing((prev) => ({ ...prev, name: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border border-border bg-secondary/20 px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div>
              <label htmlFor="edit-prog-blurb" className="text-xs font-medium text-muted-foreground">
                Description
              </label>
              <input
                id="edit-prog-blurb"
                type="text"
                value={editing.blurb}
                onChange={(e) => setEditing((prev) => ({ ...prev, blurb: e.target.value }))}
                className="mt-1.5 h-10 w-full rounded-xl border border-border bg-secondary/20 px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditing(null)}
                className="cf-press inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border bg-transparent text-sm font-medium text-muted-foreground hover:bg-secondary/40 hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy || !editing.name.trim()}
                onClick={handleSaveEdit}
                className="cf-press inline-flex h-11 flex-1 items-center justify-center rounded-xl text-sm font-semibold disabled:opacity-45"
                style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
              >
                {busy ? 'Saving…' : `Save v${Number(editing.program.version || 1) + 1}`}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {allPrograms.map((prog) => {
              const isActive = prog.id === activeProgramId;
              const isBuiltin = prog.origin === 'builtin';
              const originLabel = ORIGIN_LABELS[prog.origin] || 'Saved';
              return (
                <article
                  key={prog.id}
                  className={`rounded-2xl border p-3.5 ${
                    isActive ? 'border-brand-soft bg-brand-soft' : 'border-border/70 bg-secondary/15'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-foreground">{prog.name}</p>
                        <span className="rounded-md border border-border/70 bg-card px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                          {originLabel}
                        </span>
                        <span className="text-[11px] tabular-nums text-muted-foreground">
                          v{prog.version || 1} · {prog.durationWeeks || 8}w
                        </span>
                      </div>
                      {prog.blurb && (
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{prog.blurb}</p>
                      )}
                    </div>
                    {isActive && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-foreground">
                        <Check size={14} strokeWidth={2} aria-hidden="true" />
                        <span>Active</span>
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {!isActive && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSelectProgram?.(prog)}
                        className="cf-press inline-flex h-9 items-center justify-center rounded-xl px-3 text-xs font-semibold disabled:opacity-45"
                        style={{ background: 'var(--brand)', color: 'var(--brand-fg)' }}
                      >
                        Switch to program
                      </button>
                    )}
                    {isBuiltin ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onCloneProgram?.(prog)}
                        className="cf-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-45"
                      >
                        <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
                        <span>Clone to edit</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setEditing({ program: prog, name: prog.name || '', blurb: prog.blurb || '' })}
                        className="cf-press inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-45"
                      >
                        <Pencil size={14} strokeWidth={1.5} aria-hidden="true" />
                        <span>Edit details</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            {onCreateNew && (
              <button
                type="button"
                disabled={busy}
                onClick={onCreateNew}
                className="cf-press mt-2 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary/35 px-4 text-sm font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-45"
              >
                <Plus size={15} strokeWidth={2} aria-hidden="true" />
                <span>Create or import a new program</span>
              </button>
            )}
          </div>
        )}
      </section>
    </div>,
    document.body,
  );
}
