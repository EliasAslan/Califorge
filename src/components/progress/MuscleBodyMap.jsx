import React from 'react';
import { CATEGORIES } from '@/lib/programData';

// Bespoke anatomical front + back athletic silhouette heat map.
// Shades Push (chest, front delts, triceps), Pull (lats, traps, rear delts, biceps),
// Core (abs, obliques, lower back), and Legs (quads, glutes, hamstrings, calves),
// and highlights joint callout rings when wrist/elbow/shoulder tendon signals exist.
export default function MuscleBodyMap({
  intensity = { push: 0, pull: 0, legs: 0, core: 0 },
  tendonFlags = { wrist: 0, elbow: 0, shoulder: 0 },
  selectedZone = null,
  onSelectZone = null,
  compact = false,
  className = '',
}) {
  const interactive = typeof onSelectZone === 'function';

  const zoneStyle = (zone) => {
    const val = Math.max(0, Math.min(1, intensity?.[zone] || 0));
    const isDimmed = selectedZone && selectedZone !== zone;
    const isSelected = selectedZone === zone;
    const color = CATEGORIES[zone]?.color || 'var(--brand)';
    if (val <= 0 && !isSelected) {
      return {
        fill: 'hsl(var(--foreground) / 0.08)',
        opacity: isDimmed ? 0.35 : 1,
        transition: 'opacity 180ms ease, fill 180ms ease',
      };
    }
    const alpha = isSelected ? Math.max(0.72, 0.36 + val * 0.6) : 0.28 + val * 0.68;
    return {
      fill: color,
      opacity: isDimmed ? 0.22 : alpha,
      transition: 'opacity 180ms ease, fill 180ms ease',
    };
  };

  const handleZone = (zone) => {
    if (!interactive) return;
    onSelectZone(selectedZone === zone ? null : zone);
  };

  const zoneProps = (zone, label) => (
    interactive
      ? {
          role: 'button',
          tabIndex: 0,
          'aria-label': `Filter ${label} muscle group`,
          'aria-pressed': selectedZone === zone,
          onClick: () => handleZone(zone),
          onKeyDown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleZone(zone);
            }
          },
          className: 'cursor-pointer outline-none',
        }
      : {}
  );

  const baseBodyFill = 'hsl(var(--foreground) / 0.085)';
  const baseBodyStroke = 'hsl(var(--foreground) / 0.16)';

  const renderSilhouetteOutline = (cx) => (
    <g fill={baseBodyFill} stroke={baseBodyStroke} strokeWidth="1" strokeLinejoin="round">
      {/* Head & neck */}
      <ellipse cx={cx} cy="20" rx="9.5" ry="11.5" />
      <path d={`M ${cx - 4.5} 30 L ${cx - 5.5} 39 L ${cx + 5.5} 39 L ${cx + 4.5} 30 Z`} />
      {/* Torso frame */}
      <path
        d={`M ${cx - 21} 42
            Q ${cx} 36 ${cx + 21} 42
            L ${cx + 18} 76
            L ${cx + 14.5} 102
            Q ${cx} 107 ${cx - 14.5} 102
            L ${cx - 18} 76 Z`}
      />
      {/* Left arm */}
      <path
        d={`M ${cx - 21} 43
            Q ${cx - 28} 54 ${cx - 31} 73
            L ${cx - 35} 99
            Q ${cx - 36} 105 ${cx - 31.5} 106
            Q ${cx - 28} 106 ${cx - 27} 100
            L ${cx - 23} 76
            L ${cx - 18} 58 Z`}
      />
      {/* Right arm */}
      <path
        d={`M ${cx + 21} 43
            Q ${cx + 28} 54 ${cx + 31} 73
            L ${cx + 35} 99
            Q ${cx + 36} 105 ${cx + 31.5} 106
            Q ${cx + 28} 106 ${cx + 27} 100
            L ${cx + 23} 76
            L ${cx + 18} 58 Z`}
      />
      {/* Left leg */}
      <path
        d={`M ${cx - 14} 102
            L ${cx - 17} 142
            L ${cx - 14} 182
            Q ${cx - 14.5} 189 ${cx - 9} 189
            Q ${cx - 5} 189 ${cx - 6} 181
            L ${cx - 4} 142
            L ${cx - 1.5} 106 Z`}
      />
      {/* Right leg */}
      <path
        d={`M ${cx + 14} 102
            L ${cx + 17} 142
            L ${cx + 14} 182
            Q ${cx + 14.5} 189 ${cx + 9} 189
            Q ${cx + 5} 189 ${cx + 6} 181
            L ${cx + 4} 142
            L ${cx + 1.5} 106 Z`}
      />
    </g>
  );

  const jointRing = (x, y, label) => (
    <g key={`${label}-${x}-${y}`} aria-label={`${label} tendon signal`}>
      <circle cx={x} cy={y} r="6.2" fill="color-mix(in srgb, var(--grade-caution) 22%, transparent)" />
      <circle cx={x} cy={y} r="4.2" fill="none" stroke="var(--grade-caution)" strokeWidth="1.5" />
      <circle cx={x} cy={y} r="1.5" fill="var(--grade-caution)" />
    </g>
  );

  return (
    <svg
      viewBox="0 0 220 206"
      className={`block select-none ${compact ? 'h-full w-full' : 'mx-auto w-full max-w-[260px]'} ${className}`}
      role="img"
      aria-label="Anatomical muscle load body map, front and back views"
    >
      {/* Front & Back base silhouettes */}
      {renderSilhouetteOutline(56)}
      {renderSilhouetteOutline(164)}

      {/* ── PUSH ZONE (Front pecs, anterior delts, back triceps) ── */}
      <g {...zoneProps('push', 'Push')} style={zoneStyle('push')}>
        {/* Front left & right pectorals */}
        <path d="M 54.5 46 C 47 45 40 48 39 55 C 39 62 46 65 54.5 63.5 Z" />
        <path d="M 57.5 46 C 65 45 72 48 73 55 C 73 62 66 65 57.5 63.5 Z" />
        {/* Front anterior deltoids */}
        <ellipse cx="35.5" cy="49.5" rx="4.5" ry="7" transform="rotate(14 35.5 49.5)" />
        <ellipse cx="76.5" cy="49.5" rx="4.5" ry="7" transform="rotate(-14 76.5 49.5)" />
        {/* Back triceps */}
        <path d="M 139 54 L 134 73 L 139.5 75 L 144 58 Z" />
        <path d="M 189 54 L 194 73 L 188.5 75 L 184 58 Z" />
      </g>

      {/* ── PULL ZONE (Back traps, rear delts, lats + front biceps) ── */}
      <g {...zoneProps('pull', 'Pull')} style={zoneStyle('pull')}>
        {/* Front biceps */}
        <path d="M 33.5 57 L 29.5 74 L 34 75.5 L 38 60 Z" />
        <path d="M 78.5 57 L 82.5 74 L 78 75.5 L 74 60 Z" />
        {/* Back trapezius & upper back */}
        <path d="M 164 38 L 151 44 L 155 62 L 164 68 L 173 62 L 177 44 Z" />
        {/* Back rear delts */}
        <ellipse cx="144" cy="49.5" rx="4.4" ry="6.5" transform="rotate(14 144 49.5)" />
        <ellipse cx="184" cy="49.5" rx="4.4" ry="6.5" transform="rotate(-14 184 49.5)" />
        {/* Back lats */}
        <path d="M 146 58 L 154 62 L 159 86 L 149 82 Z" />
        <path d="M 182 58 L 174 62 L 169 86 L 179 82 Z" />
      </g>

      {/* ── CORE ZONE (Front abs & obliques + back lower erectors) ── */}
      <g {...zoneProps('core', 'Core')} style={zoneStyle('core')}>
        {/* Rectus abdominis */}
        <rect x="49.5" y="66" width="5.5" height="7" rx="2" />
        <rect x="57" y="66" width="5.5" height="7" rx="2" />
        <rect x="49.5" y="75" width="5.5" height="7.5" rx="2" />
        <rect x="57" y="75" width="5.5" height="7.5" rx="2" />
        <rect x="50.5" y="84.5" width="4.5" height="8" rx="2" />
        <rect x="57" y="84.5" width="4.5" height="8" rx="2" />
        {/* Obliques */}
        <path d="M 41 66 L 47.5 67 L 48 92 L 43 89 Z" />
        <path d="M 71 66 L 64.5 67 L 64 92 L 69 89 Z" />
        {/* Back lower lumbar / erectors */}
        <path d="M 157 84 L 163 84 L 163 98 L 155 97 Z" />
        <path d="M 171 84 L 165 84 L 165 98 L 173 97 Z" />
      </g>

      {/* ── LEGS ZONE (Front quads & calves + back glutes, hamstrings & calves) ── */}
      <g {...zoneProps('legs', 'Legs')} style={zoneStyle('legs')}>
        {/* Front quads */}
        <path d="M 43 107 L 53.5 109 L 52 141 L 41 139 Z" />
        <path d="M 69 107 L 58.5 109 L 60 141 L 71 139 Z" />
        {/* Front lower legs */}
        <path d="M 42.5 148 L 51 149 L 49.5 178 L 44.5 178 Z" />
        <path d="M 69.5 148 L 61 149 L 62.5 178 L 67.5 178 Z" />
        {/* Back glutes */}
        <path d="M 151 99 Q 157 96 163 100 L 163 115 Q 155 117 150 112 Z" />
        <path d="M 177 99 Q 171 96 165 100 L 165 115 Q 173 117 178 112 Z" />
        {/* Back hamstrings */}
        <path d="M 150 117 L 161.5 117 L 160 142 L 149 140 Z" />
        <path d="M 178 117 L 166.5 117 L 168 142 L 179 140 Z" />
        {/* Back calves */}
        <path d="M 150.5 148 Q 155.5 145 159.5 149 L 158 175 L 152 175 Z" />
        <path d="M 177.5 148 Q 172.5 145 168.5 149 L 170 175 L 176 175 Z" />
      </g>

      {/* ── TENDON CALLOUT RINGS (only rendered when flagged in 14d) ── */}
      {tendonFlags?.shoulder > 0 && (
        <>
          {jointRing(35.5, 48, 'Shoulder')}
          {jointRing(76.5, 48, 'Shoulder')}
        </>
      )}
      {tendonFlags?.elbow > 0 && (
        <>
          {jointRing(136, 75, 'Elbow')}
          {jointRing(192, 75, 'Elbow')}
        </>
      )}
      {tendonFlags?.wrist > 0 && (
        <>
          {jointRing(24, 99, 'Wrist')}
          {jointRing(88, 99, 'Wrist')}
        </>
      )}

      {/* Subtle view captions */}
      <text
        x="56"
        y="202"
        textAnchor="middle"
        fill="hsl(var(--muted-foreground))"
        fontSize="9.5"
        fontWeight="600"
      >
        Front
      </text>
      <text
        x="164"
        y="202"
        textAnchor="middle"
        fill="hsl(var(--muted-foreground))"
        fontSize="9.5"
        fontWeight="600"
      >
        Back
      </text>
    </svg>
  );
}
