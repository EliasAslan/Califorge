import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import useDialogFocusTrap from '@/hooks/useDialogFocusTrap';

// Accessible in-app confirmation sheet (bottom sheet on mobile, centered dialog on desktop).
// Replaces native window.confirm dialogs across Califorge so destructive and reset actions
// remain calm, theme-consistent, keyboard-accessible, and reliable inside PWAs/iframes.
export default function ConfirmSheet({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);

  useDialogFocusTrap(open, dialogRef, cancelRef);

  useEffect(() => {
    if (!open) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-background/75 p-0 backdrop-blur-sm animate-fade-in sm:items-center sm:p-4"
      onClick={() => { if (!busy) onCancel?.(); }}
    >
      <section
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="w-full max-w-[440px] rounded-t-[24px] border border-border bg-card px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl animate-scale-in sm:rounded-[24px] sm:p-5"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto mb-3.5 h-1 w-9 rounded-full bg-border sm:hidden" aria-hidden="true" />
        <h2 id={titleId} className="text-lg font-extrabold leading-snug tracking-[-0.02em] text-foreground">
          {title}
        </h2>
        {description && (
          <p id={descId} className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            type="button"
            disabled={busy}
            onClick={() => onCancel?.()}
            className="apex-press inline-flex h-12 w-full items-center justify-center rounded-xl border border-border bg-secondary/50 px-4 text-sm font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-45 sm:w-auto sm:min-w-[104px]"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirm?.()}
            className={`apex-press inline-flex h-12 w-full items-center justify-center rounded-xl px-5 text-sm font-bold transition-opacity hover:opacity-90 disabled:opacity-45 sm:w-auto sm:min-w-[128px] ${
              destructive
                ? 'bg-destructive text-destructive-foreground'
                : 'bg-[var(--brand)] text-[var(--brand-fg)]'
            }`}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
