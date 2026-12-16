# Califorge — Living Product Improvement Plan

Califorge is an offline-first calisthenics training companion built for fast, distraction-free session logging, adaptive progression, and honest progress tracking.

---

## Core Product Principles

1. **Training correctness & data safety first:** Active sessions, rest timers, set logs, units, and backups must never lose, corrupt, or duplicate athlete data.
2. **One source of truth across screens:** Every set counter, chart, weekly summary, and status indicator across Home, Active Banner, Workout Console, Progress, and History must agree.
3. **Calm, restrained design:** Obsidian/chalk surfaces, crisp typographic hierarchy, strong Light & Dark theme contrast, and zero decorative chrome or redundant actions.
4. **Honest loading & recovery:** Storage errors and async IndexedDB reads must be surfaced explicitly — never silently swallowed or disguised as empty history.
5. **Accessible motion, keyboard & audio:** Dialogs trap and restore focus, reduced motion is respected, and every feedback cue has a clear visual counterpart.

---

## Completed Improvements (Product-Excellence Pass)

### P1 — Session Reliability & Data Safety
- **Rest countdown freezes on pause:** Pausing an active workout during rest (in Guided or Overview mode, or via stale auto-pause) snapshots remaining rest seconds (`pausedRestSec`) and halts countdown/audio until resumed.
- **Idempotent workout saving:** Built sessions carry collision-safe unique IDs and `WorkoutSummary` locks saves synchronously with a ref guard, passing the session ID through IndexedDB `put` so double-taps or retries cannot duplicate history entries.
- **Non-skipped set accounting:** Both `WorkoutSession` and `ActiveWorkoutBanner` exclude skipped sets from completed-set counts so dock, console, Home, and Summary agree.
- **Surfaced `localStorage` errors:** Quota or storage-blocked write failures dispatch a throttled `califorge:storage-error` warning toast instead of failing silently.
- **Explicit IndexedDB loading & error recovery:** Home, Progress, History, Week Detail, Cycle Load, Skill Tracks, Habits, Muscle Balance, Personal Records, and Weight Progress handle `isLoading` (eliminating empty-state flashes) and `isError` (with retryable banners).
- **Offline service worker hygiene:** Bumped shell cache version (`califorge-shell-v2`), pruned legacy caches, and guarded navigation caching to HTTP 200 responses only.

### P2 — Truthful Metrics, Navigation & Friction Removal
- **Aligned Progress metrics:** `OverviewWidget` 7-day rhythm bars and weekly totals now share the exact same active-program session filter, matching `WeekDetail`.
- **Multi-session day support:** `WeekDetail` lists every session completed on a given date instead of hiding a second same-day workout.
- **1-set session completion on Home:** Quick 1-set or single-block custom workouts now properly mark today as completed on Home.
- **Home action cleanup:** Removed duplicate rest-day `"Train anyway"` button and stacked duplicate `"Start workout"` button; subscribed Home and Progress to live settings/session change events.
- **Weigh-in deletion:** Added confirmation-protected deletion of mistaken weigh-in entries in `WeightProgress` backed by `deleteBodyweightEntry`.
- **First-time equipment nudge:** Added a quiet, dismissible inline prompt on Home for brand-new athletes to tailor their default gear list.
- **Router & back-navigation consistency:** Replaced hardcoded `/progress` back links with history-aware `BackButton` and migrated `PhaseDetail` to React Router `useSearchParams`.

### P3 — Copy, Branding, Contrast & Accessibility
- **Unified Califorge identity:** Updated visible branding across Settings, reminders, backups, 404 screen, and PWA manifest to **Califorge** with consistent **Program** and **Cycle** terminology while keeping legacy `"APEX"` backup imports and storage keys 100% compatible.
- **Clear labels & locale formatting:** Replaced `"Prehab d"` with `"Prehab"`, standardized detail-screen headings to sentence case, and removed hardcoded `"en-US"` date formatting on Home.
- **Light-theme & surface consistency:** Replaced hardcoded dark/muted colors on Skill Tree badges and Build's `"All"` filter chip with semantic tokens; aligned `Home` and `ExerciseDetail` to `.surface` / `.surface-subtle`; rounded the Workout Summary note input.
- **Dialog keyboard accessibility:** Added `useDialogFocusTrap` (Tab wrapping + focus restoration on close) to `ConfirmSheet`, `BackupSheet`, and the Routine Builder modal.

---

## Verification Checklist

- [x] `npm run typecheck` passes with zero errors.
- [x] `npm test` passes including regression coverage for rest-pause freeze/resume, idempotent session upsert, bodyweight entry deletion, and storage recovery.
- [x] `npm run build` and `npm run lint` succeed cleanly.
- [x] Backwards compatibility preserved for existing `cali.v1.*` localStorage keys, `apex-personal-training` IndexedDB database, and legacy `"APEX"` JSON backups.

---

## Next-Horizon Candidates (Not Yet Scheduled)

- **Multi-day weigh-in backdating:** Allow picking a past date when logging a weigh-in in `WeightProgress`.
- **Routine editing in place:** Let users edit an existing saved custom routine in `Build` instead of creating a new one and deleting the old one.
- **History search & workout filter:** Lightweight filter bar in `History` when logs grow past a few months.
