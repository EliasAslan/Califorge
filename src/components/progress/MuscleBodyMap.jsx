import React, { useId, useState } from 'react';
import { ANATOMICAL_MUSCLE_MAP } from '@/lib/trainingLogic';

// Perceptual 5-stop athletic thermal ramp: warm sand -> amber -> terracotta -> crimson.
// Designed to stay crisp and readable on both dark obsidian and light paper surfaces.
const HEAT_STOPS = [
  { t: 0.0, rgb: [217, 164, 91] },  // Light warm sand-gold
  { t: 0.35, rgb: [232, 136, 58] }, // Moderate amber
  { t: 0.7, rgb: [226, 85, 50] },   // High terracotta-orange
  { t: 1.0, rgb: [214, 51, 58] },   // Peak athletic crimson
];

export function getHeatColor(heat) {
  const h = Math.max(0, Math.min(1, Number(heat) || 0));
  if (h <= 0.01) return 'hsl(var(--foreground) / 0.11)';
  for (let i = 1; i < HEAT_STOPS.length; i += 1) {
    const prev = HEAT_STOPS[i - 1];
    const next = HEAT_STOPS[i];
    if (h <= next.t) {
      const u = (h - prev.t) / (next.t - prev.t || 1);
      const r = Math.round(prev.rgb[0] + (next.rgb[0] - prev.rgb[0]) * u);
      const g = Math.round(prev.rgb[1] + (next.rgb[1] - prev.rgb[1]) * u);
      const b = Math.round(prev.rgb[2] + (next.rgb[2] - prev.rgb[2]) * u);
      return `rgb(${r}, ${g}, ${b})`;
    }
  }
  const last = HEAT_STOPS[HEAT_STOPS.length - 1].rgb;
  return `rgb(${last[0]}, ${last[1]}, ${last[2]})`;
}

export const HEAT_LEGEND_GRADIENT =
  'linear-gradient(90deg, hsl(var(--foreground) / 0.14) 0%, #D9A45B 26%, #E8883A 54%, #E25532 80%, #D6333A 100%)';

