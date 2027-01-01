import React, { useRef } from 'react';
import { Drawer } from 'vaul';
import { X } from 'lucide-react';
import { haptic } from '@/lib/workoutFeedback';
import useScrollEdges from '@/hooks/useScrollEdges';

// Shared bottom sheet for the in-session console.
export default function ConsoleSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className = '',
  onOverlayClick,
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
        <Drawer.Overlay
          className="fixed inset-0 z-50 bg-black/70"
          onClick={onOverlayClick}
        />
        <Drawer.Content className={`console-sheet ${className}`}>
          <div aria-hidden="true" className="mx-auto mt-3.5 h-1 w-10 rounded-full bg-[var(--console-line)]" />
          <div className="flex items-center justify-between gap-3 px-6 pb-3 pt-4">
            <div className="min-w-0">
              <Drawer.Title className="truncate text-[15px] font-semibold text-[var(--console-chalk)]">
                {title}
              </Drawer.Title>
              <Drawer.Description className="sr-only">
                {description || title}
              </Drawer.Description>
            </div>
            <Drawer.Close asChild>
              <button
                type="button"
                aria-label="Close"
                className="console-icon-button shrink-0"
              >
                <X size={16} />
              </button>
            </Drawer.Close>
          </div>
          <div className="cf-scroll-wrap" style={{ '--scroll-fade-bg': 'var(--console-surface)' }}>
            <div ref={topFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-top" />
            <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-5">{children}</div>
            <div ref={bottomFadeRef} aria-hidden="true" className="cf-edge-fade cf-edge-fade-bottom" />
          </div>
          {footer && (
            <div
              className="border-t border-[var(--console-line)] px-6 pt-4"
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
