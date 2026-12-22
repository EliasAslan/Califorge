# Califorge Architecture Evolution — AI Handoff Report (Milestones 1–9)

> **Branch**: `architecture_validation_roadmap`  
> **Scope Completed**: Milestones 1 through 9 — **complete end-to-end including M9 UI integration, catalog cleanup, and live browser QA** (offline-first deterministic core, persistence v3, weekly progression, executable phases, athlete context, release onboarding, External AI export/import, personalized program generation & management UI, epistemic progress analytics UI).  
> **Intentionally Not Started**: Milestone 10 (Optional Vercel Serverless Gemini API proxy & `@google/genai` integration) and release version bump (`package.json` / `CHANGELOG.md` / `src/lib/changelog.js` remain at `2.6.1` until you cut a release).

---

## 1. Executive Summary of Verification

All automated verification gates pass on the final tree:

| Command | Result | Notes |
| :--- | :--- | :--- |
| `npm run typecheck:domain` | **PASS** (0 errors) | `tsc -p ./tsconfig.domain.json` with `strictNullChecks: true` + per-file `// @ts-check` across `src/domain/`, `src/engine/`, `src/ai/` |
| `npm test` | **PASS** (15/15 suites) | 95 source files verified by preflight; 10 original suites + 5 new suites (`test:migrations`, `test:progression`, `test:m7`, `test:m8`, `test:m9`) |
| `npm run lint` | **PASS** (0 errors) | `eslint . --quiet` |
| `npm run typecheck` | **PASS** (0 errors) | `tsc -p ./jsconfig.json` |
| `npm run build` | **PASS** | Vite production bundle: `dist/assets/index-BN7rPVYM.js` (`1,097.34 kB`, gzip `305.54 kB`) |
| Live Browser QA (`localhost:3000`, `1280×800` & `390×844`) | **PASS (6/7 full, 1 partial)** | 0 console/page errors after fixing `Profile.jsx` `useEffect` import; see Section 5 for exact scenario matrix |

---

## 2. Architecture & File Map (What Was Built)

### New Modules (Pure, Zero Implicit Globals, `// @ts-check` + `strictNullChecks`)
- `tsconfig.domain.json` — Extends existing `jsconfig.json` (`strictNullChecks: true`, `checkJs: false` with explicit `// @ts-check` in `src/domain/`, `src/engine/`, `src/ai/`).
- `src/domain/catalogProvider.js` — Thin `CatalogProvider` boundary (`createCatalogProvider`, `defaultCatalogProvider`) over `programData.js` & `exerciseAdaptations.js`.
- `src/domain/programs.js` — Canonical `ProgramDefinition`, `PhaseDefinition`, `ProgramVersionRecord`, `ProgramEnrollmentRecord`, `TrainingWeekInstanceRecord`; `buildBuiltinProgramTemplates()`, `validateProgramPhases()`, `getPhaseForProgramWeek()`, `cloneProgramForEditing()`, `bumpProgramVersion()`.
- `src/domain/athleteProfile.js` — Canonical `AthleteProfileRecord` (`GOAL_OPTIONS`, `JOINT_RESTRICTION_OPTIONS`, 0–2 Primary / 0–2 Secondary goals with 0-goal first-class support, Tier 1 explicit joint/exercise restrictions).
- `src/domain/releases.js` — Extends `src/lib/changelog.js` (preserving `1.0.0–2.6.1`) with `compareSemver`, `normalizeReleaseEntries`, cohort-aware `evaluateReleaseOnboarding`, and `buildAcknowledgedReleaseState`.
- `src/engine/weeklyProgression.js` — Pure weekly progression & phase transition FSM (`createTrainingWeekInstance`, `evaluateWeeklyProgression`, `recordSlotCompletion`, `skipPlannedSlot`, `applyWeeklyReviewDecision`, `pauseEnrollment`, `resumeEnrollment`, `applyPhasePrescriptionRules`).
- `src/engine/programAdapter.js` — Deterministic template-and-slot program personalizer (`adaptProgramForAthlete`, `DEFAULT_SCORING_CONFIG`, Stage 1 hard filters + Stage 2 bounded scoring, 2–5 day splits, personalized phase assembly, Tier 2 straight-arm warnings).
- `src/engine/progressAnalytics.js` — 5-layer epistemic progress pipeline (`analyzeBodyweightTrend`, `analyzeExerciseEpistemicProgress`: Observed Fact → Computed Metric → Evidence-Gated Trend → Confounder-Checked Hypothesis → Recommendation).
- `src/ai/contextBuilder.js` — Redacted-by-default JSON context packet builder (`califorge.ai.context.v1`, excludes `displayName` & workout notes unless opted in, filters `allowedExerciseIds` by equipment & restrictions) + 3 curated prompt templates.
- `src/ai/importValidator.js` — Markdown fence stripping, schema/phase validation, alias normalization, duplicate removal, unowned equipment & Tier 2 straight-arm warnings, dry-run Diff Preview, `origin: 'imported'` v1 draft creation.
- `src/storage/migrations.js` — Idempotent step-based v2→v3 migrator (`appMeta.migration_state`, deterministic IDs, non-destructive over `cali.v1.*`, `resetState` for post-restore reconciliation).