// Sculpted 7.5-head athletic human physique (single continuous closed contour,
// zero internal seams, broad deltoid sweep, V-taper lats, defined quads & calves).
// Centered at `cx` (Front: 62, Back: 178), spanning y = 10..202.
function buildAthleteContour(cx) {
  return [
    // Crown -> temple -> athletic jawline -> neck -> trap slope
    `M ${cx} 10`,
    `C ${cx + 5.6} 10 ${cx + 8.0} 14.0 ${cx + 7.7} 19.6`,
    `C ${cx + 7.4} 24.4 ${cx + 5.4} 28.4 ${cx + 3.8} 30.2`,
    `C ${cx + 3.9} 33.4 ${cx + 4.8} 35.8 ${cx + 9.4} 38.0`,
    // Trap into rounded deltoid shoulder cap
    `C ${cx + 15.2} 40.4 ${cx + 21.2} 42.4 ${cx + 23.4} 48.2`,
    // Outer upper arm -> lateral elbow -> tapered forearm -> wrist
    `C ${cx + 25.0} 53.6 ${cx + 25.2} 61.4 ${cx + 25.8} 69.6`,
    `C ${cx + 26.2} 74.6 ${cx + 26.6} 78.4 ${cx + 27.6} 82.8`,
    `C ${cx + 28.8} 88.8 ${cx + 29.4} 95.0 ${cx + 29.6} 101.2`,
    // Relaxed athletic hand
    `C ${cx + 30.8} 105.4 ${cx + 30.8} 110.6 ${cx + 29.0} 113.6`,
    `C ${cx + 27.4} 114.8 ${cx + 25.4} 113.4 ${cx + 24.6} 109.8`,
    `C ${cx + 24.2} 106.2 ${cx + 24.4} 103.4 ${cx + 23.6} 100.2`,
    // Inner forearm -> inner elbow -> armpit crease
    `C ${cx + 22.2} 94.0 ${cx + 20.8} 87.2 ${cx + 19.8} 80.2`,
    `C ${cx + 18.8} 74.4 ${cx + 18.2} 67.6 ${cx + 17.0} 61.4`,
    // Athletic V-taper lat/ribcage -> narrow waist -> iliac/hip sweep
    `C ${cx + 15.8} 68.4 ${cx + 14.2} 76.0 ${cx + 12.8} 83.2`,
    `C ${cx + 12.2} 88.0 ${cx + 13.4} 93.2 ${cx + 15.2} 99.4`,
    // Outer quad sweep -> knee taper
    `C ${cx + 17.2} 107.2 ${cx + 17.8} 118.0 ${cx + 16.6} 130.0`,
    `C ${cx + 15.6} 138.4 ${cx + 14.0} 145.0 ${cx + 12.8} 150.6`,
    // Sculpted outer calf -> narrow ankle -> grounded athletic foot
    `C ${cx + 14.6} 157.8 ${cx + 14.8} 166.2 ${cx + 13.4} 175.4`,
    `C ${cx + 12.2} 182.4 ${cx + 11.2} 188.0 ${cx + 11.2} 193.0`,
    `C ${cx + 12.6} 196.6 ${cx + 14.4} 199.2 ${cx + 13.6} 201.4`,
    `C ${cx + 12.4} 202.8 ${cx + 6.6} 202.8 ${cx + 5.2} 201.4`,
    `C ${cx + 4.4} 199.6 ${cx + 5.2} 196.0 ${cx + 5.8} 192.4`,
    // Inner ankle -> inner calf -> knee -> inner thigh -> pelvis arch
    `C ${cx + 5.8} 186.4 ${cx + 4.4} 179.4 ${cx + 3.8} 171.2`,
    `C ${cx + 3.4} 164.0 ${cx + 4.2} 157.0 ${cx + 4.8} 150.6`,
    `C ${cx + 3.8} 142.2 ${cx + 2.6} 130.8 ${cx + 2.0} 118.2`,
    `C ${cx + 1.6} 110.8 ${cx + 1.2} 106.8 ${cx} 106.0`,
    // Mirror left half back up to crown
    `C ${cx - 1.2} 106.8 ${cx - 1.6} 110.8 ${cx - 2.0} 118.2`,
    `C ${cx - 2.6} 130.8 ${cx - 3.8} 142.2 ${cx - 4.8} 150.6`,
    `C ${cx - 4.2} 157.0 ${cx - 3.4} 164.0 ${cx - 3.8} 171.2`,
    `C ${cx - 4.4} 179.4 ${cx - 5.8} 186.4 ${cx - 5.8} 192.4`,
    `C ${cx - 5.2} 196.0 ${cx - 4.4} 199.6 ${cx - 5.2} 201.4`,
    `C ${cx - 6.6} 202.8 ${cx - 12.4} 202.8 ${cx - 13.6} 201.4`,
    `C ${cx - 14.4} 199.2 ${cx - 12.6} 196.6 ${cx - 11.2} 193.0`,
    `C ${cx - 11.2} 188.0 ${cx - 12.2} 182.4 ${cx - 13.4} 175.4`,
    `C ${cx - 14.8} 166.2 ${cx - 14.6} 157.8 ${cx - 12.8} 150.6`,
    `C ${cx - 14.0} 145.0 ${cx - 15.6} 138.4 ${cx - 16.6} 130.0`,
    `C ${cx - 17.8} 118.0 ${cx - 17.2} 107.2 ${cx - 15.2} 99.4`,
    `C ${cx - 13.4} 93.2 ${cx - 12.2} 88.0 ${cx - 12.8} 83.2`,
    `C ${cx - 14.2} 76.0 ${cx - 15.8} 68.4 ${cx - 17.0} 61.4`,
    `C ${cx - 18.2} 67.6 ${cx - 18.8} 74.4 ${cx - 19.8} 80.2`,
    `C ${cx - 20.8} 87.2 ${cx - 22.2} 94.0 ${cx - 23.6} 100.2`,
    `C ${cx - 24.4} 103.4 ${cx - 24.2} 106.2 ${cx - 24.6} 109.8`,
    `C ${cx - 25.4} 113.4 ${cx - 27.4} 114.8 ${cx - 29.0} 113.6`,
    `C ${cx - 30.8} 110.6 ${cx - 30.8} 105.4 ${cx - 29.6} 101.2`,
    `C ${cx - 29.4} 95.0 ${cx - 28.8} 88.8 ${cx - 27.6} 82.8`,
    `C ${cx - 26.6} 78.4 ${cx - 26.2} 74.6 ${cx - 25.8} 69.6`,
    `C ${cx - 25.2} 61.4 ${cx - 25.0} 53.6 ${cx - 23.4} 48.2`,
    `C ${cx - 21.2} 42.4 ${cx - 15.2} 40.4 ${cx - 9.4} 38.0`,
    `C ${cx - 4.8} 35.8 ${cx - 3.9} 33.4 ${cx - 3.8} 30.2`,
    `C ${cx - 5.4} 28.4 ${cx - 7.4} 24.4 ${cx - 7.7} 19.6`,
    `C ${cx - 8.0} 14.0 ${cx - 5.6} 10 ${cx} 10 Z`,
  ].join(' ');
}

const FRONT_CX = 62;
const BACK_CX = 178;
const FRONT_SILHOUETTE = buildAthleteContour(FRONT_CX);
const BACK_SILHOUETTE = buildAthleteContour(BACK_CX);

