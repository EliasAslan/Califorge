# APEX Home Redesign Implementation Summary

## File Modified
- `src/pages/Home.jsx` — main implementation file

## Build Status
- ✅ `npm run build` — passes (1746 modules transformed)
- ✅ `npm test` — all 8 test suites pass
  - preflight, logic, storage, IDB, independent, session, feedback, reminders

## Changes by Category

### 1. State Hooks (new)
```jsx
const [showTimePanel, setShowTimePanel] = useState(false);
const [draftAvailableMinutes, setDraftAvailableMinutes] = useState('');
const [showAll, setShowAll] = useState(false);
```

### 2. `startWorkout` — Plan consistency
- Reuses `timePlan.exerciseIds`, `timePlan.mode`, `timePlan.exercisePlan`
- Same `sessionWeek = loadCurrentWeek(programId)` for both plan calculation and session building
- Fixes silent recalculation bug where workout could start with a different plan than displayed

### 3. Time Selector — Collapsed/Expanded with draft/commit pattern
- **Collapsed state**: `w-full` button showing `availableMinutesm`
- **Expanded overlay**: `var(--card)` themed, centered, responsive
  - Quick presets immediately commit and collapse
  - Custom input has draft value; only commits when **Apply** pressed
  - No onBlur auto-commit
  - Escape keydown + outside-click handling with proper cleanup

### 4. Show All / Show Less
- One `.map()` call with `if (!showAll && i >= 3) return null`
- Exercise names displayed conditionally
- Refined button styles: `rounded-sm py-1.5 text-[10px] font-medium hover:text-foreground`

### 5. Footer Links Removed
- Entire `<footer>` block deleted (Skills/History already in bottom nav)

### 6. Padding Updates
- `pt-[max(1rem,env(safe-area-inset-top))]` (was `1.25rem`)
- `pb-4]` (was `pb-6]`)

### 7. Visual Refinements
- Exercise preview text: `leading-relaxed` added
- Apply button: `rounded-sm py-1.5 text-[10px] font-medium text-primary-foreground bg-primary/10 hover:bg-primary/20`
- Show All/Show Less: consistent `rounded-sm py-1.5` styling
- Time panel preset buttons: already consistent (`px-3 py-1.5 text-[10px] font-semibold rounded`)

## Key Design Decisions
- **Theme-aware**: Time panel uses `var(--card)`, input uses `var(--input)` — not hardcoded colors
- **Draft/commit pattern**: Separate `draftAvailableMinutes`/`availableMinutes`; Apply button commits; presets commit immediately; onBlur removed
- **Week consistency**: `loadCurrentWeek(programId)` used uniformly — same week for `timePlan` and session building
- **Outside-click cleanup**: Event listeners added only when panel open, removed on close; `data-show-time-panel` attribute for hit testing
- **Responsive modal**: `mx-4 md:mx-8`, `max-w-md`, scale transform with `duration-200`