### New UI & Hooks (`unslop`-Disciplined, Graphite Neutrals, Zero Backend)
- `src/hooks/useWeeklyProgression.js` — Connects IndexedDB enrollments/weeks/reviews to `weeklyProgression.js` with event & focus sync.
- `src/components/WeeklyReviewSheet.jsx` — Calm, accessible weekly review dialog (*Advance*, *Catch up selected*, *Repeat entire week*).
- `src/components/ReleaseIntroSheet.jsx` — Cohort-aware Welcome (new users, optional 0–2 goals + skip) or Upgrade summary (existing users, multi-version highlights + real local counts).
- `src/components/AiExportImportSheet.jsx` — 2-tab Export Prompt / Import JSON sheet with privacy toggles & live Diff Preview.
- `src/components/ProgramAdapterSheet.jsx` — Deterministic personalized program draft generator (*Personalize* in `Plan.jsx`) with full pre-save preview of phases, rationale, warnings, and workouts; saves as draft without replacing active program.
- `src/components/ProgramManagerSheet.jsx` — Unified program manager (*Programs* in `Plan.jsx`) listing built-in & user programs with origin badges (`Built-in`, `Cloned`, `Imported`, `Personalized`), safe enrollment switching (`pauseEnrollment` / `resumeEnrollment`), cloning, and copy-on-write `v1 → v2` editing.
- `src/components/progress/EpistemicInsightsCard.jsx` — Overall epistemic insights module in `Progress.jsx` (`analyzeBodyweightTrend` + top 3 recent exercises via `analyzeExerciseEpistemicProgress`), paired with an exercise-level *Training insight* card in `ExerciseDetail.jsx`.

### Modified Existing Files
- `src/lib/exerciseAdaptations.js`, `src/lib/programData.js`, `src/lib/skills.js`, `src/lib/trainingLogic.js`, `src/lib/coach.js` — M1 catalog/alias/deload fixes + arbitrary-length `getProgramDurationWeeks` + optional `phase.prescriptionRules.targetRirRange` calibration in `coach.js`.
- `src/lib/localDatabase.js` — Additive IDB `DB_VERSION = 3` (7 core stores + secondary indexes), `BACKUP_FORMAT_VERSION = 5`, `exportAllTrainingData()`, atomic multi-store `replaceAllStores()`, `commitWeeklyTransition()` with in-tx idempotency guard, single-active-enrollment merge guard.
- `src/lib/storage.js` — Removed hardcoded 8-week clamp (`maxWeeks = 52`), added per-weekday `weekdayBudgets` and midnight-resetting `todayTimeOverride`.
- `src/App.jsx`, `src/pages/Home.jsx`, `src/pages/Plan.jsx`, `src/pages/Build.jsx`, `src/pages/Profile.jsx`, `src/pages/WorkoutSummary.jsx`, `src/pages/PhaseComplete.jsx`, `src/components/BackupSheet.jsx` — Wired migrations, weekly review, skip action, copy-on-write cloning, weekday/today time split, training focus & restrictions, release onboarding, and External AI sheet.

### New Verification Suites
- `scripts/verify-v3-migrations.mjs` (`npm run test:migrations`)
- `scripts/verify-weekly-progression.mjs` (`npm run test:progression`)
- `scripts/verify-m7-context-releases.mjs` (`npm run test:m7`)
- `scripts/verify-m8-external-ai.mjs` (`npm run test:m8`)
- `scripts/verify-m9-intelligence.mjs` (`npm run test:m9`)

---

## 3. What Went Wrong (Weaknesses Caught & Fixed During Implementation)

This section documents real bugs and design traps discovered mid-flight so the next AI does not re-introduce them:

1. **Global `checkJs: true` transitively type-checked legacy `src/lib/*` files**:
   - *What happened*: Setting `"checkJs": true` + `"strictNullChecks": true` in `tsconfig.domain.json` caused `tsc` to follow imports into untyped `src/lib/programData.js` and fail on line 877.
   - *Fix*: Switched `tsconfig.domain.json` to `"checkJs": false` + `"strictNullChecks": true` and placed explicit `// @ts-check` at the top of every `src/domain/*`, `src/engine/*`, and `src/ai/*` file.
