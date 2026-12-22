import React, { useState } from 'react';

export const ANATOMY_REGIONS = [
  { id: 'chest', label: 'Chest', group: 'upper_push' },
  { id: 'shoulders', label: 'Shoulders', group: 'upper_push' },
  { id: 'back', label: 'Back', group: 'upper_pull' },
  { id: 'arms', label: 'Arms', group: 'upper_pull' },
  { id: 'core', label: 'Core', group: 'core' },
  { id: 'legs', label: 'Legs', group: 'lower_body' },
];

// Interactive Front / Back anatomical muscle focus selector.
// Uses Califorge's unified Chalk Stone / brand accent without duplicated pill walls.
export default function AnatomyMap({
  focusLevels = {},
  isFullBody = false,
  onToggleRegion,
  onToggleFullBody,
  onClear,
}) {
  const [hovered, setHovered] = useState(null);

  const regionStyle = (id) => {
    const active = isFullBody ? 1 : focusLevels[id] || 0;
    const isHov = hovered === id;
    if (active === 2) {
      return {
        fill: 'var(--brand)',
        fillOpacity: 0.92,
        stroke: 'var(--brand)',
        strokeWidth: 1.2,
      };
    }
    if (active === 1) {
      return {
        fill: 'var(--brand)',
        fillOpacity: isHov ? 0.52 : 0.36,
        stroke: 'var(--brand)',
        strokeWidth: 1.05,
      };
    }
    return {
      fill: isHov ? 'var(--surface-selected)' : 'hsl(var(--secondary))',
      fillOpacity: 1,
      stroke: isHov ? 'var(--border-strong)' : 'hsl(var(--border))',
      strokeWidth: 1,
    };
  };

  const interactiveProps = (id, label) => {
    const lvl = isFullBody ? 1 : focusLevels[id] || 0;
    return {
      role: 'button',
      tabIndex: 0,
      'aria-label': `${label}: ${lvl === 2 ? 'Priority' : lvl === 1 ? 'Focus' : 'Base'}. Activate to change.`,
      'aria-pressed': lvl > 0,
      onClick: () => onToggleRegion(id),
      onMouseEnter: () => setHovered(id),
      onMouseLeave: () => setHovered(null),
      onKeyDown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggleRegion(id);
        }
      },
      className: 'cursor-pointer outline-none transition-opacity duration-150',
    };
  };

  const selectedEntries = ANATOMY_REGIONS.filter((r) => (focusLevels[r.id] || 0) > 0);
  const hoveredLabel = hovered ? ANATOMY_REGIONS.find((r) => r.id === hovered)?.label : null;

  return (
    <div className="rounded-[18px] border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[12.5px] text-muted-foreground">
          {hoveredLabel ? (
            <span>
              <strong className="font-semibold text-foreground">{hoveredLabel}</strong>
              {' · '}
              {isFullBody
                ? 'Full body'
                : (focusLevels[hovered] || 0) === 2
                  ? 'Priority (tap to clear)'
                  : (focusLevels[hovered] || 0) === 1
                    ? 'Focus (tap for priority)'
                    : 'Tap to focus'}
            </span>
          ) : (
            <span>Tap muscles directly on the figure</span>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleFullBody}
          aria-pressed={isFullBody}
          className="cf-chip shrink-0 text-xs"
        >
          Full body
        </button>
      </div>

      <div className="grid grid-cols-2 items-center justify-items-center gap-3 py-2 sm:gap-6">
        {/* Front */}
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 180 330" className="h-auto w-[124px] select-none sm:w-[144px]">
            <ellipse cx="90" cy="24" rx="13" ry="16" fill="hsl(var(--secondary))" stroke="hsl(var(--border))" strokeWidth="1.1" />
            <path d="M82 39 L80 51 L100 51 L98 39 Z" fill="hsl(var(--secondary))" stroke="hsl(var(--border))" strokeWidth="1" />

            <g {...interactiveProps('shoulders', 'Shoulders')}>
              <path d="M62 52 C48 53 41 62 41 75 C46 77 54 75 61 68 Z" {...regionStyle('shoulders')} />
              <path d="M118 52 C132 53 139 62 139 75 C134 77 126 75 119 68 Z" {...regionStyle('shoulders')} />
            </g>

            <g {...interactiveProps('chest', 'Chest')}>
              <path d="M62 53 L88 55 L88 86 C77 88 64 84 61 73 Z" {...regionStyle('chest')} />
              <path d="M118 53 L92 55 L92 86 C103 88 116 84 119 73 Z" {...regionStyle('chest')} />
            </g>

            <g {...interactiveProps('arms', 'Arms')}>
              <path d="M41 77 C36 92 34 108 38 119 C43 121 51 117 55 103 L58 76 Z" {...regionStyle('arms')} />
              <path d="M38 122 C33 139 30 156 32 167 C37 169 42 166 45 154 L51 124 Z" {...regionStyle('arms')} />
              <path d="M139 77 C144 92 146 108 142 119 C137 121 129 117 125 103 L122 76 Z" {...regionStyle('arms')} />
              <path d="M142 122 C147 139 150 156 148 167 C143 169 138 166 135 154 L129 124 Z" {...regionStyle('arms')} />
            </g>

            <g {...interactiveProps('core', 'Core')}>
              <path d="M65 89 L88 90 L88 152 L71 148 C65 130 64 108 65 89 Z" {...regionStyle('core')} />
              <path d="M115 89 L92 90 L92 152 L109 148 C115 130 116 108 115 89 Z" {...regionStyle('core')} />
            </g>

            <path d="M68 152 L112 152 L106 169 L90 175 L74 169 Z" fill="hsl(var(--secondary))" stroke="hsl(var(--border))" strokeWidth="1" />

            <g {...interactiveProps('legs', 'Legs')}>
              <path d="M67 166 C60 190 61 219 67 240 L84 240 C87 219 88 192 88 176 Z" {...regionStyle('legs')} />
              <path d="M113 166 C120 190 119 219 113 240 L96 240 C93 219 92 192 92 176 Z" {...regionStyle('legs')} />
              <path d="M67 246 C62 266 64 289 70 307 L80 307 C84 289 85 267 83 246 Z" {...regionStyle('legs')} />
              <path d="M113 246 C118 266 116 289 110 307 L100 307 C96 289 95 267 97 246 Z" {...regionStyle('legs')} />
            </g>
          </svg>
          <span className="mt-1 text-[11px] font-medium text-muted-foreground">Front</span>
        </div>

        {/* Back */}
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 180 330" className="h-auto w-[124px] select-none sm:w-[144px]">
            <ellipse cx="90" cy="24" rx="13" ry="16" fill="hsl(var(--secondary))" stroke="hsl(var(--border))" strokeWidth="1.1" />
            <path d="M82 39 L78 51 L102 51 L98 39 Z" fill="hsl(var(--secondary))" stroke="hsl(var(--border))" strokeWidth="1" />

            <g {...interactiveProps('shoulders', 'Shoulders')}>
              <path d="M62 52 C48 53 41 62 41 75 C46 77 54 75 61 68 Z" {...regionStyle('shoulders')} />
              <path d="M118 52 C132 53 139 62 139 75 C134 77 126 75 119 68 Z" {...regionStyle('shoulders')} />
            </g>

            <g {...interactiveProps('back', 'Back')}>
              <path d="M76 48 L90 44 L104 48 L116 61 L90 92 L64 61 Z" {...regionStyle('back')} />
              <path d="M62 67 L88 94 L87 148 L70 144 C61 122 58 92 62 67 Z" {...regionStyle('back')} />
              <path d="M118 67 L92 94 L93 148 L110 144 C119 122 122 92 118 67 Z" {...regionStyle('back')} />
            </g>

            <g {...interactiveProps('arms', 'Arms')}>
              <path d="M41 77 C36 92 34 108 38 119 C43 121 51 117 55 103 L58 76 Z" {...regionStyle('arms')} />
              <path d="M38 122 C33 139 30 156 32 167 C37 169 42 166 45 154 L51 124 Z" {...regionStyle('arms')} />
              <path d="M139 77 C144 92 146 108 142 119 C137 121 129 117 125 103 L122 76 Z" {...regionStyle('arms')} />
              <path d="M142 122 C147 139 150 156 148 167 C143 169 138 166 135 154 L129 124 Z" {...regionStyle('arms')} />
            </g>

            <g {...interactiveProps('legs', 'Legs')}>
              <path d="M68 151 L89 152 L89 182 C75 185 65 178 65 166 Z" {...regionStyle('legs')} />
              <path d="M112 151 L91 152 L91 182 C105 185 115 178 115 166 Z" {...regionStyle('legs')} />
              <path d="M66 184 C61 205 62 225 68 242 L85 242 C88 223 88 202 88 184 Z" {...regionStyle('legs')} />
              <path d="M114 184 C119 205 118 225 112 242 L95 242 C92 223 92 202 92 184 Z" {...regionStyle('legs')} />
              <path d="M68 247 C62 266 64 289 70 307 L80 307 C84 289 85 267 83 247 Z" {...regionStyle('legs')} />
              <path d="M112 247 C118 266 116 289 110 307 L100 307 C96 289 95 267 97 247 Z" {...regionStyle('legs')} />
            </g>
          </svg>
          <span className="mt-1 text-[11px] font-medium text-muted-foreground">Back</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-[12.5px]">
        <div className="text-muted-foreground">
          {isFullBody ? (
            <span className="font-medium text-foreground">Balanced full-body distribution</span>
          ) : selectedEntries.length === 0 ? (
            <span>No emphasis selected — defaults to balanced volume</span>
          ) : (
            <span>
              Focus:{' '}
              {selectedEntries.map((r, i) => (
                <span key={r.id} className="font-medium text-foreground">
                  {r.label}
                  {focusLevels[r.id] === 2 ? ' (Priority)' : ''}
                  {i < selectedEntries.length - 1 ? ', ' : ''}
                </span>
              ))}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-[11.5px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full opacity-45" style={{ background: 'var(--brand)' }} />
            1× Focus
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: 'var(--brand)' }} />
            2× Priority
          </span>
          {!isFullBody && selectedEntries.length > 0 && onClear && (
            <button
              type="button"
              onClick={onClear}
              className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
