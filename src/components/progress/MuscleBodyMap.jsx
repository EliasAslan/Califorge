import React, { useId } from 'react';
import { CATEGORIES } from '@/lib/programData';

// Sculpted anatomical front + back athletic silhouette heat map.
// Features organic cubic-Bézier musculature, directional studio shading via
// instance-scoped SVG gradients, subtle contour relief lines, interactive
// Push/Pull/Core/Legs plates, and precision joint tendon callout rings.
export default function MuscleBodyMap({
  intensity = { push: 0, pull: 0, legs: 0, core: 0 },
  tendonFlags = { wrist: 0, elbow: 0, shoulder: 0 },
  selectedZone = null,
  onSelectZone = null,
  compact = false,
  className = '',
}) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const interactive = typeof onSelectZone === 'function';

  const bodyGradId = `apex-body-${uid}`;
  const headGradId = `apex-head-${uid}`;
  const shadowGradId = `apex-bm-shd-${uid}`;
  const zoneGradId = (zone) => `apex-zone-${zone}-${uid}`;

  const zoneStyle = (zone) => {
    const val = Math.max(0, Math.min(1, intensity?.[zone] || 0));
    const isDimmed = selectedZone && selectedZone !== zone;
    const isSelected = selectedZone === zone;
    if (val <= 0 && !isSelected) {
      return {
        fill: 'hsl(var(--foreground) / 0.095)',
        opacity: isDimmed ? 0.34 : 1,
        transition: 'opacity 180ms ease, fill 180ms ease',
      };
    }
    const alpha = isSelected ? Math.max(0.8, 0.44 + val * 0.54) : 0.34 + val * 0.62;
    return {
      fill: `url(#${zoneGradId(zone)})`,
      opacity: isDimmed ? 0.2 : alpha,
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
          className: 'cursor-pointer outline-none focus-visible:opacity-100',
        }
      : {}
  );

  const baseStroke = 'hsl(var(--foreground) / 0.17)';
  const contourStroke = 'hsl(var(--foreground) / 0.12)';

  // Cohesive sculpted athletic physique silhouette centered at cx (Front: 56, Back: 164).
  const renderPhysique = (cx, view) => (
    <g>
      {/* Subtle grounded stance shadow */}
      <ellipse cx={cx} cy="190" rx="22" ry="3.2" fill={`url(#${shadowGradId})`} />

      {/* Sculpted head & cranium */}
      <path
        d={`M ${cx} 8.2
            C ${cx + 5.8} 8.2 ${cx + 9.2} 12.6 ${cx + 8.9} 18.8
            C ${cx + 8.6} 23.8 ${cx + 6.4} 28.6 ${cx + 3.4} 30.6
            Q ${cx} 32.1 ${cx - 3.4} 30.6
            C ${cx - 6.4} 28.6 ${cx - 8.6} 23.8 ${cx - 8.9} 18.8
            C ${cx - 9.2} 12.6 ${cx - 5.8} 8.2 ${cx} 8.2 Z`}
        fill={`url(#${headGradId})`}
        stroke={baseStroke}
        strokeWidth="0.95"
        strokeLinejoin="round"
      />

      {/* Unified sculpted torso, arms, and legs contour */}
      <path
        d={`M ${cx - 4.4} 29.8
            C ${cx - 4.6} 34.4 ${cx - 5.8} 36.8 ${cx - 11.5} 38.8
            C ${cx - 17.8} 40.6 ${cx - 22.8} 42.4 ${cx - 24.4} 47.6
            C ${cx - 26.2} 53.2 ${cx - 26.8} 58.6 ${cx - 28.4} 64.6
            C ${cx - 29.6} 69.2 ${cx - 29.8} 72.8 ${cx - 30.8} 76.2
            C ${cx - 32.6} 81.2 ${cx - 33.8} 87.2 ${cx - 34.8} 94.8
            C ${cx - 35.6} 99.6 ${cx - 36.2} 104.2 ${cx - 34.0} 107.6
            C ${cx - 32.2} 109.2 ${cx - 29.8} 108.0 ${cx - 29.0} 104.4
            C ${cx - 28.2} 100.6 ${cx - 28.4} 97.4 ${cx - 27.4} 93.4
            C ${cx - 26.0} 87.6 ${cx - 24.8} 81.8 ${cx - 23.2} 76.2
            C ${cx - 21.8} 71.2 ${cx - 20.6} 65.8 ${cx - 18.6} 60.2
            C ${cx - 17.4} 67.2 ${cx - 15.8} 74.8 ${cx - 13.8} 83.2
            C ${cx - 13.0} 87.6 ${cx - 13.4} 91.6 ${cx - 14.8} 96.6
            C ${cx - 16.8} 104.4 ${cx - 18.2} 113.8 ${cx - 17.6} 123.6
            C ${cx - 17.0} 131.6 ${cx - 15.0} 137.4 ${cx - 14.2} 142.8
            C ${cx - 15.6} 149.4 ${cx - 16.2} 156.6 ${cx - 14.6} 164.6
            C ${cx - 13.2} 171.2 ${cx - 12.2} 176.2 ${cx - 12.0} 181.2
            C ${cx - 13.2} 184.6 ${cx - 14.6} 187.0 ${cx - 13.6} 188.8
            C ${cx - 12.4} 190.2 ${cx - 7.8} 190.2 ${cx - 6.2} 188.6
            C ${cx - 5.2} 187.2 ${cx - 5.8} 184.0 ${cx - 6.6} 180.6
            C ${cx - 6.8} 175.4 ${cx - 5.6} 169.4 ${cx - 4.8} 162.8
            C ${cx - 4.2} 156.4 ${cx - 4.8} 149.8 ${cx - 5.6} 143.0
            C ${cx - 4.8} 136.4 ${cx - 3.6} 128.4 ${cx - 2.6} 118.4
            C ${cx - 1.9} 112.2 ${cx - 1.4} 108.4 ${cx} 107.6
            C ${cx + 1.4} 108.4 ${cx + 1.9} 112.2 ${cx + 2.6} 118.4
            C ${cx + 3.6} 128.4 ${cx + 4.8} 136.4 ${cx + 5.6} 143.0
            C ${cx + 4.8} 149.8 ${cx + 4.2} 156.4 ${cx + 4.8} 162.8
            C ${cx + 5.6} 169.4 ${cx + 6.8} 175.4 ${cx + 6.6} 180.6
            C ${cx + 5.8} 184.0 ${cx + 5.2} 187.2 ${cx + 6.2} 188.6
            C ${cx + 7.8} 190.2 ${cx + 12.4} 190.2 ${cx + 13.6} 188.8
            C ${cx + 14.6} 187.0 ${cx + 13.2} 184.6 ${cx + 12.0} 181.2
            C ${cx + 12.2} 176.2 ${cx + 13.2} 171.2 ${cx + 14.6} 164.6
            C ${cx + 16.2} 156.6 ${cx + 15.6} 149.4 ${cx + 14.2} 142.8
            C ${cx + 15.0} 137.4 ${cx + 17.0} 131.6 ${cx + 17.6} 123.6
            C ${cx + 18.2} 113.8 ${cx + 16.8} 104.4 ${cx + 14.8} 96.6
            C ${cx + 13.4} 91.6 ${cx + 13.0} 87.6 ${cx + 13.8} 83.2
            C ${cx + 15.8} 74.8 ${cx + 17.4} 67.2 ${cx + 18.6} 60.2
            C ${cx + 20.6} 65.8 ${cx + 21.8} 71.2 ${cx + 23.2} 76.2
            C ${cx + 24.8} 81.8 ${cx + 26.0} 87.6 ${cx + 27.4} 93.4
            C ${cx + 28.4} 97.4 ${cx + 28.2} 100.6 ${cx + 29.0} 104.4
            C ${cx + 29.8} 108.0 ${cx + 32.2} 109.2 ${cx + 34.0} 107.6
            C ${cx + 36.2} 104.2 ${cx + 35.6} 99.6 ${cx + 34.8} 94.8
            C ${cx + 33.8} 87.2 ${cx + 32.6} 81.2 ${cx + 30.8} 76.2
            C ${cx + 29.8} 72.8 ${cx + 29.6} 69.2 ${cx + 28.4} 64.6
            C ${cx + 26.8} 58.6 ${cx + 26.2} 53.2 ${cx + 24.4} 47.6
            C ${cx + 22.8} 42.4 ${cx + 17.8} 40.6 ${cx + 11.5} 38.8
            C ${cx + 5.8} 36.8 ${cx + 4.6} 34.4 ${cx + 4.4} 29.8 Z`}
        fill={`url(#${bodyGradId})`}
        stroke={baseStroke}
        strokeWidth="0.95"
        strokeLinejoin="round"
      />

      {/* Delicate anatomical relief lines (always subtle, visible even at zero volume) */}
      <g fill="none" stroke={contourStroke} strokeWidth="0.85" strokeLinecap="round">
        {view === 'front' ? (
          <>
            {/* Clavicles & sternum line */}
            <path d={`M ${cx - 13} 42.2 Q ${cx - 5.5} 43.8 ${cx} 42.6 Q ${cx + 5.5} 43.8 ${cx + 13} 42.2`} />
            <line x1={cx} y1="45.5" x2={cx} y2="62.5" />
            {/* Kneecap contour hints */}
            <path d={`M ${cx - 12.2} 142.8 Q ${cx - 9.4} 145.0 ${cx - 6.8} 142.8`} />
            <path d={`M ${cx + 6.8} 142.8 Q ${cx + 9.4} 145.0 ${cx + 12.2} 142.8`} />
          </>
        ) : (
          <>
            {/* Central spine furrow */}
            <line x1={cx} y1="39.5" x2={cx} y2="95.5" />
            {/* Subtle knee crease hints */}
            <path d={`M ${cx - 12.4} 143.2 Q ${cx - 9.4} 142.0 ${cx - 6.6} 143.2`} />
            <path d={`M ${cx + 6.6} 143.2 Q ${cx + 9.4} 142.0 ${cx + 12.4} 143.2`} />
          </>
        )}
      </g>
    </g>
  );

  const jointRing = (x, y, label) => (
    <g key={`${label}-${x}-${y}`} aria-label={`${label} tendon signal`}>
      <circle cx={x} cy={y} r="6.2" fill="color-mix(in srgb, var(--grade-caution) 22%, transparent)" />
      <circle cx={x} cy={y} r="4.2" fill="none" stroke="var(--grade-caution)" strokeWidth="1.5" />
      <circle cx={x} cy={y} r="1.5" fill="var(--grade-caution)" />
    </g>
  );

  const zones = ['push', 'pull', 'core', 'legs'];

  return (
    <svg
      viewBox="0 0 220 206"
      className={`block select-none ${compact ? 'h-full w-full' : 'mx-auto w-full max-w-[260px]'} ${className}`}
      role="img"
      aria-label="Anatomical muscle load body map, front and back views"
    >
      <defs>
        {/* Subtle studio directional lighting across base silhouettes */}
        <linearGradient id={bodyGradId} x1="0%" y1="4%" x2="100%" y2="96%">
          <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.125" />
          <stop offset="48%" stopColor="hsl(var(--foreground))" stopOpacity="0.08" />
          <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0.048" />
        </linearGradient>
        <linearGradient id={headGradId} x1="20%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.135" />
          <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0.065" />
        </linearGradient>
        <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="hsl(var(--foreground))" stopOpacity="0.16" />
          <stop offset="70%" stopColor="hsl(var(--foreground))" stopOpacity="0.06" />
          <stop offset="100%" stopColor="hsl(var(--foreground))" stopOpacity="0" />
        </radialGradient>
        {/* Sculpted tonal gradients per muscle category */}
        {zones.map((z) => {
          const baseColor = CATEGORIES[z]?.color || 'var(--brand)';
          return (
            <linearGradient key={z} id={zoneGradId(z)} x1="15%" y1="0%" x2="85%" y2="100%">
              <stop offset="0%" stopColor={`color-mix(in srgb, ${baseColor} 88%, #ffffff 12%)`} />
              <stop offset="52%" stopColor={baseColor} />
              <stop offset="100%" stopColor={`color-mix(in srgb, ${baseColor} 78%, hsl(var(--background)) 22%)`} />
            </linearGradient>
          );
        })}
      </defs>

      {/* Sculpted Front & Back base silhouettes */}
      {renderPhysique(56, 'front')}
      {renderPhysique(164, 'back')}

      {/* ── PUSH ZONE (Front pectorals, anterior deltoids + back triceps) ── */}
      <g {...zoneProps('push', 'Push')} style={zoneStyle('push')}>
        {/* Front left & right pectoralis major */}
        <path d="M 55.0 46.2 C 48.2 45.4 41.2 47.4 39.6 52.8 C 38.8 57.6 42.2 62.6 48.4 63.4 C 51.8 63.8 54.4 62.2 55.0 59.8 Z" />
        <path d="M 57.0 46.2 C 63.8 45.4 70.8 47.4 72.4 52.8 C 73.2 57.6 69.8 62.6 63.6 63.4 C 60.2 63.8 57.6 62.2 57.0 59.8 Z" />
        {/* Front sculpted teardrop anterior deltoid caps */}
        <path d="M 39.2 44.2 C 35.0 44.4 32.0 47.6 31.4 52.6 C 31.0 56.2 33.4 59.0 35.8 57.8 C 38.0 56.6 39.8 52.6 40.4 48.4 C 40.8 45.8 40.2 44.2 39.2 44.2 Z" />
        <path d="M 72.8 44.2 C 77.0 44.4 80.0 47.6 80.6 52.6 C 81.0 56.2 78.6 59.0 76.2 57.8 C 74.0 56.6 72.2 52.6 71.6 48.4 C 71.2 45.8 71.8 44.2 72.8 44.2 Z" />
        {/* Back sculpted triceps */}
        <path d="M 140.4 55.8 C 137.4 58.0 134.8 64.2 134.4 71.2 C 134.2 74.2 136.4 75.8 138.8 74.0 C 141.2 71.6 143.4 64.8 144.2 58.6 C 144.4 56.4 142.2 54.8 140.4 55.8 Z" />
        <path d="M 187.6 55.8 C 190.6 58.0 193.2 64.2 193.6 71.2 C 193.8 74.2 191.6 75.8 189.2 74.0 C 186.8 71.6 184.6 64.8 183.8 58.6 C 183.6 56.4 185.8 54.8 187.6 55.8 Z" />
      </g>

      {/* ── PULL ZONE (Front biceps + back traps, rear delts, fan-shaped lats) ── */}
      <g {...zoneProps('pull', 'Pull')} style={zoneStyle('pull')}>
        {/* Front sculpted biceps */}
        <path d="M 33.4 57.8 C 30.8 60.4 28.8 66.8 29.4 72.4 C 29.8 74.8 32.4 75.4 34.4 73.2 C 36.8 70.0 38.0 64.2 37.8 59.4 C 37.6 57.2 35.2 56.6 33.4 57.8 Z" />
        <path d="M 78.6 57.8 C 81.2 60.4 83.2 66.8 82.6 72.4 C 82.2 74.8 79.6 75.4 77.6 73.2 C 75.2 70.0 74.0 64.2 74.2 59.4 C 74.4 57.2 76.8 56.6 78.6 57.8 Z" />
        {/* Back sculpted diamond trapezius & rhomboids */}
        <path d="M 164 38.2 C 159.4 40.2 153.8 42.2 151.0 44.6 C 151.8 50.8 154.4 58.6 158.6 64.8 C 161.0 68.4 162.8 70.8 164 71.4 C 165.2 70.8 167.0 68.4 169.4 64.8 C 173.6 58.6 176.2 50.8 177.0 44.6 C 174.2 42.2 168.6 40.2 164 38.2 Z" />
        {/* Back sculpted posterior deltoid caps */}
        <path d="M 147.2 44.2 C 143.0 44.4 140.0 47.6 139.4 52.4 C 139.2 55.8 141.6 58.2 144.0 57.0 C 146.4 55.6 148.2 51.8 148.6 48.0 C 148.8 45.6 148.2 44.2 147.2 44.2 Z" />
        <path d="M 180.8 44.2 C 185.0 44.4 188.0 47.6 188.6 52.4 C 188.8 55.8 186.4 58.2 184.0 57.0 C 181.6 55.6 179.8 51.8 179.4 48.0 C 179.2 45.6 179.8 44.2 180.8 44.2 Z" />
        {/* Back fan-shaped latissimus dorsi wings */}
        <path d="M 146.6 57.2 C 145.4 63.4 147.4 72.8 150.4 81.4 C 153.0 84.4 156.8 85.4 159.4 83.4 C 160.2 77.6 158.8 69.8 155.4 63.4 C 152.6 59.0 149.2 56.6 146.6 57.2 Z" />
        <path d="M 181.4 57.2 C 182.6 63.4 180.6 72.8 177.6 81.4 C 175.0 84.4 171.2 85.4 168.6 83.4 C 167.8 77.6 169.2 69.8 172.6 63.4 C 175.4 59.0 178.8 56.6 181.4 57.2 Z" />
      </g>

      {/* ── CORE ZONE (Front contoured abs & obliques + back lumbar erectors) ── */}
      <g {...zoneProps('core', 'Core')} style={zoneStyle('core')}>
        {/* Sculpted upper rectus abdominis */}
        <path d="M 50.2 65.4 C 52.0 64.6 54.4 65.0 55.1 66.6 L 55.1 71.8 C 54.2 73.2 51.4 73.4 49.8 72.0 C 49.0 70.0 49.0 66.8 50.2 65.4 Z" />
        <path d="M 61.8 65.4 C 60.0 64.6 57.6 65.0 56.9 66.6 L 56.9 71.8 C 57.8 73.2 60.6 73.4 62.2 72.0 C 63.0 70.0 63.0 66.8 61.8 65.4 Z" />
        {/* Sculpted mid rectus abdominis */}
        <path d="M 50.2 74.6 C 52.0 74.0 54.4 74.4 55.1 75.8 L 55.1 81.4 C 54.2 82.8 51.6 83.0 50.2 81.6 C 49.4 79.4 49.4 76.2 50.2 74.6 Z" />
        <path d="M 61.8 74.6 C 60.0 74.0 57.6 74.4 56.9 75.8 L 56.9 81.4 C 57.8 82.8 60.4 83.0 61.8 81.6 C 62.6 79.4 62.6 76.2 61.8 74.6 Z" />
        {/* Sculpted lower rectus abdominis taper */}
        <path d="M 50.8 84.0 C 52.4 83.6 54.5 84.0 55.1 85.4 L 55.1 93.4 C 53.8 94.4 52.0 93.2 51.2 90.6 C 50.4 88.2 50.2 85.4 50.8 84.0 Z" />
        <path d="M 61.2 84.0 C 59.6 83.6 57.5 84.0 56.9 85.4 L 56.9 93.4 C 58.2 94.4 60.0 93.2 60.8 90.6 C 61.6 88.2 61.8 85.4 61.2 84.0 Z" />
        {/* Sweeping sculpted external obliques */}
        <path d="M 40.6 64.4 C 43.2 64.2 46.2 65.6 47.6 68.4 C 48.2 75.4 48.4 83.8 49.2 91.6 C 46.8 91.2 44.4 88.8 43.4 85.2 C 41.6 78.8 40.4 71.2 40.6 64.4 Z" />
        <path d="M 71.4 64.4 C 68.8 64.2 65.8 65.6 64.4 68.4 C 63.8 75.4 63.6 83.8 62.8 91.6 C 65.2 91.2 67.6 88.8 68.6 85.2 C 70.4 78.8 71.6 71.2 71.4 64.4 Z" />
        {/* Back sculpted lumbar erectors */}
        <path d="M 157.8 82.8 C 160.0 81.8 162.4 82.8 162.8 85.2 L 162.8 96.4 C 160.2 97.4 156.6 96.8 154.6 94.6 C 154.6 90.2 155.8 85.4 157.8 82.8 Z" />
        <path d="M 170.2 82.8 C 168.0 81.8 165.6 82.8 165.2 85.2 L 165.2 96.4 C 167.8 97.4 171.4 96.8 173.4 94.6 C 173.4 90.2 172.2 85.4 170.2 82.8 Z" />
      </g>

      {/* ── LEGS ZONE (Front sweeping quads & calves + back glutes, hamstrings & calves) ── */}
      <g {...zoneProps('legs', 'Legs')} style={zoneStyle('legs')}>
        {/* Front sculpted quadriceps (vastus lateralis sweep + medial teardrop) */}
        <path d="M 43.2 104.2 C 47.4 103.8 51.8 106.2 53.6 111.2 C 54.4 119.8 53.4 130.6 51.6 138.8 C 49.4 140.4 45.6 140.0 43.4 137.4 C 40.4 128.4 39.6 114.6 43.2 104.2 Z" />
        <path d="M 68.8 104.2 C 64.6 103.8 60.2 106.2 58.4 111.2 C 57.6 119.8 58.6 130.6 60.4 138.8 C 62.6 140.4 66.4 140.0 68.6 137.4 C 71.6 128.4 72.4 114.6 68.8 104.2 Z" />
        {/* Front contoured lower legs / anterior tibialis & calf */}
        <path d="M 43.4 148.2 C 45.8 146.4 49.2 147.2 50.6 150.2 C 51.6 156.8 50.8 166.8 49.4 176.8 C 48.2 178.4 46.2 178.2 45.2 176.4 C 43.2 167.2 41.6 156.2 43.4 148.2 Z" />
        <path d="M 68.6 148.2 C 66.2 146.4 62.8 147.2 61.4 150.2 C 60.4 156.8 61.2 166.8 62.6 176.8 C 63.8 178.4 65.8 178.2 66.8 176.4 C 68.8 167.2 70.4 156.2 68.6 148.2 Z" />
        {/* Back sculpted gluteus maximus pair */}
        <path d="M 151.6 97.6 C 155.4 95.4 160.8 96.4 163.0 99.8 L 163.0 114.6 C 159.2 117.4 152.6 116.8 149.4 112.4 C 148.2 107.2 149.0 100.8 151.6 97.6 Z" />
        <path d="M 176.4 97.6 C 172.6 95.4 167.2 96.4 165.0 99.8 L 165.0 114.6 C 168.8 117.4 175.4 116.8 178.6 112.4 C 179.8 107.2 179.0 100.8 176.4 97.6 Z" />
        {/* Back sculpted hamstrings */}
        <path d="M 149.8 116.2 C 153.4 118.2 158.6 118.2 161.6 116.8 C 161.6 124.8 160.8 133.6 159.2 139.8 C 156.6 141.4 152.6 140.8 150.6 138.4 C 148.8 131.6 148.6 123.2 149.8 116.2 Z" />
        <path d="M 178.2 116.2 C 174.6 118.2 169.4 118.2 166.4 116.8 C 166.4 124.8 167.2 133.6 168.8 139.8 C 171.4 141.4 175.4 140.8 177.4 138.4 C 179.2 131.6 179.4 123.2 178.2 116.2 Z" />
        {/* Back sculpted twin-head gastrocnemius calves */}
        <path d="M 150.8 148.0 C 153.6 145.6 157.8 146.0 159.4 149.6 C 160.4 155.4 159.0 163.2 157.4 173.4 C 156.2 175.6 154.0 175.4 153.0 173.0 C 151.0 164.2 148.8 155.4 150.8 148.0 Z" />
        <path d="M 177.2 148.0 C 174.4 145.6 170.2 146.0 168.6 149.6 C 167.6 155.4 169.0 163.2 170.6 173.4 C 171.8 175.6 174.0 175.4 175.0 173.0 C 177.0 164.2 179.2 155.4 177.2 148.0 Z" />
      </g>

      {/* ── TENDON CALLOUT RINGS (only rendered when flagged in 14d) ── */}
      {tendonFlags?.shoulder > 0 && (
        <>
          {jointRing(36, 48, 'Shoulder')}
          {jointRing(76, 48, 'Shoulder')}
        </>
      )}
      {tendonFlags?.elbow > 0 && (
        <>
          {jointRing(135, 76, 'Elbow')}
          {jointRing(193, 76, 'Elbow')}
        </>
      )}
      {tendonFlags?.wrist > 0 && (
        <>
          {jointRing(23.5, 98, 'Wrist')}
          {jointRing(88.5, 98, 'Wrist')}
        </>
      )}

      {/* Clean unboxed view captions */}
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