2. **Silent `maybeAdvanceWeek()` still ran alongside Weekly Review in `WorkoutSummary.jsx`**:
   - *What happened*: After wiring `recordSlotCompletion()` in M6, `maybeAdvanceWeek()` remained active below it, silently bumping `cali.v1.programWeeks` at 60% completion and desynchronizing `loadCurrentWeek()` from `TrainingWeekInstance.weekNumber`.
   - *Fix*: Bypassed `maybeAdvanceWeek()` whenever an `activeEnrollment` exists; `WorkoutSummary.jsx` now updates the active `TrainingWeekInstance` and shows a calm toast when a weekly review opens.
3. **Review revision ID collision after carryover (`repeat_unfinished_workouts`)**:
   - *What happened*: `useWeeklyProgression.js` always passed default `revision = 1`, which would overwrite a superseded `rev_<wk>_r1` record once carryover workouts finished.
   - *Fix*: Both `useWeeklyProgression.js` and `WorkoutSummary.jsx` now count existing reviews for `weekInstance.id` to assign `r2`, `r3`, etc.
4. **Boot race between `MigrationSync` and `Home.jsx`**:
   - *What happened*: `App.jsx` ran `runV3Migrations()` asynchronously while `Home.jsx` read `getActiveEnrollment()` in parallel on first v2→v3 launch.
   - *Fix*: `App.jsx` dispatches `califorge:migrations-complete` when migrations finish, and `useWeeklyProgression.js` listens and re-syncs immediately.
5. **Alias progression leakage & single-entry `.find()` in `skills.js`**:
   - *What happened*: Initial M1 fix only excluded `lvl.legacyExerciseId` (`pa_planche`), letting secondary alias `pb_planche` (`Advanced Tuck`) leak into `pl_tuck`, and `.find()` stopped after the first exercise entry.
   - *Fix*: Iterates all matching entries and rejects mismatched `set.progression` on alias entries.
6. **Stale pre-cycle sessions & weekday misalignment in `migrations.js`**:
   - *What happened*: Initial M3 migrator matched sessions by `weekNumber` without filtering by `legacyCycleStarts[pid]` and assigned consecutive days `0..N-1` instead of rolling weekday offsets.
   - *Fix*: Filtered by `sessionDate >= cycleStartMs` and computed rotating weekday offsets from `now.getDay()`.
7. **Dual `active` enrollment collision on backup Merge & non-atomic `clearAllTrainingData()`**:
   - *What happened*: Merging a backup with an `active` enrollment into a device with another `active` enrollment created two active enrollments; `clearAllTrainingData()` cleared `appMeta` in a second transaction; `Profile.jsx` lacked IDB rollback on `localStorage` restore failure.
   - *Fix*: Downgraded incoming active enrollments to `paused` on merge, included `appMeta` in `clearAllTrainingData()`'s single transaction, and snapshotted `exportAllTrainingData()` before Replace in `Profile.jsx`.
8. **False assumption about `pl_tuck` equipment**:
   - *What happened*: Roadmap initially assumed `EQUIPMENT_REQUIREMENTS.pl_tuck` should allow `Floor`, which would have broken existing `verify-training-logic.mjs:297` asserting `pl_tuck → pl_lean` on floor-only setups.
   - *Fix*: Aligned `programData.js` `pl_tuck.equipment` to `['Parallettes']` to match the existing tested contract.
9. **Missing `useEffect` import in `src/pages/Profile.jsx` (caught by real browser QA!)**:
   - *What happened*: `Profile.jsx` used `useEffect` without importing it from `'react'`. `npm run lint` and `npm run build` did not catch it, and `/profile` crashed into `ErrorBoundary` (`ReferenceError: useEffect is not defined`) on the first live browser test.
   - *Fix*: Added `useEffect` to line 1 of `src/pages/Profile.jsx` and re-verified `/profile` in the live browser (0 console/page errors).
10. **Mobile `/plan` header truncation on `390×844` (caught by real browser QA)**:
   - *What happened*: Adding *Personalize* and *Programs* buttons next to the `<h1>` crushed longer program names to `"Smoke..."` on 390px viewports.
   - *Fix*: Changed `/plan` header to `flex-wrap` with `flex-1` title container; re-verified cleanly at `390×844` with zero horizontal overflow.

---

## 4. What Went Right

