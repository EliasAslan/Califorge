---
name: app-product-excellence
description: A rigorous, framework-agnostic skill for auditing, improving, redesigning, and extending existing applications. Use when asked to improve an app, review its UX/UI, fix product weaknesses, redesign workflows, improve architecture or reliability, or raise overall product quality. Diagnose the real system before changing it.
---

# App Product Excellence

## Mission

Improve applications as complete products, not collections of screens or isolated code files.

The goal is to make the application more useful, understandable, coherent, reliable, accessible, maintainable, and visually considered. Improvements must be grounded in the actual product, its users, its codebase, and its constraints.

Do not optimize for the appearance of progress. A smaller set of well-founded changes is better than a large redesign that introduces inconsistency or regressions.

## Operating principles

1. **Understand before changing.** Inspect the application, repository, data model, and existing behavior before proposing implementation.
2. **Solve causes, not symptoms.** Trace visible problems to their underlying product, interaction, state, architecture, or data causes.
3. **Preserve what works.** Do not replace working patterns simply because a new approach looks more interesting.
4. **Challenge the brief.** Identify contradictions, unnecessary complexity, weak assumptions, and features that do not serve a clear user need.
5. **Design around real tasks.** Start with what users are trying to accomplish, not with a list of screens or components.
6. **Respect the existing system.** Follow the repository's conventions and architecture unless there is evidence they are harmful.
7. **Make state explicit.** Loading, empty, success, error, offline, disabled, pending, and destructive states are part of the design.
8. **Treat data as valuable.** Avoid accidental data loss, silent overwrites, duplicate records, and ambiguous save behavior.
9. **Prefer coherent simplicity.** Every control, label, animation, setting, and feature should earn its place.
10. **Verify the result.** A change is not complete because it compiles or looks correct in one screenshot.

## 1. Establish the actual product

Before implementation, identify:

- What the application does and what problem it solves.
- Who uses it, in what context, and on which devices.
- The most important user journeys.
- The core objects and concepts in the product.
- Which workflows are frequent, important, time-sensitive, or high-risk.
- What users currently find confusing, slow, unreliable, or frustrating.
- What constraints exist: platform, browser support, accessibility, offline use, privacy, performance, budget, and maintenance.
- What is explicitly out of scope.

Do not invent a target audience or product strategy when the repository and brief do not support one. Mark assumptions clearly and distinguish evidence from inference.

### Build a product map

Create a concise map of:

- Main navigation and information architecture.
- Major screens, dialogs, overlays, and responsive layouts.
- Core entities and their relationships.
- Primary actions and their outcomes.
- Integrations and external dependencies.
- Authentication, permissions, and user boundaries where applicable.

Follow important journeys through the real application. A page-by-page inventory alone is not enough.

## 2. Inspect the repository and runtime

Read the project documentation and inspect the actual implementation before recommending structural changes.

At minimum, investigate:

- Framework, language, package manager, build system, and application entry points.
- Directory structure and component boundaries.
- Routing and navigation.
- Styling approach, design tokens, and shared components.
- State management and data-fetching patterns.
- Database schema, migrations, persistence, and API contracts.
- Authentication and authorization.
- Validation and error handling.
- Tests, linting, type checking, and build scripts.
- Logging, analytics, feature flags, and deployment configuration when present.

Run the application when possible. Inspect representative screens at realistic viewport sizes. Exercise important workflows rather than relying only on source-code reading.

Do not assume a command succeeded because it was started. Record actual output and distinguish:
- Passed
- Failed
- Not run
- Blocked by environment or missing dependencies

Do not silently change package versions, replace libraries, rewrite architecture, or alter deployment configuration as part of an unrelated UI task.

## 3. Audit user experience and interaction

Evaluate the application from the user's perspective.

### Core questions

- Can a new user understand what the application is for?
- Is the next useful action obvious?
- Does navigation match the user's mental model?
- Are related information and actions grouped together?
- Are labels concrete and understandable?
- Does the interface show the right information at the right time?
- Are important actions easy to find without making every action prominent?
- Can users recover from mistakes?
- Does the application communicate what happened after an action?
- Are workflows consistent across screens?
- Does the experience work with keyboard, touch, and assistive technology?

### Interaction quality

Check:

- Click/tap targets and spacing.
- Focus order and visible focus states.
- Keyboard navigation and shortcuts.
- Form labels, validation timing, and error placement.
- Confirmation for genuinely destructive or irreversible actions.
- Undo or recovery where practical.
- Save status and unsaved-change behavior.
- Disabled controls and explanations.
- Dialog behavior, escape handling, and focus management.
- Back navigation and preservation of in-progress work.
- Search, filtering, sorting, and pagination behavior.
- Feedback for slow or asynchronous actions.

Avoid adding confirmation dialogs to every action. Avoid hiding essential actions behind obscure gestures or menus.

### Empty, loading, error, and success states

For every important data-driven view, inspect:

- First-use empty state.
- No-results state.
- Loading state.
- Partial loading state where relevant.
- Recoverable error state.
- Permission or access-denied state.
- Offline or connection-lost state where relevant.
- Successful completion and post-action state.

These states must explain what is happening and, when possible, what the user can do next.

## 4. Audit visual design

Visual quality comes from hierarchy, consistency, proportion, typography, spacing, and restraint—not decoration.

Inspect:

- Information hierarchy and scanning order.
- Typography scale, line length, and readability.
- Spacing rhythm and alignment.
- Color roles and contrast.
- Surface, border, and elevation usage.
- Icon consistency and meaning.
- Density and whitespace.
- Responsive behavior.
- Component consistency.
- Visual distinction between primary, secondary, and destructive actions.

### Design-system discipline

Before introducing new styles, identify existing tokens and components. Reuse and improve them where appropriate.

Define or refine shared tokens for:
- Color and semantic color roles.
- Typography.
- Spacing.
- Radius.
- Borders and elevation.
- Motion timing and easing.
- Layering and overlays.
- Breakpoints where the project uses them.

Avoid:
- Random one-off values.
- Excessive card-on-card layouts.
- Unnecessary gradients, blur, glow, and glass effects.
- Decorative icons without meaning.
- Too many competing accent colors.
- Tiny low-contrast secondary text.
- Arbitrary border radii.
- Visual novelty that harms clarity.
- A different interaction pattern on every screen.

A distinctive product identity is welcome, but it must support the product's purpose and remain consistent.

## 5. Audit responsive behavior and accessibility

Do not treat mobile as a compressed desktop layout.

Check the application at:
- Narrow phone width.
- Typical phone width.
- Tablet width.
- Standard laptop width.
- Wide desktop width.

Verify that:
- Content reflows intentionally.
- Navigation remains usable.
- Tables and dense data have a considered mobile strategy.
- Dialogs fit within the viewport.
- Sticky elements do not cover content.
- Touch targets are usable.
- Text does not clip or overflow.
- Important actions remain discoverable.

Accessibility checks should include:
- Semantic HTML and correct landmarks.
- Heading hierarchy.
- Form labels and descriptions.
- Keyboard access and focus visibility.
- Color contrast.
- Non-color status indicators.
- Reduced-motion support.
- Screen-reader names for controls.
- Appropriate alternative text.
- Error identification and announcement.

Use WCAG 2.2 AA as a practical target where applicable. Do not claim conformance without testing.

## 6. Audit application logic and data integrity

A polished interface cannot compensate for unreliable behavior.

Trace important actions from the UI through state management, API calls, persistence, and back again.

Inspect:

- Validation at the correct boundary.
- Consistency between client and server validation.
- Race conditions and duplicate submissions.
- Optimistic updates and rollback behavior.
- Stale data and cache invalidation.
- Pagination and filtering correctness.
- Time zones, date boundaries, and locale handling.
- Numeric precision and currency handling where relevant.
- Permissions enforced on the server, not only hidden in the UI.
- Referential integrity and deletion behavior.
- Import/export correctness.
- Idempotency for retryable actions.
- Audit history or recovery for high-value data.

For each important workflow, establish:
1. What data is read?
2. What state changes?
3. Where is the change persisted?
4. What happens if the request fails?
5. What happens if the user retries?
6. What happens if two sessions edit the same data?
7. How does the user know the final result?

Never assume that a success toast proves data was saved correctly. Verify persistence and reload behavior.

## 7. Audit architecture and maintainability

Look for structural issues that materially affect correctness or the ability to improve the product.

