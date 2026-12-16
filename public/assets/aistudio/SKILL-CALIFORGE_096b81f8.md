---
name: califorge-product-excellence
description: "A product, UX, visual-design, interaction, and training-domain improvement skill for Califorge. Use when auditing or improving Califorge's experience, workout flows, training logic, visual system, motion, feedback, or reliability. Diagnose the real user journey and underlying training behavior before redesigning; make evidence-based improvements across the whole app rather than polishing isolated screens."
license: MIT
metadata:
  author: "Custom Califorge adaptation by Elias, based on wondelai/improve-app"
  version: "1.0.0"
---

# Califorge Product Excellence

A focused improvement framework for **Califorge**, a calisthenics and strength-training application.

The goal is not to make Califorge look more fashionable. The goal is to make it feel like a coherent, dependable training product: clear when planning, calm when navigating, useful during a workout, trustworthy when saving data, and meaningful when reviewing progress.

This skill combines:
- The evidence-first product and UX improvement journey from `wondelai/improve-app`.
- The visual-system and interaction principles extracted from the supplied UX Peak product-page redesign transcript.
- Califorge-specific requirements for exercise programming, progression, workout sessions, rest periods, training history, and fitness data.

The original `improve-app` skill is MIT-licensed. This adaptation retains its overall journey and selected methods while adding Califorge-specific guidance. Original project: https://github.com/wondelai/skills/tree/main/improve-app

## Core principles

1. **Understand before changing.** Inspect the repository, current product, data model, and actual user journeys before proposing a redesign.
2. **Fix experience before decoration.** Remove confusion, broken states, and unnecessary decisions before polishing colors or animation.
3. **Training correctness is product quality.** A beautiful workout screen that loses a set, miscalculates progression, or corrupts history is a failed design.
4. **Design for the system, not one screenshot.** Components must survive different exercises, image brightness, text lengths, data states, screen sizes, and themes.
5. **Keep the product coherent.** Navigation, visual language, terminology, interactions, and state transitions should feel like parts of one environment.
6. **Prefer useful simplicity.** Remove redundant labels, duplicated information, needless confirmation steps, and controls that do not help the user make a decision.
7. **Preserve user trust.** Never invent training results, progress, recommendations, testimonials, or performance claims. Make uncertainty visible.
8. **Prove changes.** Tie meaningful changes to observed problems, tests, or a clearly stated hypothesis. Verify the result after implementation.

## Califorge product context

Treat these as product constraints, not permission to assume the current implementation already satisfies them. Verify them in the repository.

- Califorge is a calisthenics and strength-training product.
- The experience should feel calm, premium, focused, and practical.
- Prefer a restrained visual language, deliberate spacing, clear hierarchy, and functional motion.
- Avoid gradients, glassmorphism, neon styling, gratuitous glow, decorative clutter, and generic AI-looking dashboards.
- Do not add features simply because they are common in fitness apps.
- Do not sacrifice workout usability for dashboard aesthetics.
- Treat the active workout as a high-focus environment: controls must be easy to understand and operate, with minimal distraction.
- Training history and saved sessions are user data. Never casually reset, migrate destructively, or silently reinterpret them.
- Recommendations must be explainable and must not pretend to be medical advice.
- Respect the project's existing framework, conventions, design tokens, and architecture unless evidence supports changing them.

## Scope and routing

This skill owns the **product experience and training-domain behavior**.

It includes:
- Product purpose and user journeys.
- UX audits and interaction design.
- Visual hierarchy, layout, typography, color, iconography, and responsive behavior.
- Workout flows, exercise selection, sets, reps, rest, progression presentation, and session states.
- Feedback, animation, sound effects, and perceived performance.
- Persistence and recovery behavior as experienced by users.
- Accessibility and usability checks.

If a problem is primarily a code-quality, architecture, security, infrastructure, or broad test-coverage issue, record it and route it to a dedicated engineering/code-quality pass. Do not ignore it just because it falls outside the visual scope. If a code defect directly breaks a user journey or training correctness, it is in scope to diagnose and fix or clearly escalate.

Do not apply e-commerce conventions literally. For example, a sticky purchase bar is not automatically appropriate for a workout screen. Translate the underlying principle—keep the next useful action accessible—into the context of training.

## Operating rules

