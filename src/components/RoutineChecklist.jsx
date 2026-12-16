import React from 'react';
import { Check } from 'lucide-react';
import { haptic } from '@/lib/workoutFeedback';

export const routineItemKey = (item) => `${item.name}::${item.detail}`;

// Minimal Notion/macOS-style checklist used for warm-ups, cooldowns, and recovery.
// Tap any row to check it off: just the drill name and short target/duration.
export default function RoutineChecklist({
  items,
  state,
  tone = 'default',
  className = '',
}) {
  if (!items?.length) return null;
  const isConsole = tone === 'console';

  const handleToggle = (key) => {
    haptic('selection');
    state.toggle(key);
  };

  return (
    <ul
      className={
        isConsole
          ? `divide-y divide-[var(--console-line)] border-t border-[var(--console-line)] ${className}`
          : `animate-drawer surface-subtle divide-y divide-border/50 overflow-hidden rounded-2xl ${className}`
      }
    >
      {items.map((item) => {
        const key = routineItemKey(item);
        const checked = state.completed.includes(key);
        return (
          <li key={key}>
            <button
              type="button"
              onClick={() => handleToggle(key)}
              role="checkbox"
              aria-checked={checked}
              className={
                isConsole
                  ? 'flex min-h-[44px] w-full items-center gap-3 py-2.5 text-left transition-colors'
                  : 'flex min-h-[44px] w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-foreground/[0.03]'
              }
            >
              <span
                className={`grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border transition-colors ${
                  checked
                    ? isConsole
                      ? 'border-[var(--console-chalk)] bg-[var(--console-chalk)] text-[var(--console-bg)]'
                      : 'border-foreground bg-foreground text-background'
                    : isConsole
                      ? 'border-[var(--console-line-strong)]'
                      : 'border-muted-foreground/45'
                }`}
                aria-hidden="true"
              >
                {checked && <Check size={11} strokeWidth={3} />}
              </span>
              <span
                className={`min-w-0 flex-1 truncate text-[13.5px] font-medium ${
                  checked
                    ? isConsole
                      ? 'text-[var(--console-steel)] line-through opacity-75'
                      : 'text-muted-foreground line-through'
                    : isConsole
                      ? 'text-[var(--console-chalk)]'
                      : 'text-foreground'
                }`}
              >
                {item.name}
              </span>
              {item.detail && (
                <span
                  className={`shrink-0 text-[12px] tabular-nums ${
                    isConsole ? 'text-[var(--console-steel)]' : 'text-muted-foreground'
                  }`}
                >
                  {item.detail}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
