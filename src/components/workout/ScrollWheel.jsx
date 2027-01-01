import React, { useEffect, useId, useRef } from 'react';
import { triggerFeedback } from '@/lib/workoutFeedback';

export const WHEEL_ITEM_H = 44;
export const WHEEL_VISIBLE_ROWS = 5;
export const WHEEL_PAD = ((WHEEL_VISIBLE_ROWS - 1) / 2) * WHEEL_ITEM_H;

// Apple-style tactile scroll wheel drum:
// - Composite-only transform: scale() + opacity for cylindrical depth (no font-size reflow)
// - Native scroll-snap on touch + smooth pointer drag with momentum on desktop
// - Single-notch mouse wheel stepping so desktop scroll never overshoots wildly
// - Reliable initial centering across vaul portal mount frames
export default function ScrollWheel({
  open,
  values,
  selectedIndex,
  onSelectIndex,
  formatOption = (v) => String(v),
  unit = '',
  ariaLabel,
  onEnter,
}) {
  const wheelId = useId().replace(/:/g, '');
  const scrollRef = useRef(null);
  const settleRef = useRef(null);
  const lastIndexRef = useRef(selectedIndex);
  const selectedIndexRef = useRef(selectedIndex);
  const initializingRef = useRef(false);
  const wheelAccumRef = useRef(0);
  const dragRef = useRef({ active: false, startY: 0, startScrollTop: 0, moved: false });

  selectedIndexRef.current = selectedIndex;

  const clampIndex = (idx) => Math.max(0, Math.min(values.length - 1, idx));

  const prefersReducedMotion = () =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const jumpToIndex = (idx, smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    const clamped = clampIndex(idx);
    const targetTop = clamped * WHEEL_ITEM_H;
    if (smooth && !prefersReducedMotion()) {
      el.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else {
      el.scrollTop = targetTop;
    }
  };

  // Center reliably when the sheet opens (vaul mounts portal a frame later).
  useEffect(() => {
    if (!open) return undefined;
    const targetIdx = clampIndex(selectedIndexRef.current);
    lastIndexRef.current = targetIdx;
    initializingRef.current = true;
    let cancelled = false;
    let timer = 0;
    let releaseTimer = 0;

    const centre = (attempt) => {
      if (cancelled) return;
      const el = scrollRef.current;
      if (el && el.clientHeight > 0) {
        el.scrollTop = targetIdx * WHEEL_ITEM_H;
        releaseTimer = setTimeout(() => {
          if (!cancelled) {
            if (scrollRef.current) scrollRef.current.scrollTop = targetIdx * WHEEL_ITEM_H;
            initializingRef.current = false;
          }
        }, 90);
        return;
      }
      if (attempt < 12) timer = setTimeout(() => centre(attempt + 1), 30);
      else initializingRef.current = false;
    };

    centre(0);
    return () => {
      cancelled = true;
      initializingRef.current = false;
      clearTimeout(timer);
      clearTimeout(releaseTimer);
    };
  }, [open]);

  // Keep scroll aligned when selectedIndex changes externally (stepper buttons, presets, step change).
  useEffect(() => {
    if (!open || initializingRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    const currentIdx = clampIndex(Math.round(el.scrollTop / WHEEL_ITEM_H));
    if (currentIdx !== selectedIndex) {
      lastIndexRef.current = selectedIndex;
      jumpToIndex(selectedIndex, true);
    }
  }, [selectedIndex, open, values.length]);

  useEffect(() => () => {
    if (settleRef.current) clearTimeout(settleRef.current);
  }, []);

  const handleScroll = () => {
    if (initializingRef.current) return;
    if (settleRef.current) clearTimeout(settleRef.current);
    const el = scrollRef.current;
    if (!el || values.length === 0) return;

    const idx = clampIndex(Math.round(el.scrollTop / WHEEL_ITEM_H));
    if (idx !== lastIndexRef.current) {
      lastIndexRef.current = idx;
      triggerFeedback('tick');
      onSelectIndex?.(idx);
    }

    // Gentle settle snap only after momentum finishes (140ms, not 55ms).
    settleRef.current = setTimeout(() => {
      const node = scrollRef.current;
      if (!node || dragRef.current.active) return;
      const settledIdx = clampIndex(Math.round(node.scrollTop / WHEEL_ITEM_H));
      const targetTop = settledIdx * WHEEL_ITEM_H;
      if (Math.abs(node.scrollTop - targetTop) > 1) {
        node.scrollTo({
          top: targetTop,
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        });
      }
      if (settledIdx !== selectedIndexRef.current) {
        lastIndexRef.current = settledIdx;
        onSelectIndex?.(settledIdx);
      }
    }, 140);
  };

  // Smooth single-notch mouse-wheel stepping on desktop.
  const handleWheel = (event) => {
    if (Math.abs(event.deltaY) < 1) return;
    event.preventDefault();
    wheelAccumRef.current += event.deltaY;
    const threshold = 28;
    if (Math.abs(wheelAccumRef.current) >= threshold) {
      const steps = Math.trunc(wheelAccumRef.current / threshold);
      wheelAccumRef.current -= steps * threshold;
      const nextIdx = clampIndex(selectedIndexRef.current + (steps > 0 ? 1 : -1));
      if (nextIdx !== selectedIndexRef.current) {
        lastIndexRef.current = nextIdx;
        triggerFeedback('tick');
        onSelectIndex?.(nextIdx);
        jumpToIndex(nextIdx, true);
      }
    }
  };

  // Desktop mouse drag-to-spin (touch uses native inertial scroll).
  const handlePointerDown = (event) => {
    if (event.pointerType === 'touch') return;
    const el = scrollRef.current;
    if (!el) return;
    dragRef.current = {
      active: true,
      startY: event.clientY,
      startScrollTop: el.scrollTop,
      moved: false,
    };
    el.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!dragRef.current.active) return;
    const el = scrollRef.current;
    if (!el) return;
    const dy = event.clientY - dragRef.current.startY;
    if (Math.abs(dy) > 4) dragRef.current.moved = true;
    el.scrollTop = dragRef.current.startScrollTop - dy;
  };

  const handlePointerUp = (event) => {
    if (!dragRef.current.active) return;
    const el = scrollRef.current;
    const moved = dragRef.current.moved;
    dragRef.current.active = false;
    el?.releasePointerCapture?.(event.pointerId);
    if (el && moved) {
      const settledIdx = clampIndex(Math.round(el.scrollTop / WHEEL_ITEM_H));
      lastIndexRef.current = settledIdx;
      onSelectIndex?.(settledIdx);
      jumpToIndex(settledIdx, true);
    }
  };

  const handleKeyDown = (event) => {
    const idx = selectedIndexRef.current;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = clampIndex(idx + 1);
      lastIndexRef.current = next;
      triggerFeedback('tick');
      onSelectIndex?.(next);
      jumpToIndex(next, true);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const next = clampIndex(idx - 1);
      lastIndexRef.current = next;
      triggerFeedback('tick');
      onSelectIndex?.(next);
      jumpToIndex(next, true);
    } else if (event.key === 'PageDown') {
      event.preventDefault();
      const next = clampIndex(idx + 5);
      lastIndexRef.current = next;
      triggerFeedback('selection');
      onSelectIndex?.(next);
      jumpToIndex(next, true);
    } else if (event.key === 'PageUp') {
      event.preventDefault();
      const next = clampIndex(idx - 5);
      lastIndexRef.current = next;
      triggerFeedback('selection');
      onSelectIndex?.(next);
      jumpToIndex(next, true);
    } else if (event.key === 'Enter' && onEnter) {
      event.preventDefault();
      onEnter();
    }
  };

  return (
    <div
      className="console-wheel-wrap"
      style={{ height: WHEEL_VISIBLE_ROWS * WHEEL_ITEM_H }}
      data-vaul-no-drag
    >
      <div
        ref={scrollRef}
        className="console-wheel"
        role="listbox"
        aria-label={ariaLabel}
        aria-activedescendant={`${wheelId}-${selectedIndex}`}
        tabIndex={0}
        onScroll={handleScroll}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
      >
        <div style={{ height: WHEEL_PAD }} aria-hidden="true" />
        {values.map((option, index) => {
          const dist = Math.abs(index - selectedIndex);
          const depthClass =
            dist === 0 ? 'is-selected' : dist === 1 ? 'is-near' : 'is-far';
          return (
            <button
              key={option}
              id={`${wheelId}-${index}`}
              type="button"
              role="option"
              aria-selected={dist === 0}
              className={`console-wheel-item ${depthClass}`}
              onClick={() => {
                if (dragRef.current.moved) return;
                lastIndexRef.current = index;
                triggerFeedback('selection');
                onSelectIndex?.(index);
                jumpToIndex(index, true);
              }}
            >
              <span>{formatOption(option)}</span>
              {dist === 0 && unit && <span className="console-wheel-unit">{unit}</span>}
            </button>
          );
        })}
        <div style={{ height: WHEEL_PAD }} aria-hidden="true" />
      </div>
      <div className="console-wheel-band" style={{ top: WHEEL_PAD }} aria-hidden="true" />
    </div>
  );
}