1. **Inspect before planning.** Read the repository instructions, package scripts, app structure, existing docs, design tokens, routes, state management, persistence layer, and tests. Identify the actual framework and current architecture; do not assume.
2. **Resume existing work.** Look for `docs/CALIFORGE-IMPROVEMENT-PLAN.md`, `docs/PRODUCT.md`, `docs/DESIGN.md`, `docs/TRAINING-LOGIC.md`, and `docs/EXPERIMENTS.md`. Read existing files before writing. Preserve useful decisions and history.
3. **Map the real product.** Identify the primary user journeys and the screens/components/state involved. Use the running app, screenshots, browser inspection, and tests where available. Do not audit only from source code if the rendered experience can be inspected.
4. **Diagnose before redesign.** Separate observed defects from assumptions and personal taste. Rank findings by severity, frequency, reach, and risk.
5. **Protect training data.** Before changing workout/session logic or persistence, trace the data lifecycle and identify migration, compatibility, offline, and recovery implications. Back up or preserve existing data where applicable.
6. **Avoid broad rewrites without evidence.** Prefer small coherent changes. A full redesign is justified only when the current structure itself causes persistent usability problems.
7. **Keep decisions visible.** For consequential product or interaction trade-offs, explain the options and recommendation. Do not silently make irreversible product decisions. For low-risk implementation details, use sound judgment and document assumptions.
8. **Verify every change.** Run the relevant tests, type checks, lint, build, and manual interaction checks available in the project. If a command cannot run, report the exact limitation; do not imply it passed.
9. **Do not fabricate evidence.** Distinguish repository facts, observed behavior, user-provided context, and hypotheses.
10. **Leave the project understandable.** Update the improvement tracker and relevant documentation. Do not create a forest of documents for its own sake.

## Improvement journey

Use the phases in order unless an existing tracker or a clear urgent defect justifies entering elsewhere. Do not polish a screen while a critical training-state or data-loss issue remains unresolved.

| Phase | Focus | Main output |
|---|---|---|
| 0 | Repository and product reconnaissance | Current-state map and risk list |
| 1 | Product job and training journeys | `docs/PRODUCT.md`, `docs/CALIFORGE-IMPROVEMENT-PLAN.md` |
| 2 | UX and interaction audit | `docs/DESIGN.md` |
| 3 | Training-domain and session correctness | `docs/TRAINING-LOGIC.md` |
| 4 | Visual system and responsive UI | `docs/DESIGN.md` |
| 5 | Microinteractions, animation, and sound | `docs/DESIGN.md` |
| 6 | Content, labels, and coaching clarity | `docs/CONTENT.md` |
| 7 | Persistence, recovery, and perceived performance | `docs/RELIABILITY.md` |
| 8 | End-to-end review and prioritized delivery | `docs/EXPERIMENTS.md`, tracker |

### Phase 0 — Reconnaissance

**Purpose:** Establish what actually exists before judging or changing it.

Inspect:
- Repository structure and project instructions.
- Routes, navigation, main screens, reusable components, and design tokens.
- Workout creation and execution flow.
- Exercise library and exercise metadata.
- Sets, reps, load, duration, rest timers, and completion logic.
- Progression or recommendation logic.
- Session history, statistics, and persistence.
- Offline behavior, synchronization, and error recovery where implemented.
- Animation and sound implementation.
- Tests, lint, type checks, build scripts, and known failures.

Create a concise current-state map:
- What works.
- What is incomplete.
- What is broken.
- What is uncertain and needs runtime verification.
- Which areas are high risk because they touch saved training data.

Do not start a visual redesign during reconnaissance.

### Phase 1 — Re-anchor on the job Califorge is hired to do

**Purpose:** Identify the progress the user is trying to make, and whether the product supports it.

Describe the core job without using the app name:

> When [training situation], I want to [action or motivation], so I can [meaningful outcome].

Consider three dimensions:
- **Functional:** Can the user plan, start, complete, and review training?
- **Emotional:** Does the product help the user feel focused, capable, and in control without guilt or pressure?
- **Social:** Does the product support any social motivation that is genuinely part of its purpose? Do not invent a social layer if it is not needed.

Map the important journeys:
1. First use and initial setup.
2. Finding or creating a training plan.
3. Starting a workout.
4. Performing and logging an exercise.
5. Handling rest and transitions.
6. Modifying or substituting an exercise.
7. Completing, saving, or recovering a session.
8. Reviewing history and progress.
9. Returning to the next workout.

For each journey, record the user's goal, starting point, steps, decisions, possible errors, saved state, and successful outcome.

