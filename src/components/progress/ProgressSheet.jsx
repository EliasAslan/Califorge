import React, { useRef } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { haptic } from '@/lib/workoutFeedback';
import useScrollEdges from '@/hooks/useScrollEdges';

// Shared vaul bottom sheet for Progress bento tiles.
// Uses the app's standard surface/scrim tokens so light and dark themes match,
// with 1:1 drag-to-dismiss, momentum projection, and scroll-edge fades.
export default function ProgressSheet({
  open,
  onOpenChange,
  title,
  subtitle,
  children,
  footer,
}) {
  const scrollRef = useRef(null);
  const topFadeRef = useRef(null);
  const bottomFadeRef = useRef(null);
  useScrollEdges(scrollRef, topFadeRef, bottomFadeRef, [open, title]);

  const handleOpenChange = (nextOpen) => {
    if (nextOpen !== open) haptic('selection');
    onOpenChange(nextOpen);
  };

  return (
    <Drawer.Root open={open} onOpenChange={handleOpenChange} shouldScaleBackground={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-[100] bg-black/60" />
        <Drawer.Content className="cf-sheet fixed inset-x-0 bottom-0 z-[101] mx-auto flex max-h-[86dvh] w-full max-w-[540px] flex-col rounded-t-[28px] outline-none">
          <div
            aria-hidden="true"
            className="mx-auto mt-3 h-1 w-9 shrink-0 rounded-full bg-border"
          />

          <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-4">
            <div className="min-w-0">
              <Drawer.Title className="truncate text-[17px] font-semibold leading-snug tracking-[-0.02em] text-foreground">
                {title}
              </Drawer.Title>
              {subtitle ? (
                <Drawer.Description className="mt-0.5 truncate text-[12px] font-medium text-muted-foreground tabular-nums">
                  {subtitle}
                </Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">{title}</Drawer.Description>
              )}
            </div>
            <Drawer.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="cf-press grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary/70 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </Drawer.Close>
          </div>

          <div className="cf-scroll-wrap" style={{ '--scroll-fade-bg': 'hsl(var(--card))' }}>
            <div ref={topFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-top" />
            <div
              ref={scrollRef}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6"
              style={!footer ? { paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' } : undefined}
            >
              {children}
            </div>
            <div ref={bottomFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-bottom" />
          </div>

          {footer && (
            <div
              className="border-t border-border/70 px-5 pt-3.5"
              style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
              {footer}
            </div>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