// Sculpted anatomical front + back muscle heatmap.
// Supports individual 15-muscle selection (`selectedMuscle` / `onSelectMuscle`),
// multi-muscle focus selection (`focusLevels` with `mode="focus"`),
// and coarse category highlighting (`selectedZone`) with a calibrated warm thermal scale.
export default function MuscleBodyMap({
  muscles = null,
  intensity = { push: 0, pull: 0, legs: 0, core: 0 },
  tendonFlags = { wrist: 0, elbow: 0, shoulder: 0 },
  selectedMuscle = null,
  onSelectMuscle = null,
  selectedZone = null,
  onSelectZone = null,
  mode = 'heat',
  focusLevels = null,
  isFullBody = false,
  showLegend = false,
  compact = false,
  className = '',
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const [hoveredMuscle, setHoveredMuscle] = useState(null);

  const canSelectMuscle = typeof onSelectMuscle === 'function';
  const canSelectZone = typeof onSelectZone === 'function';
  const interactive = canSelectMuscle || canSelectZone;

  const bodyGradId = `cf-bm-body-${uid}`;
  const sheenGradId = `cf-bm-sheen-${uid}`;
  const shadowGradId = `cf-bm-shd-${uid}`;
  const frontClipId = `cf-bm-front-${uid}`;
  const backClipId = `cf-bm-back-${uid}`;

  const getMuscleHeat = (muscleId) => {
    if (muscles && muscles[muscleId]) {
      return Number(muscles[muscleId].heat) || 0;
    }
    const group = ANATOMICAL_MUSCLE_MAP[muscleId]?.group;
    return group ? Number(intensity?.[group]) || 0 : 0;
  };

  const muscleStyle = (muscleId) => {
    if (mode === 'focus') {
      const level = isFullBody ? 1 : Number(focusLevels?.[muscleId]) || 0;
      const isHovered = hoveredMuscle === muscleId;
      if (level === 2) {
        return {
          fill: 'var(--brand)',
          opacity: 0.96,
          stroke: 'hsl(var(--foreground) / 0.85)',
          strokeWidth: 0.95,
          strokeLinejoin: 'round',
          transition: 'opacity 140ms ease, fill 160ms ease, stroke 140ms ease',
        };
      }
      if (level === 1) {
        return {
          fill: 'var(--brand)',
          opacity: isHovered ? 0.68 : 0.48,
          stroke: 'var(--brand)',
          strokeWidth: 0.8,
          strokeLinejoin: 'round',
          transition: 'opacity 140ms ease, fill 160ms ease, stroke 140ms ease',
        };
      }
      return {
        fill: isHovered ? 'hsl(var(--foreground) / 0.24)' : 'hsl(var(--foreground) / 0.14)',
        opacity: 1,
        stroke: isHovered ? 'hsl(var(--foreground) / 0.5)' : 'hsl(var(--background) / 0.42)',
        strokeWidth: isHovered ? 0.75 : 0.45,
        strokeLinejoin: 'round',
        transition: 'opacity 140ms ease, fill 160ms ease, stroke 140ms ease',
      };
    }

    const heat = getMuscleHeat(muscleId);
    const meta = ANATOMICAL_MUSCLE_MAP[muscleId];
    const isSelected = selectedMuscle === muscleId;
    const isHovered = hoveredMuscle === muscleId;
    const inSelectedGroup = selectedZone && meta?.group === selectedZone;
    const isDimmed = (selectedMuscle && !isSelected)
      || (!selectedMuscle && selectedZone && !inSelectedGroup);

    const hasHeat = heat > 0.01;
    const fill = hasHeat
      ? getHeatColor(heat)
      : isSelected
        ? 'hsl(var(--foreground) / 0.24)'
        : 'hsl(var(--foreground) / 0.105)';

    let opacity = hasHeat ? 0.56 + heat * 0.42 : 1;
    if (isSelected) opacity = hasHeat ? 1 : 0.96;
    else if (isHovered && !isDimmed) opacity = Math.min(1, opacity + 0.12);
    else if (isDimmed) opacity = hasHeat ? 0.22 : 0.34;

    return {
      fill,
      opacity,
      stroke: isSelected
        ? 'hsl(var(--foreground) / 0.85)'
        : isHovered
          ? 'hsl(var(--foreground) / 0.42)'
          : 'hsl(var(--background) / 0.42)',
      strokeWidth: isSelected ? 1.05 : isHovered ? 0.75 : 0.45,
      strokeLinejoin: 'round',
      transition: 'opacity 160ms ease, fill 180ms ease, stroke 160ms ease',
    };
  };

  const handleMuscleClick = (muscleId) => {
    if (canSelectMuscle) {
      onSelectMuscle(selectedMuscle === muscleId ? null : muscleId);
      return;
    }
    if (canSelectZone) {
      const group = ANATOMICAL_MUSCLE_MAP[muscleId]?.group;
      if (group) onSelectZone(selectedZone === group ? null : group);
    }
  };

  const muscleProps = (muscleId) => {
    const meta = ANATOMICAL_MUSCLE_MAP[muscleId];
    const label = meta?.label || muscleId;
    if (mode === 'focus') {
      const lvl = isFullBody ? 1 : Number(focusLevels?.[muscleId]) || 0;
      const stateLabel = lvl === 2 ? 'Priority' : lvl === 1 ? 'Focus' : 'Tap to focus';
      return {
        role: 'button',
        tabIndex: 0,
        'aria-label': `${label}: ${stateLabel}`,
        'aria-pressed': lvl > 0,
        onClick: () => canSelectMuscle && onSelectMuscle(muscleId),
        onMouseEnter: () => setHoveredMuscle(muscleId),
        onMouseLeave: () => setHoveredMuscle((prev) => (prev === muscleId ? null : prev)),
        onKeyDown: (e) => {
          if ((e.key === 'Enter' || e.key === ' ') && canSelectMuscle) {
            e.preventDefault();
            onSelectMuscle(muscleId);
          }
        },
        className: 'cursor-pointer outline-none',
      };
    }

    const mData = muscles?.[muscleId];
    const ariaText = mData
      ? `${label}: ${mData.effectiveSets} effective sets (${mData.tierLabel})`
      : label;

    if (!interactive) {
      return { 'aria-label': ariaText };
    }

    return {
      role: 'button',
      tabIndex: 0,
      'aria-label': `Inspect ${ariaText}`,
      'aria-pressed': selectedMuscle === muscleId,
      onClick: () => handleMuscleClick(muscleId),
      onMouseEnter: () => setHoveredMuscle(muscleId),
      onMouseLeave: () => setHoveredMuscle((prev) => (prev === muscleId ? null : prev)),
      onKeyDown: (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleMuscleClick(muscleId);
        }
      },
      className: 'cursor-pointer outline-none',
    };
  };

  const rimStroke = 'hsl(var(--foreground) / 0.24)';
  const reliefStroke = 'hsl(var(--foreground) / 0.13)';

  const jointRing = (x, y, label) => (
    <g key={`${label}-${x}-${y}`} aria-label={`${label} tendon signal`} pointerEvents="none">
      <circle cx={x} cy={y} r="6.4" fill="color-mix(in srgb, var(--grade-caution) 22%, transparent)" />
      <circle cx={x} cy={y} r="4.2" fill="none" stroke="var(--grade-caution)" strokeWidth="1.5" />
      <circle cx={x} cy={y} r="1.5" fill="var(--grade-caution)" />
    </g>
  );

  return (
    <div className={className}>
      <svg
        viewBox="0 0 240 222"
        className={`block select-none ${compact ? 'h-full w-full' : 'mx-auto w-full max-w-[292px]'}`}
        role="img"
        aria-label="Sculpted anatomical muscle heatmap, front and back views"
      >
        <defs>
          <clipPath id={frontClipId}>
            <path d={FRONT_SILHOUETTE} />
          </clipPath>
          <clipPath id={backClipId}>
            <path d={BACK_SILHOUETTE} />
          </clipPath>

          {/* Subtle studio body base tone */}
          <linearGradient id={bodyGradId} x1="18%" y1="0%" x2="82%" y2="100%">
            <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.14" />
            <stop offset="50%" stopColor="hsl(var(--foreground))" stopOpacity="0.09" />
            <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0.06" />
          </linearGradient>

          {/* Sculpted top-left directional highlight across the clipped physique */}
          <linearGradient id={sheenGradId} x1="14%" y1="4%" x2="88%" y2="96%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.14" />
            <stop offset="42%" stopColor="#ffffff" stopOpacity="0.02" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.14" />
          </linearGradient>

          <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.16" />
            <stop offset="70%" stopColor="hsl(var(--foreground))" stopOpacity="0.05" />
            <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Grounded figure shadows */}
        <ellipse cx={FRONT_CX} cy="203.2" rx="21" ry="2.9" fill={`url(#${shadowGradId})`} />
        <ellipse cx={BACK_CX} cy="203.2" rx="21" ry="2.9" fill={`url(#${shadowGradId})`} />

        {/* ── FRONT ANATOMICAL FIGURE ──────────────────────────────────────── */}
        <g>
          <path d={FRONT_SILHOUETTE} fill={`url(#${bodyGradId})`} />

          <g clipPath={`url(#${frontClipId})`}>
            {/* UPPER TRAPS visible along front collar slope */}
            <g {...muscleProps('upper_back')} style={muscleStyle('upper_back')}>
              <path d="M 58.2 35.8 C 53.6 37.8 49.4 39.8 46.8 42.4 C 50.6 43.2 54.6 43.2 58.0 42.2 Z" />
              <path d="M 65.8 35.8 C 70.4 37.8 74.6 39.8 77.2 42.4 C 73.4 43.2 69.4 43.2 66.0 42.2 Z" />
            </g>

            {/* FRONT DELTS: Rounded anterior/lateral shoulder caps */}
            <g {...muscleProps('front_delts')} style={muscleStyle('front_delts')}>
              <path d="M 46.2 42.2 C 40.6 43.0 37.2 47.4 37.0 54.2 C 37.2 57.6 39.2 59.8 41.6 58.8 C 44.0 57.2 45.4 52.8 46.4 47.4 Z" />
              <path d="M 77.8 42.2 C 83.4 43.0 86.8 47.4 87.0 54.2 C 86.8 57.6 84.8 59.8 82.4 58.8 C 80.0 57.2 78.6 52.8 77.6 47.4 Z" />
            </g>

            {/* CHEST: Sculpted pectoralis major pair */}
            <g {...muscleProps('chest')} style={muscleStyle('chest')}>
              <path d="M 61.1 45.8 C 54.4 44.8 47.6 46.6 45.6 52.8 C 45.0 57.8 48.4 62.6 54.8 63.2 C 58.2 63.5 60.4 62.0 61.1 59.6 Z" />
              <path d="M 62.9 45.8 C 69.6 44.8 76.4 46.6 78.4 52.8 C 79.0 57.8 75.6 62.6 69.2 63.2 C 65.8 63.5 63.6 62.0 62.9 59.6 Z" />
            </g>

            {/* BICEPS: Anterior upper arm bellies */}
            <g {...muscleProps('biceps')} style={muscleStyle('biceps')}>
              <path d="M 40.2 59.8 C 37.4 62.6 36.2 69.6 36.8 76.6 C 37.4 79.2 40.0 79.8 41.8 77.4 C 43.6 73.8 44.6 67.2 44.0 61.4 C 43.4 59.2 41.6 58.6 40.2 59.8 Z" />
              <path d="M 83.8 59.8 C 86.6 62.6 87.8 69.6 87.2 76.6 C 86.6 79.2 84.0 79.8 82.2 77.4 C 80.4 73.8 79.4 67.2 80.0 61.4 C 80.6 59.2 82.4 58.6 83.8 59.8 Z" />
            </g>

            {/* FOREARMS (Front): Brachioradialis & flexor sweep */}
            <g {...muscleProps('forearms')} style={muscleStyle('forearms')}>
              <path d="M 36.8 80.2 C 34.4 84.2 33.0 91.8 32.8 99.6 C 34.0 100.8 36.6 100.4 37.8 98.4 C 39.6 92.4 41.0 85.4 41.2 80.4 C 40.0 79.0 37.8 79.0 36.8 80.2 Z" />
              <path d="M 87.2 80.2 C 89.6 84.2 91.0 91.8 91.2 99.6 C 90.0 100.8 87.4 100.4 86.2 98.4 C 84.4 92.4 83.0 85.4 82.8 80.4 C 84.0 79.0 86.2 79.0 87.2 80.2 Z" />
            </g>

            {/* ABS: Sculpted 6-pack rectus abdominis column */}
            <g {...muscleProps('abs')} style={muscleStyle('abs')}>
              {/* Upper pair */}
              <path d="M 56.2 64.8 C 58.0 64.2 60.4 64.4 61.1 66.0 L 61.1 71.8 C 60.2 73.0 57.4 73.2 55.8 71.8 C 55.0 69.8 55.2 66.4 56.2 64.8 Z" />
              <path d="M 67.8 64.8 C 66.0 64.2 63.6 64.4 62.9 66.0 L 62.9 71.8 C 63.8 73.0 66.6 73.2 68.2 71.8 C 69.0 69.8 68.8 66.4 67.8 64.8 Z" />
              {/* Mid pair */}
              <path d="M 56.2 74.2 C 58.0 73.6 60.4 73.8 61.1 75.4 L 61.1 81.6 C 60.2 82.8 57.4 83.0 56.0 81.6 C 55.2 79.4 55.4 76.0 56.2 74.2 Z" />
              <path d="M 67.8 74.2 C 66.0 73.6 63.6 73.8 62.9 75.4 L 62.9 81.6 C 63.8 82.8 66.6 83.0 68.0 81.6 C 68.8 79.4 68.6 76.0 67.8 74.2 Z" />
              {/* Lower V-taper pair */}
              <path d="M 56.8 84.0 C 58.4 83.6 60.4 83.8 61.1 85.4 L 61.1 95.4 C 59.8 96.8 58.0 95.4 57.0 92.2 C 56.2 89.2 56.0 86.0 56.8 84.0 Z" />
              <path d="M 67.2 84.0 C 65.6 83.6 63.6 83.8 62.9 85.4 L 62.9 95.4 C 64.2 96.8 66.0 95.4 67.0 92.2 C 67.8 89.2 68.0 86.0 67.2 84.0 Z" />
            </g>

            {/* OBLIQUES: Serratus & external oblique waist sweep */}
            <g {...muscleProps('obliques')} style={muscleStyle('obliques')}>
              <path d="M 45.6 64.0 C 48.8 63.8 52.2 65.4 54.0 68.4 C 54.4 75.8 54.6 84.8 55.4 93.4 C 52.6 92.8 50.0 90.2 48.8 86.2 C 47.0 79.2 45.8 71.2 45.6 64.0 Z" />
              <path d="M 78.4 64.0 C 75.2 63.8 71.8 65.4 70.0 68.4 C 69.6 75.8 69.4 84.8 68.6 93.4 C 71.4 92.8 74.0 90.2 75.2 86.2 C 77.0 79.2 78.2 71.2 78.4 64.0 Z" />
            </g>

            {/* QUADS: Sculpted vastus lateralis, rectus femoris & VMO sweep */}
            <g {...muscleProps('quads')} style={muscleStyle('quads')}>
              <path d="M 47.0 104.2 C 52.0 103.6 57.2 106.6 59.4 112.8 C 60.4 123.6 59.2 136.6 57.2 146.4 C 54.8 148.2 51.4 147.8 49.2 144.8 C 45.4 134.2 44.2 117.4 47.0 104.2 Z" />
              <path d="M 77.0 104.2 C 72.0 103.6 66.8 106.6 64.6 112.8 C 63.6 123.6 64.8 136.6 66.8 146.4 C 69.2 148.2 72.6 147.8 74.8 144.8 C 78.6 134.2 79.8 117.4 77.0 104.2 Z" />
            </g>

            {/* CALVES (Front): Anterior tibialis & lateral calf sweep */}
            <g {...muscleProps('calves')} style={muscleStyle('calves')}>
              <path d="M 48.6 156.2 C 51.4 154.4 55.0 155.2 56.6 158.6 C 57.6 166.4 56.8 178.0 55.2 188.6 C 54.0 190.2 52.0 190.2 50.8 188.2 C 48.6 178.4 46.8 165.8 48.6 156.2 Z" />
              <path d="M 75.4 156.2 C 72.6 154.4 69.0 155.2 67.4 158.6 C 66.4 166.4 67.2 178.0 68.8 188.6 C 70.0 190.2 72.0 190.2 73.2 188.2 C 75.4 178.4 77.2 165.8 75.4 156.2 Z" />
            </g>

            {/* Subtle 3D directional studio highlight across the entire front figure */}
            <path d={FRONT_SILHOUETTE} fill={`url(#${sheenGradId})`} pointerEvents="none" />
          </g>

          {/* Outer contour + crisp anatomical landmark lines */}
          <path d={FRONT_SILHOUETTE} fill="none" stroke={rimStroke} strokeWidth="0.95" strokeLinejoin="round" pointerEvents="none" />
          <g fill="none" stroke={reliefStroke} strokeWidth="0.8" strokeLinecap="round" pointerEvents="none">
            {/* Collarbones */}
            <path d={`M ${FRONT_CX - 12.6} 43.0 Q ${FRONT_CX - 5.5} 44.6 ${FRONT_CX} 43.4 Q ${FRONT_CX + 5.5} 44.6 ${FRONT_CX + 12.6} 43.0`} />
            {/* Sternum line */}
            <line x1={FRONT_CX} y1="45.8" x2={FRONT_CX} y2="62.2" />
            {/* Quad rectus femoris central definition */}
            <path d="M 52.2 114.0 Q 53.0 128.0 52.8 141.0" opacity="0.55" />
            <path d="M 71.8 114.0 Q 71.0 128.0 71.2 141.0" opacity="0.55" />
            {/* Patella / knee arcs */}
            <path d={`M ${FRONT_CX - 11.4} 150.6 Q ${FRONT_CX - 8.8} 152.8 ${FRONT_CX - 6.2} 150.6`} />
            <path d={`M ${FRONT_CX + 6.2} 150.6 Q ${FRONT_CX + 8.8} 152.8 ${FRONT_CX + 11.4} 150.6`} />
          </g>
        </g>

        {/* ── BACK ANATOMICAL FIGURE ───────────────────────────────────────── */}
        <g>
          <path d={BACK_SILHOUETTE} fill={`url(#${bodyGradId})`} />

          <g clipPath={`url(#${backClipId})`}>
            {/* UPPER BACK & TRAPS: Diamond trapezius + rhomboids */}
            <g {...muscleProps('upper_back')} style={muscleStyle('upper_back')}>
              <path d="M 178 36.2 C 173.0 38.6 166.8 41.2 164.0 44.4 C 164.8 51.6 167.8 59.6 172.2 66.2 C 174.6 69.8 176.6 72.0 178 72.8 C 179.4 72.0 181.4 69.8 183.8 66.2 C 188.2 59.6 191.2 51.6 192.0 44.4 C 189.2 41.2 183.0 38.6 178 36.2 Z" />
            </g>

            {/* REAR DELTS: Posterior deltoid caps */}
            <g {...muscleProps('rear_delts')} style={muscleStyle('rear_delts')}>
              <path d="M 162.4 42.4 C 156.8 43.2 153.4 47.6 153.2 54.4 C 153.4 57.6 155.6 59.6 158.0 58.6 C 160.2 57.0 161.8 52.6 162.6 47.4 Z" />
              <path d="M 193.6 42.4 C 199.2 43.2 202.6 47.6 202.8 54.4 C 202.6 57.6 200.4 59.6 198.0 58.6 C 195.8 57.0 194.2 52.6 193.4 47.4 Z" />
            </g>

            {/* TRICEPS: Horseshoe posterior upper arms */}
            <g {...muscleProps('triceps')} style={muscleStyle('triceps')}>
              <path d="M 155.8 58.8 C 153.2 61.8 152.2 69.4 152.8 76.8 C 153.4 79.4 156.0 80.0 157.8 77.6 C 159.6 74.0 160.8 66.8 160.2 60.8 C 159.6 58.6 157.4 57.6 155.8 58.8 Z" />
              <path d="M 200.2 58.8 C 202.8 61.8 203.8 69.4 203.2 76.8 C 202.6 79.4 200.0 80.0 198.2 77.6 C 196.4 74.0 195.2 66.8 195.8 60.8 C 196.4 58.6 198.6 57.6 200.2 58.8 Z" />
            </g>

            {/* FOREARMS (Back): Posterior extensors */}
            <g {...muscleProps('forearms')} style={muscleStyle('forearms')}>
              <path d="M 152.8 80.2 C 150.4 84.2 149.0 91.8 148.8 99.6 C 150.0 100.8 152.6 100.4 153.8 98.4 C 155.6 92.4 157.0 85.4 157.2 80.4 C 156.0 79.0 153.8 79.0 152.8 80.2 Z" />
              <path d="M 203.2 80.2 C 205.6 84.2 207.0 91.8 207.2 99.6 C 206.0 100.8 203.4 100.4 202.2 98.4 C 200.4 92.4 199.0 85.4 198.8 80.4 C 200.0 79.0 202.2 79.0 203.2 80.2 Z" />
            </g>

            {/* LATS: Broad V-taper latissimus dorsi wings */}
            <g {...muscleProps('lats')} style={muscleStyle('lats')}>
              <path d="M 161.0 58.6 C 160.2 65.4 162.2 74.6 165.0 83.2 C 167.6 86.2 171.2 87.0 173.8 84.8 C 174.6 78.8 173.2 71.0 169.6 64.6 C 166.8 60.2 163.6 58.0 161.0 58.6 Z" />
              <path d="M 195.0 58.6 C 195.8 65.4 193.8 74.6 191.0 83.2 C 188.4 86.2 184.8 87.0 182.2 84.8 C 181.4 78.8 182.8 71.0 186.4 64.6 C 189.2 60.2 192.4 58.0 195.0 58.6 Z" />
            </g>

            {/* LOWER BACK: Lumbar erector spinae columns */}
            <g {...muscleProps('lower_back')} style={muscleStyle('lower_back')}>
              <path d="M 171.4 84.8 C 173.8 83.8 176.4 84.8 176.8 87.4 L 176.8 98.4 C 174.0 99.2 170.2 98.6 168.4 96.4 C 168.4 92.0 169.4 87.4 171.4 84.8 Z" />
              <path d="M 184.6 84.8 C 182.2 83.8 179.6 84.8 179.2 87.4 L 179.2 98.4 C 182.0 99.2 185.8 98.6 187.6 96.4 C 187.6 92.0 186.6 87.4 184.6 84.8 Z" />
            </g>

            {/* GLUTES: Sculpted gluteus maximus pair */}
            <g {...muscleProps('glutes')} style={muscleStyle('glutes')}>
              <path d="M 164.6 99.8 C 168.8 97.6 174.6 98.6 177.0 102.2 L 177.0 116.8 C 172.8 119.4 166.4 118.8 163.2 114.2 C 162.0 109.0 162.8 103.0 164.6 99.8 Z" />
              <path d="M 191.4 99.8 C 187.2 97.6 181.4 98.6 179.0 102.2 L 179.0 116.8 C 183.2 119.4 189.6 118.8 192.8 114.2 C 194.0 109.0 193.2 103.0 191.4 99.8 Z" />
            </g>

            {/* HAMSTRINGS: Posterior thigh columns */}
            <g {...muscleProps('hamstrings')} style={muscleStyle('hamstrings')}>
              <path d="M 163.4 118.8 C 167.2 120.8 172.6 120.8 175.4 119.2 C 175.4 128.6 174.4 139.0 172.6 146.8 C 170.0 148.6 166.4 148.0 164.4 145.4 C 162.4 137.6 162.2 127.2 163.4 118.8 Z" />
              <path d="M 192.6 118.8 C 188.8 120.8 183.4 120.8 180.6 119.2 C 180.6 128.6 181.6 139.0 183.4 146.8 C 186.0 148.6 189.6 148.0 191.6 145.4 C 193.6 137.6 193.8 127.2 192.6 118.8 Z" />
            </g>

            {/* CALVES (Back): Sculpted gastrocnemius + soleus */}
            <g {...muscleProps('calves')} style={muscleStyle('calves')}>
              <path d="M 164.8 155.8 C 167.6 153.6 171.6 154.0 173.0 158.0 C 174.2 164.4 172.6 174.0 171.2 185.0 C 169.8 187.2 168.0 187.0 166.8 184.6 C 164.8 174.8 163.0 164.2 164.8 155.8 Z" />
              <path d="M 191.2 155.8 C 188.4 153.6 184.4 154.0 183.0 158.0 C 181.8 164.4 183.4 174.0 184.8 185.0 C 186.2 187.2 188.0 187.0 189.2 184.6 C 191.2 174.8 193.0 164.2 191.2 155.8 Z" />
            </g>

            {/* Subtle 3D directional studio highlight across the entire back figure */}
            <path d={BACK_SILHOUETTE} fill={`url(#${sheenGradId})`} pointerEvents="none" />
          </g>

          {/* Outer contour + minimal dorsal landmark lines */}
          <path d={BACK_SILHOUETTE} fill="none" stroke={rimStroke} strokeWidth="0.95" strokeLinejoin="round" pointerEvents="none" />
          <g fill="none" stroke={reliefStroke} strokeWidth="0.8" strokeLinecap="round" pointerEvents="none">
            <line x1={BACK_CX} y1="40.0" x2={BACK_CX} y2="97.0" />
            <path d={`M ${BACK_CX - 11.4} 151.0 Q ${BACK_CX - 8.8} 149.6 ${BACK_CX - 6.2} 151.0`} />
            <path d={`M ${BACK_CX + 6.2} 151.0 Q ${BACK_CX + 8.8} 149.6 ${BACK_CX + 11.4} 151.0`} />
          </g>
        </g>

        {/* ── TENDON CALLOUT RINGS (only rendered when flagged in 14d) ── */}
        {tendonFlags?.shoulder > 0 && (
          <>
            {jointRing(FRONT_CX - 19.6, 49.6, 'Shoulder')}
            {jointRing(FRONT_CX + 19.6, 49.6, 'Shoulder')}
          </>
        )}
        {tendonFlags?.elbow > 0 && (
          <>
            {jointRing(BACK_CX - 23.0, 80.2, 'Elbow')}
            {jointRing(BACK_CX + 23.0, 80.2, 'Elbow')}
          </>
        )}
        {tendonFlags?.wrist > 0 && (
          <>
            {jointRing(FRONT_CX - 26.6, 101.2, 'Wrist')}
            {jointRing(FRONT_CX + 26.6, 101.2, 'Wrist')}
          </>
        )}

        {/* Quiet view captions */}
        <text
          x={FRONT_CX}
          y="216.5"
          textAnchor="middle"
          fill="hsl(var(--muted-foreground))"
          fontSize="10"
          fontWeight="600"
        >
          Front
        </text>
        <text
          x={BACK_CX}
          y="216.5"
          textAnchor="middle"
          fill="hsl(var(--muted-foreground))"
          fontSize="10"
          fontWeight="600"
        >
          Back
        </text>
      </svg>

      {showLegend && (
        <div className="mx-auto mt-2.5 flex max-w-[240px] items-center gap-2">
          <span className="text-[10.5px] font-medium text-muted-foreground">Rested</span>
          <div
            className="h-1.5 flex-1 rounded-full"
            style={{ background: HEAT_LEGEND_GRADIENT }}
            aria-hidden="true"
          />
          <span className="text-[10.5px] font-medium text-muted-foreground">Peak</span>
        </div>
      )}
    </div>
  );
}