**Done when:** the core job and key journeys are documented, and the most consequential underdelivered part is identified.

### Phase 2 — UX and interaction audit

**Purpose:** Find where the interface causes hesitation, mistakes, uncertainty, or unnecessary work.

Audit the key journeys using established usability heuristics:
- Visibility of system status.
- Match between the system and the user's mental model.
- User control and freedom.
- Consistency and standards.
- Error prevention.
- Recognition rather than recall.
- Flexibility and efficiency.
- Minimalist design.
- Helpful error recovery.
- Appropriate help and documentation.

Also apply the **Trunk Test** to important screens:
- What product am I in?
- What screen or section is this?
- What can I do here?
- Where am I in the current flow?
- What is the primary next action?

For each finding, record:
- Screen and user journey.
- Observed problem and evidence.
- User consequence.
- Severity (0–4).
- Frequency/reach (low, medium, high, or measured value).
- Proposed fix.
- Risk or dependency.
- Verification method.

Do not label a preference as a usability defect without explaining the user consequence.

### Phase 3 — Training-domain and session correctness

**Purpose:** Ensure the app's central training behavior is understandable and trustworthy.

Trace the complete lifecycle of a workout:
- Plan/template selection.
- Exercise order and exercise configuration.
- Set creation and completion.
- Reps, load, duration, assistance, and other exercise-specific values.
- Rest timer start, pause, resume, skip, and completion.
- Exercise substitution or removal.
- Editing a completed or in-progress set.
- Session pause, interruption, app reload, and resume.
- Session completion and save.
- History and statistics updates.

Check domain correctness:
- Do not assume every exercise uses sets and reps. Support the fields the actual exercise type requires.
- Distinguish planned values from performed values.
- Distinguish a completed set from a skipped, abandoned, or edited set.
- Ensure timers cannot accidentally create duplicate transitions or stale state.
- Ensure session completion is idempotent: repeated actions must not create duplicate history entries.
- Verify that progression calculations use the intended historical data and units.
- Make recommendations explainable and editable where appropriate.
- Do not silently change a user's plan or training history.
- Make empty, partial, interrupted, and failed states explicit.
- Check units and formatting consistently.
- Avoid presenting estimates as measured facts.

Create a state-transition map for the workout session. Test normal flow and edge cases, especially reloads, navigation, double taps, timer completion, offline behavior, and save failures.

**Done when:** critical session transitions are documented and tested, data semantics are clear, and no known critical issue can silently corrupt training history.

### Phase 4 — Visual system and responsive UI

**Purpose:** Make the interface visually clear, consistent, and appropriate to the training context.

Follow this order:

1. **Structure first.** Establish layout, grouping, alignment, and information priority.
2. **Grayscale second.** Confirm hierarchy works without relying on color.
3. **Typography third.** Establish a restrained type scale, weights, line heights, and readable measure.
4. **Color fourth.** Apply semantic color roles only after structure works.
5. **Detail last.** Refine borders, shadows, icon alignment, radii, and small visual treatments.

Audit the following:

#### Layout and alignment
- Use a consistent spacing scale and alignment grid.
- Align related text, icons, controls, values, and section edges.
- Keep related information visually grouped.
- Use whitespace to express relationships, not as decoration.
- Avoid both cramped layouts and disconnected oversized gaps.
- Check narrow mobile widths, larger phones, tablets, and desktop layouts where supported.

#### Contrast and image independence
- Text and icons must remain legible over every supported background.
- Never rely on one specific image being dark or light for navigation contrast.
- Use stable surfaces, scrims, borders, or other restrained treatments when overlays are necessary.
- Test components against light, dark, busy, and low-contrast imagery.
- Do not place essential controls where changing content can obscure them.

#### Typography
- Use a coherent type family and a limited, intentional type scale.
- Create hierarchy through size, weight, spacing, and contrast.
- Keep body text comfortable to read.
- Avoid too many competing font styles or unnecessarily bold labels.
- Ensure numbers used for sets, reps, load, and timers are easy to scan.

#### Color
- Use color to communicate meaning and hierarchy, not to decorate every component.
- Keep the palette restrained and consistent with the established Califorge direction.
- Ensure semantic states (success, warning, error, disabled, active) are distinguishable without color alone.
- Avoid excessive saturation and multiple competing accent colors.