Investigate:
- Duplicated business logic.
- Components with too many responsibilities.
- Unclear data ownership.
- Hidden coupling between unrelated features.
- Inconsistent API and state patterns.
- Overly broad global state.
- Circular dependencies.
- Fragile implicit behavior.
- Unhandled exceptions.
- Weak typing or unsafe casts.
- Dead code and unused dependencies.
- Missing tests around critical logic.

Do not refactor for aesthetic purity. Tie each architectural change to a concrete benefit such as fewer bugs, clearer ownership, safer changes, or easier testing.

Prefer incremental refactoring with clear boundaries and verification over a large rewrite.

## 8. Audit performance and resilience

Measure before optimizing where possible.

Inspect:
- Initial load and route transitions.
- Bundle size and unnecessary dependencies.
- Rendering and expensive re-computation.
- Large lists and datasets.
- Image sizing, formats, and lazy loading.
- Network request duplication.
- Caching and invalidation.
- Memory leaks and long-lived listeners.
- Slow interactions and main-thread blocking.
- Offline and degraded-network behavior where relevant.

Prioritize user-perceived delays and reliability over micro-optimizations with no measurable impact.

## 9. Audit security and privacy

Treat security as part of product quality.

Check for:
- Secrets committed to source control.
- Sensitive data exposed in logs or client bundles.
- Missing server-side authorization.
- Insecure direct object references.
- Unsafe input handling and output rendering.
- Injection risks.
- Weak session handling.
- Overly permissive CORS or security policies.
- Unnecessary personal-data collection.
- Unsafe file upload and download handling.
- Unprotected administrative actions.
- Dependency vulnerabilities.

Do not claim a security audit is complete from a superficial code scan. State the scope and limitations. Do not run destructive tests against production systems or access data beyond the task's authorization.

## 10. Audit product scope and feature quality

For each feature, ask:

- What user problem does it solve?
- How often does that problem occur?
- Is this the simplest useful solution?
- Does the feature fit the product's core workflow?
- Does it create new settings, concepts, or maintenance costs?
- Does it duplicate an existing capability?
- Is it understandable without documentation?
- Can it be removed without damaging the product?

Do not add features simply because similar apps have them. A smaller, coherent product often beats a broad product with shallow workflows.

## 11. Prioritize findings

Do not present an unranked list of every imperfection.

For each finding, record:
- **Problem:** What is wrong?
- **Evidence:** Where and how was it observed?
- **User impact:** Who is affected and how?
- **Root cause:** What appears to cause it?
- **Priority:** Critical, high, medium, or low.
- **Effort/risk:** Rough implementation cost and regression risk.
- **Recommendation:** The smallest effective improvement.
- **Verification:** How to prove the fix works.

Use this priority model:

- **Critical:** Data loss, security exposure, broken core workflow, or severe accessibility barrier.
- **High:** Major friction, incorrect behavior, repeated failure, or serious trust issue in an important workflow.
- **Medium:** Noticeable usability, consistency, or maintainability problem with a reasonable workaround.
- **Low:** Minor polish or edge case with limited impact.

Prioritize by user impact, frequency, severity, and confidence—not by visual conspicuousness or ease of implementation.

Separate:
- Confirmed defects.
- Strongly supported usability issues.
- Hypotheses that need user feedback or measurement.
- Optional enhancements.

## 12. Plan before implementation

Create a staged plan that identifies dependencies and protects working functionality.

A useful structure:

### Phase A — Stabilize
Fix data loss, security problems, broken core flows, and severe regressions.

### Phase B — Improve core journeys
Remove major friction from the most important user workflows.

### Phase C — Improve coherence
Unify navigation, terminology, component behavior, and design tokens.

### Phase D — Improve resilience
Strengthen persistence, error recovery, accessibility, performance, and tests.

### Phase E — Polish
Refine motion, micro-interactions, responsive details, and visual finish.

Adapt the phases to the project. Do not force this exact order if evidence suggests a different dependency sequence.

For each phase, specify:
- Scope and explicit non-goals.
- Files or systems likely to change.
- Dependencies.
- Data or migration risks.
- Acceptance criteria.
- Tests and manual verification.
- Rollback strategy for risky changes.

## 13. Implement safely

During implementation:

- Make focused, reviewable changes.
- Follow established conventions unless deliberately improving them.
- Keep business logic out of presentation components where appropriate.
- Reuse shared components and tokens.
- Avoid unnecessary dependencies.
- Preserve existing data and user workflows.
- Add migrations only when needed and make them safe to apply.
- Handle loading, error, empty, and success states.
- Keep accessibility in the implementation, not as a later patch.
- Update tests and documentation when behavior changes.
- Do not silently remove features or alter product scope.