- **Strict incremental milestone discipline**: Every single milestone left the app compiling, linting, type-checking, and passing all existing + new tests with zero regressions.
- **Pure domain/engine separation**: `src/domain/*`, `src/engine/*`, and `src/ai/*` have zero DOM/window/`localStorage` dependencies, making all 9 weekly progression edge cases, 12 golden personas, ±20% weight-perturbation sweeps, and epistemic confounder gates fast and deterministic to test in Node.
- **Zero premature infrastructure**: Stayed 100% offline-first with zero new npm dependencies, zero backend servers, and zero speculative unused IDB stores (`recommendationEvents` and `aiArtifacts` were deferred until UI/M10 actually needs them).
- **Backward compatibility preserved**: Legacy `cali.v1.*` keys remain intact as fallback; `v1–v4` backups restore and auto-migrate into v3 stores; existing `1.0.0–2.6.1` release history and German `CHANGELOG.md` convention remain untouched.

---

## 5. Browser QA Results, Catalog Audit & Remaining Limitations

### Live Browser Smoke Test Matrix (`http://localhost:3000/`, Desktop `1280×800` & Mobile `390×844`)
- **Fresh Install Release Onboarding**: **PASS** (cleared data via `/profile`, verified `Welcome to Califorge` sheet appeared, saved `Front lever`, reloaded and confirmed it did not reappear).
- **Personalized Program Generation & Management (`/plan`)**: **PASS** (previewed phases/rationale/guardrail/workouts, saved `"Smoke Test Plan"` without replacing active `Skill Focus`, verified origin badges in `Programs`, switched active program, edited to `"Smoke Test Plan v2"` -> `v2`).
- **Progress Insights (`/progress` & `/progress/exercise/bodyweight_pullup`)**: **PASS** (verified minimum-data `Building baseline` gates with 0 sessions/weigh-ins, then restored a v4 backup with 3 `bodyweight_pullup` sessions + 4 weigh-ins gaining `+1.6 kg` and verified `+1.6 kg over 21 days` and relative-strength assessment instead of a false plateau).
- **Weekly Review Workflow (`/plan` → `/`)**: **PASS** (skipped remaining planned slots in Week 1, verified `Week 1 ready to review` card on Today, opened `WeeklyReviewSheet` with exact counts `1/5 completed · 4 skipped`, clicked `Advance to Week 2` and verified Today updated to `Week 2 of 8`).
- **External AI Export & Import (`/profile`)**: **PASS** (verified privacy checkboxes unchecked by default + `2.6 KB` packet size, imported `AI Smoke Draft` JSON with accurate Diff Preview, verified `Imported v1 · 4w` in `/plan → Programs`).
- **Mobile Layout (`390×844`)**: **PASS** (zero horizontal overflow across `/`, `/plan`, `/progress`, `/profile`).
- **Real Browser IndexedDB `v2 → v3` upgrade from pre-existing v2 DB**: **PARTIAL** — live browser v3 IndexedDB persistence + v4 backup restore + post-restore v3 migration passed end-to-end, while direct `version = 2` DB injection could not be executed in the sandboxed browser (`page.evaluate` prohibited); v2→v3 store & index creation is covered by mocked IDB unit test in `scripts/verify-v3-migrations.mjs`.

### Catalog Cleanup Audit (Completed)
- **Added**: `shoulder_dislocates: { any: ['Resistance bands', 'Towel'] }` in `exerciseAdaptations.js`; `'Inner chest'`, `'Lower traps'`, `Grip`, and `Adductors` in `MUSCLE_TAG_WEIGHTS` (`trainingLogic.js`).
- **Intentionally left unmapped**: `hspu_freestanding`, `standing_calf_raise`, `seated_calf_raise`, `lsit_tuck`, `wrist_prehab`, `dragon_flag_tuck` (all usable on Floor or used as floor-only fallbacks) and `'Thoracic spine'` (mobility joint segment, not a hypertrophy muscle group).

### Remaining Limitations & Optional Next Steps
1. **Legacy stall banners outside `Training insights`**: Existing pre-M9 banners in `trainingLogic.js` / `coach.js` still show older 3-session stall copy alongside the new bodyweight-aware `Training insight` card; unifying those legacy banners onto `progressAnalytics.js` is a clean follow-up.
2. **Release cut (when ready)**: Bump `package.json`, `package-lock.json`, `src/lib/changelog.js` (`CURRENT_VERSION`), and add a German user-facing entry at the top of `CHANGELOG.md` per `CLAUDE.md`.
3. **Optional Milestone 10 (NOT started)**: Only begin if a server-proxied Gemini API is desired (`@google/genai`, `ai.interactions.create`, `store: false`, env-configured model IDs, `maxDuration`, rate limiting).