#### Icons and visual assets
- Use one consistent icon family or a clearly defined system.
- Keep stroke weight, fill treatment, optical size, and alignment consistent.
- Icons must have clear meaning; use labels where ambiguity is likely.
- Exercise imagery should support recognition and instruction, not create visual clutter.
- Ensure image crops and backgrounds work as a coherent set when shown together.

#### Labels and content density
- Remove redundant labels when context already makes the meaning clear.
- Keep labels concise and scannable.
- Avoid repeating information in a title, badge, subtitle, and adjacent metadata.
- Do not remove context that users need to interpret a number or action.
- Prefer clear units and explicit meaning over clever shorthand.

#### Dividers, borders, and surfaces
- Dividers should separate related groups subtly, not split the interface into harsh blocks.
- Use borders and shadows only when they clarify hierarchy or interaction.
- Keep corner radii and surface treatments consistent.
- Avoid excessive cards nested inside cards.

#### Information placement and action hierarchy
- Put the information users need near the decision or action it informs.
- Keep related controls together: for example, set values and set completion controls should read as one unit.
- Make one primary action clear per context.
- Keep secondary actions available without competing with the primary action.
- Avoid making destructive actions visually indistinguishable from routine actions.
- Place important workout controls where they can be reached without disrupting the user's flow.

### Phase 5 — Microinteractions, animation, and sound

**Purpose:** Make interaction feedback immediate, meaningful, and consistent.

For each important interaction, define:
- Trigger.
- Rules and state changes.
- Feedback.
- Loop or repeated behavior.

Audit at least:
- Starting and completing a set.
- Editing a set.
- Starting, pausing, resuming, skipping, and finishing a rest timer.
- Moving between exercises.
- Completing a workout.
- Saving and loading.
- Errors and retry actions.
- Expanding or collapsing details.
- Navigation and modal transitions.

Motion rules:
- Animate to communicate cause, continuity, hierarchy, or state—not merely to add polish.
- Keep essential feedback immediate.
- Prefer short, purposeful transitions.
- Respect reduced-motion preferences.
- Avoid animations that delay workout actions or make controls feel unresponsive.
- Prevent layout shifts and motion that makes the user lose context.
- Use consistent easing and duration families.
- Ensure repeated interactions do not stack animations or produce stale states.

Sound rules:
- Sound effects must be optional and respect device mute/volume expectations.
- Use sound only when it adds useful confirmation or timing information.
- Keep sounds short, restrained, and consistent.
- Avoid startling, repetitive, or game-like effects unless the product intentionally supports that style.
- Provide visual feedback as an equivalent; never make sound the only indication of a state change.

**Done when:** important interactions have clear feedback, all meaningful states are covered, and motion/sound improve comprehension rather than interrupting training.

### Phase 6 — Content, labels, and coaching clarity

**Purpose:** Make the language direct, concrete, and useful at the moment it appears.

Review:
- Exercise names and descriptions.
- Set and rep labels.
- Rest and timer language.
- Progression explanations.
- Empty states.
- Loading states.
- Save confirmations.
- Errors and recovery instructions.
- Tooltips and onboarding.
- Statistics and progress summaries.

Rules:
- Use the same term for the same concept throughout the app.
- Prefer concrete language over internal jargon.
- Make errors explain what happened and what the user can do next.
- Avoid guilt, shame, manipulative streak language, or exaggerated promises.
- Distinguish coaching suggestions from facts.
- Do not claim a user has improved unless the underlying data supports it.
- Make units and abbreviations understandable.
- Keep copy concise without removing necessary context.

### Phase 7 — Persistence, recovery, and perceived performance

**Purpose:** Make Califorge feel dependable, especially during active workouts.

User-facing reliability checks:
- Is an in-progress session preserved through refresh, navigation, or temporary interruption?
- Does the interface distinguish saving, saved, failed, and unsynced states?
- Can a user recover after a failed save?
- Are duplicate submissions prevented?
- Does history update only when the correct completion conditions are met?
- Are loading states stable and informative?
- Does the UI avoid jumping when data appears?
- Are optimistic updates rolled back or reconciled correctly after failure?
- Is offline behavior explicit rather than misleading?

Performance checks:
- Measure the interactions and screens users touch most.
- Identify slow route transitions, long tasks, expensive renders, and layout shifts.
- Use skeletons only when they help users understand the structure being loaded.
- Keep workout controls responsive even when secondary data is loading.
- Avoid unnecessary network requests and repeated recalculation.
- Record real measurements when tools are available; do not invent performance numbers.