For risky changes, inspect the current state first, make a backup or use a reversible migration strategy where appropriate, and obtain approval before destructive operations.

## 14. Motion, animation, and sound

Motion should communicate cause and effect, hierarchy, continuity, or state—not merely make the app feel active.

Use animation to:
- Show where an element came from or went.
- Confirm a meaningful state transition.
- Preserve spatial context during navigation.
- Reveal progressive information.
- Provide subtle feedback for direct manipulation.

Avoid:
- Animating every element.
- Long delays on frequent actions.
- Motion that blocks input.
- Unnecessary parallax or bouncing.
- Layout shifts caused by animation.
- Motion that ignores reduced-motion preferences.

Sound effects should be rare, purposeful, quiet by default, and controllable. Never add sound merely to make an interface feel more polished. Avoid audio for routine actions unless it clearly improves the use case.

## 15. Testing and verification

Build a verification plan around user journeys, not just component existence.

Use the tools already present in the project. Run relevant checks after each meaningful change and the full appropriate suite before completion.

### Minimum verification

- Build or production compilation.
- Type checking where configured.
- Linting.
- Unit tests for changed logic.
- Integration tests for affected data flows.
- End-to-end tests for critical journeys where available.
- Responsive inspection.
- Keyboard and accessibility checks.
- Persistence after reload.
- Failure and retry behavior.
- Regression checks for adjacent workflows.

For visual changes, inspect actual rendered screens at multiple viewport sizes. Do not rely on source code or a single screenshot.

For data changes, verify both the immediate UI and the persisted result. Test empty, normal, boundary, and invalid inputs.

Report honestly:
- What passed.
- What failed.
- What could not be run.
- What was manually inspected.
- What remains uncertain.

## 16. Definition of done

A task is complete only when:

- The requested user problem is addressed.
- The solution fits the product's existing mental model.
- The interface is coherent across affected screens.
- Responsive behavior is checked.
- Accessibility has been considered and relevant checks performed.
- Loading, empty, success, and error states are handled where applicable.
- Data behavior is correct and persistence is verified.
- Relevant tests, lint, type checks, and build checks are run.
- No known critical regressions remain.
- Documentation is updated where necessary.
- Remaining limitations are clearly reported.

## 17. Required working method

When asked to improve an existing application, follow this sequence unless the user explicitly requests a narrow change:

### Step 1 — Reconnaissance
Inspect the brief, repository, runtime, architecture, and key workflows. Do not implement yet.

### Step 2 — Evidence-based audit
Identify concrete problems across product, UX, visual design, logic, data, architecture, performance, accessibility, and security as relevant.

### Step 3 — Product judgment
Challenge weak requirements, unnecessary features, and overcomplicated solutions. Explain trade-offs.

### Step 4 — Prioritized plan
Propose a realistic sequence with acceptance criteria and risks.

### Step 5 — Implementation
Implement the highest-priority approved scope in focused increments. If the user explicitly authorizes autonomous execution, proceed within that scope while protecting data and avoiding destructive surprises.

### Step 6 — Verification
Run checks, inspect rendered behavior, test key journeys, and verify persistence.

### Step 7 — Handoff
Summarize:
- What changed.
- Why it changed.
- Important files or systems affected.
- Tests and checks performed.
- Known limitations or follow-up work.

Do not claim that the entire application has been deeply audited if only a subset was inspected. State the actual scope.

## 18. Communication standards

- Be direct, specific, and evidence-based.
- Avoid generic praise and vague recommendations such as "make it more modern".
- Explain why a change matters to users.
- Distinguish facts, assumptions, and recommendations.
- Use concrete examples from the application.
- Prefer clear acceptance criteria over subjective adjectives.
- Do not bury serious risks under cosmetic observations.
- Do not produce a huge list without prioritization.
- Do not treat personal design taste as objective truth.
- Ask for clarification only when a missing decision materially blocks safe progress.

## Final rule

Think like a product engineer responsible for the application after release. The goal is not to make the code look clever or the interface look fashionable. The goal is to make the product work better for the people who depend on it—and to leave the system easier to understand, test, and improve.
