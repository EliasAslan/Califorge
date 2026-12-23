# Califorge Implementation Progress

## Personalization & Program Generation Improvement (`redesign_onboarding_program_creation`)

### Completed Work

- **Phase 1 — Athlete Data Integrity (`src/domain/athleteProfile.js`, `src/lib/storage.js`, `src/storage/migrations.js`)**:
  - Removed all fabricated `70 kg` bodyweight defaults (`DEFAULT_SETTINGS.bodyweight = null`, `normalizeAthleteProfile` keeps unknown bodyweight as `null` with `bodyweightSource: 'confirmed' | 'measured' | 'unknown'`).
  - Added structured, backward-compatible `setupContext` fields: `benchmarks` (synced bidirectionally with legacy `currentBenchmarks`, filtering `'Unsure'` as unknown), `skillStates` (`learn` / `active`), `muscleFocusLevels` (`1` / `2`), `trainingPace` (`sustainable` / `balanced` / `challenging` / `null`), `trainingDays` (exact athlete-selected weekdays), `weekdayMinutes`, `experienceConfirmed`, and `preferredMinutesConfirmed`.
  - Added `back_lever` to canonical `GOAL_OPTIONS`, `getBenchmarkAbilityRank()`, `mergeAthleteProfileWithSettings()`, and `summarizeAthleteDataProvenance()`.
- **Phase 2 — Personalized Program Generation (`src/engine/programAdapter.js`, `src/lib/trainingLogic.js`)**:
  - Added `resolveGenerationConfig()` and `resolveMovementAbilities()` (precedence: measured training history > confirmed movement benchmarks > global experience).
  - Respected exact athlete-selected `trainingDays` and per-day `weekdayMinutes` / `preferredMinutesPerSession` instead of hardcoding fixed weekdays and 4 slots.
  - Built duration-aware workouts accounting for warm-up, skill/prehab blocks, working sets, rest periods, and transitions, outputting real `estimatedMinutes` and per-exercise `prescriptions` (`sets`, `restSec`).
  - Applied `trainingPace` to phase `prescriptionRules` (target RIR & volume multiplier) and straight-arm guardrails without overriding tendon-safety consolidation.
  - Added `back_lever` goal mapping, muscle-focus scoring bonus, gentle cross-week variety rotation, joint-safe fallbacks without wiping out categories, and multi-goal trade-off warnings/rationale.
  - Upgraded `getPersonalizedSetTarget()` in `src/lib/trainingLogic.js` to use confirmed movement benchmarks and training pace before session history exists, while preserving double progression from logged history.
- **Phase 3 — Unified Program Creation & UI Wiring (`src/pages/Onboarding.jsx`, `src/pages/ProgramCreate.jsx`, `src/components/ProgramAdapterSheet.jsx`, `src/pages/WorkoutSession.jsx`, `src/pages/Profile.jsx`)**:
  - Removed fabricated onboarding benchmark defaults (now default to `'Unsure'`), persisted all structured fields (`benchmarks`, `skillStates`, `muscleFocusLevels`, `trainingPace`, `trainingDays`, `weekdayMinutes`, nullable `bodyweightKg`), and displayed real per-day `estimatedMinutes` and prescribed sets in the Week 1 Blueprint.
  - Unified `/programs/create` and `ProgramAdapterSheet` via `mergeAthleteProfileWithSettings()` and `resolveGenerationConfig()`, added Session Duration and Training Pace controls to `/programs/create`, and fixed External AI `activeProgram` resolution to use `getProgramById()` so saved personalized programs appear in the AI context.
  - Wired `athleteProfile` into `WorkoutSession.jsx`'s `getPersonalizedSetTarget()`, and made `Profile.jsx` bodyweight input handle `null` cleanly (`Optional` placeholder).
- **Phase 4 — External AI Integration (`src/ai/contextBuilder.js`, `src/components/AiExportImportSheet.jsx`)**:
  - Exported nullable `bodyweightKg` + `bodyweightStatus`, `confirmedBenchmarks`, `trainingDays`, `weekdayMinutes`, `trainingPace`, `skillStates`, `specificMuscles`, and `dataProvenance` (`confirmed`, `measuredFromHistory`, `unknown`).
  - Upgraded `design_program` prompt to distinguish confirmed vs unknown fields, ask targeted follow-ups for missing info, and avoid jargon for beginners while preserving strict `importValidator.js` checks.
- **Phase 5 — Automated Tests & Verification (`scripts/verify-personalization-pipeline.mjs`, `package.json`)**:
  - Added 16th test suite (`npm run test:personalization`) covering 10 realistic athlete personas, input sensitivity (pull-up ability, weekdays, duration, equipment, pace, missing bodyweight, initial targets), legacy profile migration, and external AI epistemic integrity.
  - Verified `typecheck:domain`, `typecheck`, `lint`, `npm test` (16/16 suites), `npm run build`, and live desktop (`1280×800`) + mobile (`390×844`) browser QA (0 console/page errors, 0 horizontal overflow).

### Remaining Tasks / Product Review Items
- Milestone 10 (integrated Gemini API) remains intentionally unstarted.
- Consider adding a weekday-picker toggle inside `/programs/create` if returning athletes want to change specific weekdays without visiting `/onboarding?mode=edit` (currently `/programs/create` preserves saved weekdays when the day count matches).
- Consider surfacing a quick optional bodyweight prompt only when an athlete logs weighted relative-strength tracking, keeping bodyweight strictly optional everywhere else.