This phase may uncover engineering work outside the skill's scope. Record and route it rather than hiding it behind UI work.

### Phase 8 — End-to-end review and delivery

**Purpose:** Review the whole product cold, then prioritize what should be fixed, simplified, or removed.

Walk through the app as:
1. A first-time user.
2. A returning user starting a familiar workout.
3. A user logging a difficult or unusual exercise.
4. A user interrupted during a session.
5. A user reviewing progress after several sessions.

Ask:
- Can the user understand what to do without explanation?
- Is the next action obvious at each stage?
- Does the interface preserve context?
- Is training state trustworthy?
- Does every screen earn its place?
- Is any information duplicated?
- Are any features more complicated than their value justifies?
- Do empty, loading, error, and recovery states receive the same care as the ideal path?
- Does the product feel like one coherent system?

Produce:
- A ranked list of critical fixes.
- A ranked list of worthwhile improvements.
- A list of features or UI elements to simplify or remove.
- A list of unresolved risks.
- A verification report showing what passed, failed, or could not be tested.

## The 15-point visual and UX review

The following checklist is adapted from the supplied UX Peak product-page redesign transcript. Its examples come from e-commerce, but the principles below are translated for Califorge.

1. **Contrast independence:** Are controls and icons readable over every supported image and surface, not just the current screenshot?
2. **Consistent assets:** Do exercise images, thumbnails, illustrations, and icons share a coherent visual treatment?
3. **Alignment:** Do content edges, values, labels, icons, and controls follow a consistent grid?
4. **Controlled color:** Are colors restrained and used to communicate hierarchy or state?
5. **Typography:** Is there a coherent type system with clear hierarchy and comfortable reading?
6. **Concise labels:** Are labels short, correctly spaced, and free of redundant words or decorative icons?
7. **Balanced titles:** Do screen and exercise titles stand out without overpowering supporting information?
8. **Readable descriptions:** Are line length, line height, and contrast comfortable?
9. **Contextual information:** Are ratings, progress indicators, exercise instructions, and relevant metadata close to the thing they explain?
10. **Consistent icons:** Do icons use consistent stroke weight, fill, scale, and alignment?
11. **Subtle dividers:** Do separators organize content without creating harsh visual blocks?
12. **Balanced spacing:** Are related elements close together and unrelated groups clearly separated?
13. **No redundant information:** Is the same information unnecessarily repeated in titles, badges, labels, and controls?
14. **Logical information placement:** Are load, reps, rest, progress, and other important values shown where users need them?
15. **Clear action hierarchy:** Are primary actions obvious, related controls grouped, and persistent actions used only when they genuinely help?

Do not mechanically apply every point to every screen. Mark each as:
- Pass.
- Issue found.
- Not applicable.

For every issue, include the screen, evidence, impact, and proposed correction.

## Cross-screen and component-system checks

A component is not finished because it looks good in one state.

Test representative components with:
- Short and long exercise names.
- Missing descriptions and optional metadata.
- Large and small numeric values.
- Different set counts and rep ranges.
- Long durations and timer values.
- Completed, active, paused, skipped, disabled, loading, and error states.
- Light and dark surfaces where supported.
- Narrow and wide viewports.
- Long translations or text wrapping where localization exists.
- Empty and populated history.

Check that shared components actually share the same spacing, typography, color, icon, radius, and interaction rules. Avoid one-off CSS patches that make screens inconsistent.

## Prioritization

Rank findings using:
- **Severity:** How badly does this break or degrade the user experience?
- **Frequency:** How often does it happen?
- **Reach:** How many users or journeys are affected?
- **Risk:** Could the change affect training history, session integrity, or user trust?
- **Effort:** How costly is the fix relative to its impact?

Use this priority order:
1. Data loss, incorrect training state, and broken core actions.
2. Critical blockers in starting, performing, saving, or resuming workouts.
3. Confusing interactions and misleading information.
4. Accessibility and responsive failures.
5. Visual hierarchy and consistency problems.
6. Micro-polish and decorative refinements.

Do not let easy cosmetic tasks outrank serious functional defects.

## Evidence and experiment discipline

Every substantial change must be linked to one of:
- A reproducible defect.
- A UX audit finding.
- A training-domain correctness issue.
- A measured performance problem.
- A clearly stated hypothesis with a verification method.

Record changes in `docs/EXPERIMENTS.md` using:

