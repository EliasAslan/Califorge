# APEX UI — design system notes

## Principles

- **One accent.** `--brand` (user-selectable in Settings → Appearance) is the only color for primary actions and selected states. Each accent has a soft dark-theme tone and a deeper light-theme tone (`src/lib/appearance.js`), and text on any accent fill is dark ink (`--accent-ink`).
- **Semantic colors only.** `--success` marks completed work (trained days, checked items, deload). `--data-alt` is a second chart series (bodyweight, test weeks). Movement-pattern colors (`categoryColor`) are for data and icons, never for controls.
- **Solid surfaces, glass for chrome.** Content cards use `.surface` / `.surface-subtle` (solid, hairline border). Only floating chrome that has content scrolling behind it uses `.glass-chrome` (the bottom dock). A faint accent glow in the page background gives the blur something to refract.
- **Hierarchy over decoration.** Each screen has one primary action. On Home that is the full-width *Start workout* button inside the Today card.
- **No arbitrary-var opacity.** Tailwind 3 silently drops classes like `bg-[var(--brand)]/15`. Use `.bg-brand-soft`, `.border-brand-soft`, `.ring-brand-soft` and the `success` equivalents in `index.css`.

## Screens

- **Home:** date + greeting, program/week/phase line (links to Plan), a seven-day strip (trained / planned / rest / today), then one Today card whose content depends on state: planned, in progress, done, or rest day. Warm-up, cooldown and recovery are collapsible checklists inside that card. The time budget is shared with Plan and persisted.
- **Plan:** week selector inside the phase card (W1 asks before starting a new cycle), session length, and the weekly schedule. Tapping a session expands it to show a Start button instead of starting immediately.
- **Bottom dock:** labelled tabs, active tab marked with an accent pill.
- **Workout console** (`/workout`, `/summary`) keeps its own chalk-on-rubber palette for focus during training.