---

## 6. Post-M9 Onboarding, Program Creation & Product Quality Refinement

### What Changed
- **Personalized Workout Targets (`src/lib/trainingLogic.js`, `src/pages/WorkoutSession.jsx`, `src/components/workout/SetInputs.jsx`)**:
  - Added `getPersonalizedSetTarget()` as the single source of truth unifying `getRepRecommendation` (history, deload, test weeks, tendon caution), coach-applied targets, and non-maximal experience-scaled starting estimates (`Beginner` / `Intermediate` / `Advanced`) when no history exists.
  - Updated `SetInputs.jsx` readout labels to distinguish pre-log targets (`Target · reps` / `Starting target · reps` / `Deload target · reps`) from logged sets (`Completed · target ...`).
- **Visual Consistency & Exercise Artwork (`src/index.css`, `src/lib/appearance.js`)**:
  - Shifted dark/light neutral ramps from olive/beige (`60 3%` / `45 10%`) to clean cool-neutral slate-stone (`222 12%`) and porcelain (`220 22% 98%`) so pastel accents stay crisp without muddy orange/brown blending; aligned `.console-page` / `.console-sheet` to the same ramp.
  - Removed the yellow `--console-signal` / `--brand` tinted background and border overlay from `.console-hero-badge`, keeping a neutral card surface and hairline border consistent with watermark mode.
- **Full-Page Onboarding & Program Studio (`src/pages/Onboarding.jsx`, `src/pages/ProgramCreate.jsx`, `src/lib/programEnrollment.js`, `src/domain/athleteProfile.js`)**:
  - Replaced modal first-time onboarding with full-page `/onboarding` (Welcome + 6 adaptive steps with conditional muscle/skill focus, skill-level follow-up, and `localStorage` draft recovery across reloads); kept `ReleaseIntroSheet` strictly for returning-user upgrade notices.
  - Built full-page `/programs/create` with an explicit choice between deterministic `programAdapter.js` generation (full phase/rationale/workout preview) and a 5-step guided External AI workflow, backed by shared `saveProgramDraft` / `activateProgram` enrollment helpers.
- **Interactive External AI Coach Prompt (`src/ai/contextBuilder.js`)**:
  - Upgraded `buildExternalAiPrompt('design_program')` to an 8-section coaching prompt (Role & Responsibilities, Athlete Context, Interview Protocol, Goal Prioritization, Programming Principles, Phase Design, Confirmation & Exact Output Schema, Self-Validation Requirements) without weakening `importValidator.js`.
- **Settings Simplification (`src/pages/Profile.jsx`)**:
  - Reorganized Settings with progressive disclosure (`DisclosureRow`) for *Training preferences*, *Built-in templates*, *Sounds & haptics*, and *Display & motion*, preserving all functionality while reducing visual clutter.
- **Consistency Records & Heatmap (`src/components/progress/ActivityHeatmap.jsx`, `src/components/progress/AttendanceWidget.jsx`, `src/pages/HabitsDetail.jsx`)**:
  - Changed overall consistency heatmaps and streaks to aggregate across all programs (`programId: null`) so switching programs never resets streaks, while keeping `getCycleConsistency` scoped to the active program's cycle.
  - Added interactive tap/focus day inspection, a clear 4-level legend (`Rest`, `Light`, `Moderate`, `Full`), and an explicit rule explaining that any day with 1+ completed set counts.
- **Sound & Haptic Refinement (`src/lib/workoutFeedback.js`)**:
  - Made minor navigation taps (`tick`, `selection`) haptic-only and balanced chime durations and volumes for meaningful workout moments.

### Verification & QA
- `npm run typecheck:domain` — **PASS** (0 errors)
- `npm run lint` — **PASS** (0 errors)
- `npm run typecheck` — **PASS** (0 errors)
- `npm test` — **PASS** (15/15 suites, 98 source files; includes new unit tests for `getPersonalizedSetTarget`, cross-program heatmap & deletion recalculation, and the 8-section AI coach prompt)
- `npm run build` — **PASS** (`dist/assets/index-BIs4OBu4.js`, `1,180.98 kB`, gzip `323.81 kB`)
- Live Browser QA (`http://localhost:3001/` & `http://localhost:3002/`, Desktop `1280×800` & Mobile `390×844`) — **PASS** across first-time onboarding + reload recovery, personalized plan generation, External AI 5-step flow + 8-section prompt inspection, simplified Settings disclosures, workout target display + neutral badge artwork, and interactive heatmap day inspection (0 console errors, 0 page errors, 0 horizontal overflow).