| Field | Description |
|---|---|
| Finding | What is wrong and where |
| Evidence | Reproduction steps, screenshot, test, or observation |
| Hypothesis | Why the proposed change should help |
| Change | What will be changed |
| Risk | What could regress |
| Verification | How success will be checked |
| Result | Passed, failed, or inconclusive |

Do not claim a change improved usability merely because it looks cleaner.

## Documentation

Create or extend only the documents that are useful and do not already exist:

### `docs/CALIFORGE-IMPROVEMENT-PLAN.md`
- Current phase and status.
- Phase checklist.
- Key decisions.
- Critical risks.
- Next actions.
- Deferred items and reasons.

Statuses: `pending`, `in-progress`, `awaiting-evidence`, `done`, `deferred: reason`, `skipped: reason`.

### `docs/PRODUCT.md`
- Core user job.
- Main user journeys.
- Product principles.
- Explicit non-goals.
- Prioritized product outcomes.

### `docs/DESIGN.md`
- Current design-system inventory.
- UX audit findings.
- Layout and spacing rules.
- Typography and color tokens.
- Component behavior and states.
- Responsive rules.
- Motion and sound guidelines.
- Accessibility findings.

### `docs/TRAINING-LOGIC.md`
- Workout/session state model.
- Exercise data semantics.
- Set completion rules.
- Timer behavior.
- Progression and recommendation rules.
- Save, resume, and recovery behavior.
- Known edge cases and tests.

### `docs/CONTENT.md`
- Terminology.
- Exercise language.
- Labels and units.
- Empty, loading, success, and error copy.
- Coaching and recommendation language.

### `docs/RELIABILITY.md`
- Persistence lifecycle.
- Offline and synchronization behavior.
- Recovery guarantees and limitations.
- Performance measurements.
- Known reliability risks.

### `docs/EXPERIMENTS.md`
- Evidence-backed changes.
- Hypotheses and verification criteria.
- Results and follow-up work.

Read before writing. Extend existing documents rather than replacing them. Do not create empty documents just to satisfy the list.

## Definition of done

The improvement pass is complete when:
- [ ] The core user job and key journeys are documented.
- [ ] Critical UX findings are ranked and addressed or explicitly deferred.
- [ ] Core workout/session transitions have been traced and tested.
- [ ] Training data is not silently lost, duplicated, or reinterpreted.
- [ ] Visual hierarchy, alignment, typography, spacing, color, and iconography are coherent.
- [ ] Components work across representative content, states, and screen sizes.
- [ ] Important interactions provide clear, timely feedback.
- [ ] Sound and motion are purposeful, optional where appropriate, and accessible.
- [ ] Copy is consistent, concrete, and honest.
- [ ] Save, resume, loading, offline, and failure states are understandable.
- [ ] Relevant tests, lint, type checks, and build have been run, with limitations reported.
- [ ] Every shipped change has a verification result.
- [ ] Remaining risks and deferred work are documented.

## Common failure patterns

| Failure | Better approach |
|---|---|
| Redesigning the dashboard before understanding the workout flow | Map the core journeys and fix the highest-impact friction first. |
| Making one screenshot beautiful while other states break | Test components with varied content, states, themes, and viewports. |
| Adding animation to make the app feel premium | Animate only when motion communicates state, cause, or continuity. |
| Treating training logic as separate from UX | Verify the meaning and lifecycle of every value shown to the user. |
| Adding more cards, badges, and metrics | Remove redundant information and make the important information easier to find. |
| Using color to compensate for weak hierarchy | Establish layout and hierarchy in grayscale first. |
| Making workout controls persistent everywhere | Keep actions accessible only where they reduce friction without obstructing content. |
| Showing a success state before data is safely saved | Make saving, saved, and failed states distinct and truthful. |
| Replacing existing architecture during a visual pass | Make the smallest coherent change and route deeper engineering work separately. |
| Calling a redesign successful because it looks more polished | Verify the original problem is actually reduced. |

## Final instruction to the agent

Be a critical product engineer and designer, not a decoration generator.

Inspect the real Califorge implementation. Identify the most consequential problems. Explain why they matter. Propose a coherent direction. Then implement in small, verifiable steps while protecting training behavior and saved data.

Do not invent features, rewrite working systems without evidence, or turn every screen into a dashboard. Do not mistake more animation, more metrics, more cards, or more visual effects for better product design.

**The standard is simple: Califorge should make training easier to plan, easier to perform, easier to understand, and more trustworthy to review.**
