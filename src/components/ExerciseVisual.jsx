import React, { createContext, useContext, useEffect, useId, useMemo, useState } from 'react';

// APEX Sculpted Athletic Silhouette System
// ─────────────────────────────────────────────────────────────────────────────
// Sculpted anatomical silhouettes built from organic cubic-Bézier limb and
// torso profiles (deltoid cap, bicep/forearm taper, chest-to-waist V-taper,
// quad/hamstring sweep, high gastrocnemius calf belly -> Achilles), subtle
// top-left directional tonal shading via per-instance SVG gradients, unified
// far-limb depth separation (zero overlapping joint dots), and grounded
// architectural apparatus + floor planes.
//
// Color-harmonized to APEX's live CSS category variables (--c-push .. --c-prehab)
// so every figure adapts automatically across dark and light themes with zero glow.

export const CATEGORY_COLORS = {
  push: 'hsl(var(--c-push, 58 75% 80%))',
  pull: 'hsl(var(--c-pull, 202 55% 82%))',
  legs: 'hsl(var(--c-legs, 140 33% 83%))',
  core: 'hsl(var(--c-core, 262 46% 85%))',
  skill: 'hsl(var(--c-skill, 168 33% 89%))',
  prehab: 'hsl(var(--c-prehab, 329 76% 89%))',
};

const FAR = 0.42;

const f = (n) => Math.round(n * 10) / 10;

const FigureShadingContext = createContext({
  nearFill: null,
  farFill: null,
  rimStroke: 'none',
  highlightStroke: 'none',
  shadowGradId: null,
  isMonochrome: true,
});

// Exact external bitangent capsule-trapezoid (used for slender hands, pointed toes, neck).
function taperedPath(p1, p2, r1, r2) {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy);

  if (d < 0.05 || d <= Math.abs(r1 - r2) + 0.05) {
    const cx = r1 >= r2 ? x1 : x2;
    const cy = r1 >= r2 ? y1 : y2;
    const r = Math.max(r1, r2);
    return `M ${f(cx - r)} ${f(cy)} A ${f(r)} ${f(r)} 0 1 1 ${f(cx + r)} ${f(cy)} A ${f(r)} ${f(r)} 0 1 1 ${f(cx - r)} ${f(cy)} Z`;
  }

  const theta = Math.atan2(dy, dx);
  const ratio = Math.max(-0.998, Math.min(0.998, (r1 - r2) / d));
  const alpha = Math.acos(ratio);

  const a1x = x1 + r1 * Math.cos(theta + alpha);
  const a1y = y1 + r1 * Math.sin(theta + alpha);
  const b1x = x1 + r1 * Math.cos(theta - alpha);
  const b1y = y1 + r1 * Math.sin(theta - alpha);
  const a2x = x2 + r2 * Math.cos(theta + alpha);
  const a2y = y2 + r2 * Math.sin(theta + alpha);
  const b2x = x2 + r2 * Math.cos(theta - alpha);
  const b2y = y2 + r2 * Math.sin(theta - alpha);

  const la1 = r1 > r2 ? 1 : 0;
  const la2 = r2 > r1 ? 1 : 0;

  return `M ${f(a1x)} ${f(a1y)} A ${f(r1)} ${f(r1)} 0 ${la1} 1 ${f(b1x)} ${f(b1y)} L ${f(b2x)} ${f(b2y)} A ${f(r2)} ${f(r2)} 0 ${la2} 1 ${f(a2x)} ${f(a2y)} Z`;
}

// Anatomically sculpted cubic-Bézier limb / torso segment between two joint circles.
// Preserves exact joint centers and tangent end-caps while adding natural muscle belly
// fullness near the proximal joint and an athletic taper approaching the distal joint.
function sculptedPath(
  p1,
  p2,
  r1,
  r2,
  { bellyT = 0.32, swell = 1.0, taperT = 0.78, pinch = 0.35 } = {},
) {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy);

  if (d < 0.05 || d <= Math.abs(r1 - r2) + 0.05) {
    return taperedPath(p1, p2, r1, r2);
  }

  // Scale organic contour smoothly down on very short / foreshortened segments so curves never kink.
  const contourScale = Math.min(1, Math.max(0, (d - Math.abs(r1 - r2) - 2) / 22));
  if (contourScale < 0.15) {
    return taperedPath(p1, p2, r1, r2);
  }

  const theta = Math.atan2(dy, dx);
  const ratio = Math.max(-0.998, Math.min(0.998, (r1 - r2) / d));
  const alpha = Math.acos(ratio);

  const a1x = x1 + r1 * Math.cos(theta + alpha);
  const a1y = y1 + r1 * Math.sin(theta + alpha);
  const b1x = x1 + r1 * Math.cos(theta - alpha);
  const b1y = y1 + r1 * Math.sin(theta - alpha);
  const a2x = x2 + r2 * Math.cos(theta + alpha);
  const a2y = y2 + r2 * Math.sin(theta + alpha);
  const b2x = x2 + r2 * Math.cos(theta - alpha);
  const b2y = y2 + r2 * Math.sin(theta - alpha);

  // Unit perpendicular normal: +n points outward on side A (theta + alpha), -n on side B (theta - alpha).
  const nx = -dy / d;
  const ny = dx / d;

  const outSwell = swell * contourScale;
  const inPinch = pinch * contourScale;

  // Side B: b1 -> b2 (outward along -n)
  const cb1x = b1x + (b2x - b1x) * bellyT - nx * outSwell;
  const cb1y = b1y + (b2y - b1y) * bellyT - ny * outSwell;
  const cb2x = b1x + (b2x - b1x) * taperT + nx * inPinch;
  const cb2y = b1y + (b2y - b1y) * taperT + ny * inPinch;

  // Side A: a2 -> a1 (outward along +n)
  const ca1x = a1x + (a2x - a1x) * taperT - nx * inPinch;
  const ca1y = a1y + (a2y - a1y) * taperT - ny * inPinch;
  const ca2x = a1x + (a2x - a1x) * bellyT + nx * outSwell;
  const ca2y = a1y + (a2y - a1y) * bellyT + ny * outSwell;

  const la1 = r1 > r2 ? 1 : 0;
  const la2 = r2 > r1 ? 1 : 0;

  return [
    `M ${f(a1x)} ${f(a1y)}`,
    `A ${f(r1)} ${f(r1)} 0 ${la1} 1 ${f(b1x)} ${f(b1y)}`,
    `C ${f(cb1x)} ${f(cb1y)} ${f(cb2x)} ${f(cb2y)} ${f(b2x)} ${f(b2y)}`,
    `A ${f(r2)} ${f(r2)} 0 ${la2} 1 ${f(a2x)} ${f(a2y)}`,
    `C ${f(ca1x)} ${f(ca1y)} ${f(ca2x)} ${f(ca2y)} ${f(a1x)} ${f(a1y)}`,
    'Z',
  ].join(' ');
}

function Figure({ children, themeColor = 'currentColor', className = '' }) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const isMonochrome = !themeColor || themeColor === 'currentColor';

  const nearGradId = `apex-near-${uid}`;
  const farGradId = `apex-far-${uid}`;
  const shadowGradId = `apex-shd-${uid}`;

  const ctx = useMemo(
    () => ({
      nearFill: isMonochrome ? 'currentColor' : `url(#${nearGradId})`,
      farFill: isMonochrome ? 'currentColor' : `url(#${farGradId})`,
      rimStroke: isMonochrome ? 'none' : 'hsl(var(--background) / 0.28)',
      highlightStroke: isMonochrome ? 'none' : 'hsl(0 0% 100% / 0.14)',
      shadowGradId,
      isMonochrome,
    }),
    [isMonochrome, nearGradId, farGradId, shadowGradId],
  );

  return (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`h-full w-full select-none ${className}`}
      style={{ color: 'currentColor' }}
    >
      <defs>
        {!isMonochrome && (
          <>
            {/* Cohesive directional studio lighting across the 200x200 stage */}
            <linearGradient id={nearGradId} x1="34" y1="22" x2="168" y2="178" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={`color-mix(in srgb, ${themeColor} 88%, #ffffff 12%)`} />
              <stop offset="48%" stopColor={themeColor} />
              <stop offset="100%" stopColor={`color-mix(in srgb, ${themeColor} 76%, hsl(var(--background)) 24%)`} />
            </linearGradient>
            {/* Recessed tonal depth for far limbs (opaque blend eliminates knee/elbow overlap blobs) */}
            <linearGradient id={farGradId} x1="34" y1="22" x2="168" y2="178" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={`color-mix(in srgb, ${themeColor} 48%, hsl(var(--card)) 52%)`} />
              <stop offset="100%" stopColor={`color-mix(in srgb, ${themeColor} 32%, hsl(var(--card)) 68%)`} />
            </linearGradient>
          </>
        )}
        <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
          <stop offset="68%" stopColor="currentColor" stopOpacity="0.09" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <FigureShadingContext.Provider value={ctx}>
        {children}
      </FigureShadingContext.Provider>
    </svg>
  );
}

// ── Anatomical Silhouette Primitives ─────────────────────────────────────────

const Head = ({ cx, cy, r = 8.8, c, neck }) => {
  const shading = useContext(FigureShadingContext);
  const fill = shading.nearFill || c;
  const showRim = !shading.isMonochrome;
  const angle = neck ? (Math.atan2(neck[1] - cy, neck[0] - cx) * 180) / Math.PI - 90 : 0;
  const neckD = neck
    ? sculptedPath([cx, cy], neck, 2.9, 4.0, {
        bellyT: 0.45,
        swell: -0.25,
        taperT: 0.82,
        pinch: -0.35,
      })
    : null;
  const rx = f(r * 0.94);
  const ry = f(r * 1.04);
  const rot = neck ? `rotate(${f(angle)} ${f(cx)} ${f(cy)})` : undefined;
  return (
    <g>
      {showRim && (
        <g fill="none" stroke={shading.rimStroke} strokeWidth={1.6} strokeLinejoin="round">
          {neckD && <path d={neckD} />}
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={rot} />
        </g>
      )}
      <g fill={fill}>
        {neckD && <path d={neckD} />}
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} transform={rot} />
      </g>
    </g>
  );
};

// Sculpted side-profile athletic torso: broad chest/lat fullness tapering cleanly to waist/pelvis.
const SideTorso = ({ shoulder, hip, chest = 6.8, waist = 4.9, c }) => {
  const shading = useContext(FigureShadingContext);
  const fill = shading.nearFill || c;
  return (
    <path
      d={sculptedPath(shoulder, hip, chest + 0.35, waist, {
        bellyT: 0.26,
        swell: 1.25,
        taperT: 0.74,
        pinch: 0.6,
      })}
      fill={fill}
      stroke={shading.rimStroke}
      strokeWidth={shading.isMonochrome ? 0 : 0.8}
      style={{ paintOrder: 'stroke fill' }}
    />
  );
};

// Sculpted symmetrical front/back gymnastic V-taper torso with deltoid-shoulder slope.
// Supports both upright (shW > hipW) and inverted poses (e.g. freestanding HSPU where hipW > shW).
const FrontTorso = ({ cx = 100, topY, botY, shW = 16.5, hipW = 9.5, c }) => {
  const shading = useContext(FigureShadingContext);
  const fill = shading.nearFill || c;
  const h = botY - topY;
  const inverted = hipW > shW;
  const xTL = cx - shW;
  const xTR = cx + shW;
  const xBL = cx - hipW;
  const xBR = cx + hipW;
  const waistW = Math.min(shW, hipW) * 0.88;
  const d = inverted
    ? [
        `M ${f(cx)} ${f(topY - 0.8)}`,
        `Q ${f(xTR + 0.8)} ${f(topY - 0.8)} ${f(xTR + 0.8)} ${f(topY + 4.2)}`,
        `C ${f(cx + waistW + 1.4)} ${f(topY + h * 0.28)} ${f(xBR + 2.2)} ${f(topY + h * 0.64)} ${f(xBR + 1.1)} ${f(botY - h * 0.14)}`,
        `C ${f(xBR - 2.0)} ${f(botY + 0.4)} ${f(cx + hipW * 0.42)} ${f(botY + 1.4)} ${f(cx)} ${f(botY + 1.4)}`,
        `C ${f(cx - hipW * 0.42)} ${f(botY + 1.4)} ${f(xBL + 2.0)} ${f(botY + 0.4)} ${f(xBL - 1.1)} ${f(botY - h * 0.14)}`,
        `C ${f(xBL - 2.2)} ${f(topY + h * 0.64)} ${f(cx - waistW - 1.4)} ${f(topY + h * 0.28)} ${f(xTL - 0.8)} ${f(topY + 4.2)}`,
        `Q ${f(xTL - 0.8)} ${f(topY - 0.8)} ${f(cx)} ${f(topY - 0.8)}`,
        'Z',
      ].join(' ')
    : [
        `M ${f(cx)} ${f(topY - 1.2)}`,
        `C ${f(cx + shW * 0.42)} ${f(topY - 1.2)} ${f(xTR - 2.2)} ${f(topY + 0.4)} ${f(xTR + 1.2)} ${f(topY + h * 0.14)}`,
        `C ${f(xTR + 2.4)} ${f(topY + h * 0.36)} ${f(cx + waistW + 1.6)} ${f(topY + h * 0.74)} ${f(xBR + 0.8)} ${f(botY - 3.6)}`,
        `Q ${f(xBR + 0.9)} ${f(botY + 1.2)} ${f(xBR - 4.2)} ${f(botY + 1.2)}`,
        `L ${f(xBL + 4.2)} ${f(botY + 1.2)}`,
        `Q ${f(xBL - 0.9)} ${f(botY + 1.2)} ${f(xBL - 0.8)} ${f(botY - 3.6)}`,
        `C ${f(cx - waistW - 1.6)} ${f(topY + h * 0.74)} ${f(xTL - 2.4)} ${f(topY + h * 0.36)} ${f(xTL - 1.2)} ${f(topY + h * 0.14)}`,
        `C ${f(xTL + 2.2)} ${f(topY + 0.4)} ${f(cx - shW * 0.42)} ${f(topY - 1.2)} ${f(cx)} ${f(topY - 1.2)}`,
        'Z',
      ].join(' ');
  return (
    <path
      d={d}
      fill={fill}
      stroke={shading.rimStroke}
      strokeWidth={shading.isMonochrome ? 0 : 0.8}
      style={{ paintOrder: 'stroke fill' }}
    />
  );
};

// Curved athletic spine (for hollow body, protracted scapular push-up, reverse crunch).
const CurvedTorso = ({ d, c, w = 12.2 }) => {
  const shading = useContext(FigureShadingContext);
  const stroke = shading.nearFill || c;
  return (
    <g>
      <path d={d} stroke={stroke} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
      {!shading.isMonochrome && (
        <path
          d={d}
          stroke={shading.highlightStroke}
          strokeWidth={f(w * 0.34)}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
};

// Clean anatomical foot & toe-pad topology.
function FootShape({ ankle, knee, c, foot }) {
  if (!foot) return null;
  const [ax, ay] = ankle;
  const mode = foot.mode || 'pointed';
  const dir = foot.dir ?? 1; // 1 = toes right, -1 = toes left

  if (mode === 'flat') {
    // Full planted sole resting strictly flush on floorY.
    const y = foot.floorY ?? ay + 4;
    const heelX = ax - dir * 4.2;
    const toeX = ax + dir * 11.4;
    const instepX = ax + dir * 2.2;
    const topToeY = y - 3.3;
    const d = [
      `M ${f(ax - dir * 2.2)} ${f(ay - 1)}`,
      `L ${f(heelX)} ${f(y - 2.4)}`,
      `Q ${f(heelX - dir * 0.6)} ${f(y)} ${f(heelX + dir * 2.0)} ${f(y)}`,
      `L ${f(toeX - dir * 1.4)} ${f(y)}`,
      `Q ${f(toeX + dir * 1.4)} ${f(y)} ${f(toeX + dir * 0.6)} ${f(topToeY)}`,
      `Q ${f(ax + dir * 6.4)} ${f(topToeY - 0.8)} ${f(instepX)} ${f(ay - 0.6)}`,
      'Z',
    ].join(' ');
    return <path d={d} fill={c} />;
  }

  if (mode === 'toepad') {
    // Elevated heel with crisp arch & forefoot/toe-pad pressed flush onto floorY/edge.
    const y = foot.floorY ?? ay + 7;
    const tx = foot.tx ?? ax + dir * 4.5;
    const padStart = tx - dir * 2.2;
    const padEnd = tx + dir * 6.2;
    const heelX = ax - dir * 3.4;
    const heelY = Math.min(y - 3.5, ay + 2.8);
    const d = [
      `M ${f(ax - dir * 2.2)} ${f(ay - 1)}`,
      `Q ${f(heelX - dir * 0.8)} ${f(heelY + 0.6)} ${f(heelX + dir * 1.4)} ${f(heelY + 2.2)}`,
      `Q ${f((heelX + padStart) / 2)} ${f(y - 1.2)} ${f(padStart)} ${f(y)}`,
      `L ${f(padEnd - dir * 1.2)} ${f(y)}`,
      `Q ${f(padEnd + dir * 1.3)} ${f(y)} ${f(padEnd + dir * 0.5)} ${f(y - 3.0)}`,
      `Q ${f(tx + dir * 1.4)} ${f(y - 3.8)} ${f(ax + dir * 2.4)} ${f(ay - 0.8)}`,
      'Z',
    ].join(' ');
    return <path d={d} fill={c} />;
  }

  if (mode === 'flexed') {
    // Heel anchored on floorY, foot dorsiflexed with toes angled upward (rows, ring curls, chair dips).
    const y = foot.floorY ?? ay + 3.5;
    const toeX = ax + dir * 5.6;
    const toeY = y - 10.2;
    const d = [
      `M ${f(ax - dir * 2.2)} ${f(ay - 1)}`,
      `L ${f(ax - dir * 2.4)} ${f(y - 1.6)}`,
      `Q ${f(ax - dir * 1.2)} ${f(y + 0.4)} ${f(ax + dir * 1.8)} ${f(y - 0.6)}`,
      `L ${f(toeX + dir * 1.6)} ${f(toeY + 1.4)}`,
      `Q ${f(toeX + dir * 0.8)} ${f(toeY - 1.4)} ${f(toeX - dir * 1.4)} ${f(toeY - 0.4)}`,
      `L ${f(ax + dir * 1.8)} ${f(ay - 1.4)}`,
      'Z',
    ].join(' ');
    return <path d={d} fill={c} />;
  }

  if (mode === 'front') {
    // Symmetrical front-facing planted foot on floorY.
    const y = foot.floorY ?? ay + 4;
    const d = [
      `M ${f(ax - 2.6)} ${f(ay - 1)}`,
      `L ${f(ax - 4.4)} ${f(y - 1.8)}`,
      `Q ${f(ax - 4.4)} ${f(y)} ${f(ax - 2.4)} ${f(y)}`,
      `L ${f(ax + 2.4)} ${f(y)}`,
      `Q ${f(ax + 4.4)} ${f(y)} ${f(ax + 4.4)} ${f(y - 1.8)}`,
      `L ${f(ax + 2.6)} ${f(ay - 1)}`,
      'Z',
    ].join(' ');
    return <path d={d} fill={c} />;
  }

  // Default: sleek gymnast pointed toe extending smoothly along the shin axis.
  const [kx, ky] = knee || [ax, ay - 20];
  const vx = ax - kx;
  const vy = ay - ky;
  const len = Math.hypot(vx, vy) || 1;
  const ux = vx / len;
  const uy = vy / len;
  const tip = [ax + ux * 10.5, ay + uy * 10.5];
  return <path d={taperedPath(ankle, tip, 2.3, 0.9)} fill={c} />;
}

// Sculpted articulated leg: quad/hamstring thigh -> knee -> gastrocnemius calf -> Achilles -> foot.
const Leg = ({ hip, knee, ankle, c, far = false, foot = { mode: 'pointed' } }) => {
  const shading = useContext(FigureShadingContext);
  const fill = far ? (shading.farFill || c) : (shading.nearFill || c);
  const useOpacityDepth = far && shading.isMonochrome;
  const showRim = !far && !shading.isMonochrome;
  const thighD = sculptedPath(hip, knee, 5.9, 3.9, { bellyT: 0.34, swell: 1.15, taperT: 0.8, pinch: 0.38 });
  const calfD = sculptedPath(knee, ankle, 3.8, 2.25, { bellyT: 0.28, swell: 1.32, taperT: 0.78, pinch: 0.52 });
  return (
    <g opacity={useOpacityDepth ? FAR : 1}>
      {showRim && (
        <g fill="none" stroke={shading.rimStroke} strokeWidth={1.6} strokeLinejoin="round">
          <path d={thighD} />
          <path d={calfD} />
        </g>
      )}
      <path d={thighD} fill={fill} />
      <path d={calfD} fill={fill} />
      <FootShape ankle={ankle} knee={knee} c={fill} foot={foot} />
    </g>
  );
};

// Clean hand / palm grounding primitive.
function HandShape({ wrist, elbow, c, hand }) {
  if (!hand) return null;
  const [wx, wy] = wrist;
  const mode = hand.mode || 'grip';
  const dir = hand.dir ?? 1;

  if (mode === 'flat') {
    // Flat palm planted flush on floorY (handstands, push-ups, planks).
    const y = hand.floorY ?? wy + 2;
    const d = [
      `M ${f(wx - dir * 2.2)} ${f(wy - 0.5)}`,
      `L ${f(wx - dir * 2.4)} ${f(y)}`,
      `L ${f(wx + dir * 7.4)} ${f(y)}`,
      `Q ${f(wx + dir * 8.4)} ${f(y)} ${f(wx + dir * 7.8)} ${f(y - 2.3)}`,
      `L ${f(wx + dir * 2.0)} ${f(wy - 0.8)}`,
      'Z',
    ].join(' ');
    return <path d={d} fill={c} />;
  }

  if (mode === 'open') {
    const [ex, ey] = elbow || [wx - dir * 10, wy];
    const vx = wx - ex;
    const vy = wy - ey;
    const len = Math.hypot(vx, vy) || 1;
    const tip = [wx + (vx / len) * 6.5, wy + (vy / len) * 6.5];
    return <path d={taperedPath(wrist, tip, 2.2, 1.2)} fill={c} />;
  }

  // Compact rounded grip wrap around bar / ring / parallette / dumbbell.
  return <circle cx={wx} cy={wy} r={2.75} fill={c} />;
}

// Sculpted articulated arm: deltoid/bicep upper arm -> elbow -> brachioradialis forearm -> hand.
const Arm = ({ shoulder, elbow, wrist, c, far = false, hand = { mode: 'grip' } }) => {
  const shading = useContext(FigureShadingContext);
  const fill = far ? (shading.farFill || c) : (shading.nearFill || c);
  const useOpacityDepth = far && shading.isMonochrome;
  const showRim = !far && !shading.isMonochrome;
  const upperD = sculptedPath(shoulder, elbow, 4.65, 3.15, { bellyT: 0.28, swell: 0.92, taperT: 0.78, pinch: 0.28 });
  const foreD = sculptedPath(elbow, wrist, 3.2, 2.05, { bellyT: 0.25, swell: 0.78, taperT: 0.76, pinch: 0.28 });
  return (
    <g opacity={useOpacityDepth ? FAR : 1}>
      {showRim && (
        <g fill="none" stroke={shading.rimStroke} strokeWidth={1.6} strokeLinejoin="round">
          <path d={upperD} />
          <path d={foreD} />
        </g>
      )}
      <path d={upperD} fill={fill} />
      <path d={foreD} fill={fill} />
      <HandShape wrist={wrist} elbow={elbow} c={fill} hand={hand} />
    </g>
  );
};

// ── Architectural Apparatus & Grounded Floor Primitives ──────────────────────

// Grounded architectural floor plane: subtle sub-floor tonal plinth, clean ground
// ticks matching Wall architecture, crisp horizon line, and soft radial contact shadow.
const Floor = ({ y = 168, x1 = 16, x2 = 184, shadow = null }) => {
  const shading = useContext(FigureShadingContext);
  const span = x2 - x1;
  const tickCount = 6;
  const step = span / (tickCount + 1);
  return (
    <g>
      {/* Subtle grounded mat strip beneath datum line */}
      <rect
        x={x1}
        y={y}
        width={span}
        height={6.5}
        rx={1.5}
        fill="currentColor"
        opacity={0.07}
      />
      {/* Crisp architectural ground hatching ticks */}
      <g stroke="currentColor" opacity={0.2} strokeLinecap="round">
        {Array.from({ length: tickCount }, (_, i) => {
          const tx = x1 + step * (i + 1);
          return (
            <line
              key={tx}
              x1={f(tx)}
              y1={y + 0.8}
              x2={f(tx - 5)}
              y2={y + 6.2}
              strokeWidth={1.3}
            />
          );
        })}
      </g>
      {/* Primary horizon datum line */}
      <line
        x1={x1}
        y1={y}
        x2={x2}
        y2={y}
        stroke="currentColor"
        strokeWidth={2.0}
        strokeLinecap="round"
        opacity={0.44}
      />
      {/* Soft radial contact shadow ellipse under hands / feet / base */}
      {shadow && (
        <ellipse
          cx={shadow[0]}
          cy={y}
          rx={shadow[1]}
          ry={3.1}
          fill={shading.shadowGradId ? `url(#${shading.shadowGradId})` : 'currentColor'}
          opacity={shading.shadowGradId ? 1 : 0.16}
        />
      )}
    </g>
  );
};

const Wall = ({ x = 146, y1 = 18, y2 = 168, side = 'right' }) => {
  const dir = side === 'right' ? 1 : -1;
  return (
    <g>
      <rect
        x={side === 'right' ? x : x - 6.5}
        y={y1}
        width={6.5}
        height={y2 - y1}
        rx={1.5}
        fill="currentColor"
        opacity={0.075}
      />
      <g stroke="currentColor" opacity={0.48} strokeLinecap="round">
        <line x1={x} y1={y1} x2={x} y2={y2} strokeWidth={2.4} />
        {[34, 62, 90, 118, 146].map((y) => (
          <line
            key={y}
            x1={x}
            y1={y}
            x2={x + dir * 7.5}
            y2={y - 6}
            strokeWidth={1.3}
            opacity={0.5}
          />
        ))}
      </g>
    </g>
  );
};

const OverheadBar = ({ y = 34, x1 = 18, x2 = 182 }) => (
  <g stroke="currentColor" opacity={0.56} strokeLinecap="round">
    <line x1={x1} y1={y} x2={x2} y2={y} strokeWidth={3.6} />
    <line x1={x1 + 4} y1={y - 5} x2={x1 + 4} y2={y + 5} strokeWidth={2.1} />
    <line x1={x2 - 4} y1={y - 5} x2={x2 - 4} y2={y + 5} strokeWidth={2.1} />
  </g>
);

// Gymnastic ring with optional taut angled strap from top anchor (for inclined rows/curls/flyes!).
const Ring = ({ x, y = 84, topX = x, topY = 14, r = 8.2, far = false }) => {
  const dx = x - topX;
  const dy = y - topY;
  const dist = Math.hypot(dx, dy) || 1;
  const strapEndX = x - (dx / dist) * r;
  const strapEndY = y - (dy / dist) * r;
  return (
    <g stroke="currentColor" opacity={far ? 0.34 : 0.56}>
      <line x1={topX} y1={topY} x2={f(strapEndX)} y2={f(strapEndY)} strokeWidth={1.7} strokeLinecap="round" />
      <circle cx={x} cy={y} r={r} strokeWidth={2.5} />
    </g>
  );
};

const Parallette = ({ x = 80, y = 148, floorY = 168, w = 34 }) => (
  <g stroke="currentColor" opacity={0.54} strokeLinecap="round" strokeLinejoin="round">
    <line x1={x - w / 2 - 4} y1={y} x2={x + w / 2 + 4} y2={y} strokeWidth={3.1} />
    <line x1={x - w / 2 + 2} y1={y} x2={x - w / 2 + 2} y2={floorY} strokeWidth={2.2} />
    <line x1={x + w / 2 - 2} y1={y} x2={x + w / 2 - 2} y2={floorY} strokeWidth={2.2} />
  </g>
);

const Box = ({ x, y, w, h }) => (
  <g>
    <rect
      x={x}
      y={y}
      width={w}
      height={h}
      rx={3}
      fill="currentColor"
      fillOpacity={0.075}
      stroke="currentColor"
      strokeWidth={2.1}
      opacity={0.48}
    />
    <line
      x1={x + 4}
      y1={y + 4.5}
      x2={x + w - 4}
      y2={y + 4.5}
      stroke="currentColor"
      strokeWidth={1.2}
      strokeLinecap="round"
      opacity={0.22}
    />
  </g>
);

const Chair = ({ x = 122, seatY = 122, floorY = 168 }) => (
  <g stroke="currentColor" opacity={0.54} strokeLinecap="round" strokeLinejoin="round">
    <line x1={x} y1={seatY} x2={x + 46} y2={seatY} strokeWidth={3.1} />
    <line x1={x + 44} y1={seatY} x2={x + 46} y2={seatY - 46} strokeWidth={2.8} />
    <line x1={x + 6} y1={seatY} x2={x + 6} y2={floorY} strokeWidth={2.2} />
    <line x1={x + 42} y1={seatY} x2={x + 42} y2={floorY} strokeWidth={2.2} />
  </g>
);

const Dumbbell = ({ x, y, horizontal = true }) => (
  <g stroke="currentColor" fill="currentColor" opacity={0.78}>
    {horizontal ? (
      <>
        <line x1={x - 10} y1={y} x2={x + 10} y2={y} strokeWidth={2.3} />
        <rect x={x - 13} y={y - 4.8} width={4.2} height={9.6} rx={1.4} stroke="none" />
        <rect x={x + 8.8} y={y - 4.8} width={4.2} height={9.6} rx={1.4} stroke="none" />
      </>
    ) : (
      <>
        <line x1={x} y1={y - 10} x2={x} y2={y + 10} strokeWidth={2.3} />
        <rect x={x - 5.5} y={y - 13} width={11} height={4.2} rx={1.4} stroke="none" />
        <rect x={x - 5.5} y={y + 8.8} width={11} height={4.2} rx={1.4} stroke="none" />
      </>
    )}
  </g>
);

const Cue = ({ d }) => (
  <path
    d={d}
    stroke="currentColor"
    strokeWidth={1.7}
    strokeLinecap="round"
    strokeLinejoin="round"
    opacity={0.44}
  />
);

// ── Unique Athletic Silhouette Poses ─────────────────────────────────────────

const POSES = {
  // ═══ HANDSTAND PROGRESSION (3 unique tiers, coherent stacked axis) ═════════

  // Tier 1: Back-to-Wall Handstand (hands planted left of right wall, heels gently kissing wall)
  hs_wall_back: (c) => (
    <>
      <Floor y={168} shadow={[106, 22]} />
      <Wall x={144} y1={18} y2={168} side="right" />
      <Arm shoulder={[114, 118]} elbow={[110, 143]} wrist={[107, 166]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Arm shoulder={[109, 118]} elbow={[105, 143]} wrist={[101, 166]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[111, 117]} hip={[121, 79]} chest={6.6} waist={5.0} c={c} />
      <Head cx={104} cy={131} r={8.4} c={c} neck={[111, 118]} />
      <Leg hip={[122, 79]} knee={[133, 54]} ankle={[141, 31]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[120, 79]} knee={[131, 54]} ankle={[139, 30]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 2: Chest-to-Wall Handstand (facing left wall, hollow stacked line, toes flush to wall)
  hs_wall_chest: (c) => (
    <>
      <Floor y={168} shadow={[80, 22]} />
      <Wall x={58} y1={18} y2={168} side="left" />
      <Arm shoulder={[84, 117]} elbow={[84, 142]} wrist={[84, 166]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Arm shoulder={[78, 117]} elbow={[78, 142]} wrist={[78, 166]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[80, 116]} hip={[73, 76]} chest={6.6} waist={4.8} c={c} />
      <Head cx={83} cy={130} r={8.4} c={c} neck={[80, 117]} />
      <Leg hip={[74, 76]} knee={[68, 51]} ankle={[63, 28]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[72, 76]} knee={[66, 51]} ankle={[61, 27]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 3: Freestanding Handstand (razor-vertical gymnast side line on open grounded floor)
  hs_freestanding: (c) => (
    <>
      <Floor y={168} shadow={[100, 24]} />
      <Arm shoulder={[103, 117]} elbow={[103, 142]} wrist={[103, 166]} c={c} far hand={{ mode: 'flat', dir: 1, floorY: 168 }} />
      <Arm shoulder={[97, 117]} elbow={[97, 142]} wrist={[97, 166]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 168 }} />
      <SideTorso shoulder={[99, 116]} hip={[99, 76]} chest={6.5} waist={4.7} c={c} />
      <Head cx={102} cy={130} r={8.4} c={c} neck={[99, 117]} />
      <Leg hip={[101, 76]} knee={[101, 50]} ankle={[101, 26]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[98, 76]} knee={[98, 50]} ankle={[98, 25]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // ═══ PLANCHE PROGRESSION (5 unique tiers) ══════════════════════════════════

  // Tier 1: Planche Lean (toes on floor with clean toe-pad contact, steep forward lean past wrists)
  pl_lean: (c) => (
    <>
      <Floor y={166} shadow={[124, 54]} />
      <Cue d="M90 163 L90 118" />
      <Arm shoulder={[66, 118]} elbow={[78, 142]} wrist={[90, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[60, 118]} elbow={[72, 142]} wrist={[84, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[62, 117]} hip={[112, 134]} chest={6.6} waist={4.8} c={c} />
      <Head cx={43} cy={109} r={8.4} c={c} neck={[58, 116]} />
      <Leg hip={[113, 134]} knee={[140, 147]} ankle={[164, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 166 }} />
      <Leg hip={[111, 135]} knee={[138, 148]} ankle={[161, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 163 }} />
    </>
  ),

  // Tier 2: Tuck Planche (parallettes, shoulders ahead of wrists, knees tucked tightly under chest)
  pl_tuck: (c) => (
    <>
      <Floor y={168} shadow={[92, 26]} />
      <Parallette x={92} y={148} floorY={168} w={36} />
      <Arm shoulder={[77, 108]} elbow={[85, 128]} wrist={[95, 147]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[70, 108]} elbow={[78, 128]} wrist={[88, 147]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[72, 107]} hip={[115, 103]} chest={6.8} waist={5.2} c={c} />
      <Head cx={52} cy={101} r={8.5} c={c} neck={[68, 106]} />
      <Leg hip={[115, 104]} knee={[108, 126]} ankle={[94, 128]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[112, 105]} knee={[103, 128]} ankle={[89, 130]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 3: Advanced Tuck Planche (flat back, knees pushed back to 90° hip angle)
  pl_adv_tuck: (c) => (
    <>
      <Floor y={168} shadow={[86, 26]} />
      <Parallette x={86} y={148} floorY={168} w={36} />
      <Arm shoulder={[66, 108]} elbow={[77, 128]} wrist={[89, 147]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[59, 108]} elbow={[70, 128]} wrist={[82, 147]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[61, 107]} hip={[111, 106]} chest={6.7} waist={5.0} c={c} />
      <Head cx={42} cy={102} r={8.5} c={c} neck={[58, 106]} />
      <Leg hip={[112, 106]} knee={[136, 118]} ankle={[125, 137]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[110, 107]} knee={[133, 120]} ankle={[121, 139]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 4: Straddle Planche (horizontal body with wide perspective straddle + pointed toes)
  pl_straddle: (c) => (
    <>
      <Floor y={168} shadow={[78, 24]} />
      <Parallette x={78} y={148} floorY={168} w={34} />
      <Arm shoulder={[58, 108]} elbow={[70, 128]} wrist={[82, 147]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[51, 108]} elbow={[63, 128]} wrist={[75, 147]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[53, 107]} hip={[104, 106]} chest={6.6} waist={4.8} c={c} />
      <Head cx={34} cy={103} r={8.4} c={c} neck={[49, 106]} />
      <Leg hip={[104, 104]} knee={[136, 93]} ankle={[166, 84]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[104, 108]} knee={[136, 119]} ankle={[167, 128]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 5: Full Planche (razor-horizontal locked straight body hovering to pointed toes)
  pl_full: (c) => (
    <>
      <Floor y={168} shadow={[76, 24]} />
      <Parallette x={76} y={148} floorY={168} w={34} />
      <Arm shoulder={[56, 108]} elbow={[68, 128]} wrist={[80, 147]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[49, 108]} elbow={[61, 128]} wrist={[73, 147]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[51, 107]} hip={[102, 106]} chest={6.6} waist={4.8} c={c} />
      <Head cx={32} cy={103} r={8.4} c={c} neck={[48, 106]} />
      <Leg hip={[102, 104]} knee={[138, 103]} ankle={[172, 102]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[102, 108]} knee={[138, 107]} ankle={[172, 106]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // ═══ HSPU / PIKE PROGRESSION (4 unique tiers) ══════════════════════════════

  // Tier 1: Elevated Pike Push-up (tripod head forward of hands, elbows bent back, toe-pads on plyo box)
  hspu_pike: (c) => (
    <>
      <Floor y={168} shadow={[64, 24]} />
      <Box x={138} y={118} w={42} h={50} />
      <Arm shoulder={[68, 128]} elbow={[82, 145]} wrist={[68, 166]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Arm shoulder={[63, 129]} elbow={[77, 146]} wrist={[62, 166]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[65, 128]} hip={[102, 82]} chest={6.6} waist={4.9} c={c} />
      <Head cx={48} cy={146} r={8.3} c={c} neck={[62, 130]} />
      <Leg hip={[103, 83]} knee={[126, 98]} ankle={[145, 111]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 118, tx: 147 }} />
      <Leg hip={[101, 84]} knee={[123, 100]} ankle={[142, 111]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 118, tx: 144 }} />
    </>
  ),

  // Tier 2: Back-to-Wall HSPU (heels resting against right wall, elbows bent cleanly at 90°, head clearing floor)
  hspu_wall_back: (c) => (
    <>
      <Floor y={168} shadow={[96, 26]} />
      <Wall x={144} y1={18} y2={168} side="right" />
      <Arm shoulder={[107, 132]} elbow={[92, 146]} wrist={[102, 166]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Arm shoulder={[101, 132]} elbow={[84, 146]} wrist={[94, 166]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[104, 130]} hip={[118, 86]} chest={6.6} waist={5.0} c={c} />
      <Head cx={97} cy={148} r={8.3} c={c} neck={[103, 133]} />
      <Leg hip={[119, 86]} knee={[131, 60]} ankle={[140, 36]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[117, 86]} knee={[129, 60]} ankle={[138, 36]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M62 150 L62 132 M58 137 L62 132 L66 137" />
    </>
  ),

  // Tier 3: Chest-to-Wall HSPU (facing left wall on parallettes, strict deep vertical press)
  hspu_wall_chest: (c) => (
    <>
      <Floor y={168} shadow={[84, 24]} />
      <Wall x={56} y1={18} y2={168} side="left" />
      <Parallette x={84} y={152} floorY={168} w={32} />
      <Arm shoulder={[81, 126]} elbow={[98, 138]} wrist={[88, 151]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[76, 126]} elbow={[93, 138]} wrist={[80, 151]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[78, 124]} hip={[72, 82]} chest={6.6} waist={4.9} c={c} />
      <Head cx={77} cy={143} r={8.3} c={c} neck={[78, 126]} />
      <Leg hip={[73, 82]} knee={[66, 56]} ankle={[61, 32]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[71, 82]} knee={[64, 56]} ankle={[59, 31]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M118 146 L118 128 M114 133 L118 128 L122 133" />
    </>
  ),

  // Tier 4: Freestanding HSPU (open floor symmetrical deep balance press, crown hovering above floor)
  hspu_freestanding: (c) => (
    <>
      <Floor y={168} shadow={[100, 38]} />
      <Arm shoulder={[84, 125]} elbow={[63, 142]} wrist={[70, 166]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Arm shoulder={[116, 125]} elbow={[137, 142]} wrist={[130, 166]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 168 }} />
      <FrontTorso cx={100} topY={78} botY={126} shW={10} hipW={16} c={c} />
      <Head cx={100} cy={147} r={8.5} c={c} neck={[100, 128]} />
      <Leg hip={[95, 79]} knee={[95, 52]} ankle={[95, 27]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[105, 79]} knee={[105, 52]} ankle={[105, 27]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M46 150 L46 132 M42 137 L46 132 L50 137" />
      <Cue d="M154 150 L154 132 M150 137 L154 132 L158 137" />
    </>
  ),

  // ═══ PUSH STRENGTH & RINGS (11 unique poses) ═══════════════════════════════

  // Standard Floor Push-up (clean straight body line, flat palms, crisp toe-pads on floor)
  pushup: (c) => (
    <>
      <Floor y={166} shadow={[116, 58]} />
      <Arm shoulder={[68, 120]} elbow={[67, 142]} wrist={[68, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[62, 120]} elbow={[61, 142]} wrist={[62, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[64, 119]} hip={[115, 136]} chest={6.6} waist={4.8} c={c} />
      <Head cx={44} cy={112} r={8.5} c={c} neck={[60, 118]} />
      <Leg hip={[116, 136]} knee={[143, 148]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[114, 137]} knee={[141, 149]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  // Weighted Push-up (loaded backpack cleanly strapped across upper back)
  weighted_pushup: (c) => (
    <>
      <Floor y={166} shadow={[116, 58]} />
      <Arm shoulder={[68, 120]} elbow={[67, 142]} wrist={[68, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[62, 120]} elbow={[61, 142]} wrist={[62, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[64, 119]} hip={[115, 136]} chest={6.6} waist={4.8} c={c} />
      <path
        d="M68 111 L101 122 L97 132 L64 121 Z"
        fill="currentColor"
        fillOpacity={0.2}
        stroke="currentColor"
        strokeWidth={2.1}
        strokeLinejoin="round"
        opacity={0.78}
      />
      <Head cx={44} cy={112} r={8.5} c={c} neck={[60, 118]} />
      <Leg hip={[116, 136]} knee={[143, 148]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[114, 137]} knee={[141, 149]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  // Close-Grip Push-up (lowered chest, elbows tucked back along ribs, toe-pads grounded)
  close_grip_pushup: (c) => (
    <>
      <Floor y={166} shadow={[118, 58]} />
      <Arm shoulder={[68, 134]} elbow={[89, 146]} wrist={[76, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[62, 135]} elbow={[84, 146]} wrist={[70, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[64, 134]} hip={[116, 145]} chest={6.5} waist={4.8} c={c} />
      <Head cx={44} cy={129} r={8.5} c={c} neck={[60, 134]} />
      <Leg hip={[117, 145]} knee={[143, 152]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[115, 146]} knee={[141, 153]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  // Diamond Push-up (clean oblique push-up with crisp diamond hand mark directly under chest)
  diamond_pushup: (c) => (
    <>
      <Floor y={166} shadow={[114, 58]} />
      {/* Diamond hand placement marker on floor directly beneath sternum */}
      <polygon
        points="68,162 77,166 68,170 59,166"
        fill="currentColor"
        fillOpacity={0.22}
        stroke="currentColor"
        strokeWidth={1.7}
        opacity={0.72}
      />
      <Arm shoulder={[68, 128]} elbow={[84, 140]} wrist={[71, 164]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[60, 129]} elbow={[74, 142]} wrist={[65, 164]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[63, 128]} hip={[115, 142]} chest={6.6} waist={4.8} c={c} />
      <Head cx={43} cy={121} r={8.5} c={c} neck={[59, 127]} />
      <Leg hip={[116, 142]} knee={[143, 151]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[114, 143]} knee={[141, 152]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  // Deep Parallette Push-up (tall parallettes, elbows driven high behind back, chest deep below handles)
  deficitpushup: (c) => (
    <>
      <Floor y={168} shadow={[118, 56]} />
      <Parallette x={68} y={138} floorY={168} w={36} />
      <Arm shoulder={[66, 146]} elbow={[82, 116]} wrist={[72, 137]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[60, 147]} elbow={[76, 117]} wrist={[64, 137]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[62, 146]} hip={[116, 152]} chest={6.5} waist={4.8} c={c} />
      <Head cx={42} cy={144} r={8.4} c={c} neck={[58, 146]} />
      <Leg hip={[117, 152]} knee={[143, 157]} ankle={[166, 161]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 168, tx: 168 }} />
      <Leg hip={[115, 153]} knee={[141, 158]} ankle={[163, 161]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 168, tx: 165 }} />
    </>
  ),

  // Feet-Elevated Ring Push-ups (gymnastic rings + feet elevated with toe-pads solidly on plyo box)
  ring_pushup_elev: (c) => (
    <>
      <Floor y={168} shadow={[110, 56]} />
      <Ring x={70} y={124} topX={70} topY={14} r={7.8} far />
      <Ring x={58} y={128} topX={58} topY={14} r={8.2} />
      <Box x={142} y={114} w={40} h={54} />
      <Arm shoulder={[64, 108]} elbow={[80, 113]} wrist={[70, 124]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[58, 110]} elbow={[74, 116]} wrist={[58, 128]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[60, 108]} hip={[112, 108]} chest={6.5} waist={4.8} c={c} />
      <Head cx={40} cy={106} r={8.4} c={c} neck={[56, 108]} />
      <Leg hip={[113, 107]} knee={[135, 107]} ankle={[152, 107]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 114, tx: 154 }} />
      <Leg hip={[112, 109]} knee={[133, 109]} ankle={[150, 108]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 114, tx: 152 }} />
    </>
  ),

  // Pseudo Planche Push-ups (hands turned back near waist, deep forward shoulder lean past vertical cue)
  pppu: (c) => (
    <>
      <Floor y={166} shadow={[118, 56]} />
      <Cue d="M102 163 L102 120" />
      <Arm shoulder={[64, 122]} elbow={[84, 143]} wrist={[104, 164]} c={c} far hand={{ mode: 'flat', dir: 1, floorY: 166 }} />
      <Arm shoulder={[58, 122]} elbow={[78, 143]} wrist={[98, 164]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 166 }} />
      <SideTorso shoulder={[60, 121]} hip={[114, 137]} chest={6.6} waist={4.8} c={c} />
      <Head cx={40} cy={114} r={8.4} c={c} neck={[56, 120]} />
      <Leg hip={[115, 137]} knee={[143, 148]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[113, 138]} knee={[141, 149]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  // Ring Dips (twin hanging straps + rings, deep athletic dip, sleek tapered legs)
  ringdip: (c) => (
    <>
      <Ring x={64} y={102} topX={64} topY={14} r={8.2} />
      <Ring x={136} y={102} topX={136} topY={14} r={8.2} />
      <Arm shoulder={[82, 82]} elbow={[56, 80]} wrist={[64, 102]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[118, 82]} elbow={[144, 80]} wrist={[136, 102]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={78} botY={126} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={59} r={8.8} c={c} neck={[100, 77]} />
      <Leg hip={[94, 125]} knee={[92, 151]} ankle={[94, 174]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 125]} knee={[108, 151]} ankle={[106, 174]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Parallel Bar Dip (legacy fallback)
  dip: (c) => (
    <>
      <Floor y={174} shadow={[100, 52]} />
      <g stroke="currentColor" opacity={0.5} strokeLinecap="round">
        <line x1={44} y1={108} x2={78} y2={108} strokeWidth={3.4} />
        <line x1={122} y1={108} x2={156} y2={108} strokeWidth={3.4} />
        <line x1={54} y1={108} x2={54} y2={174} strokeWidth={2.4} />
        <line x1={146} y1={108} x2={146} y2={174} strokeWidth={2.4} />
      </g>
      <Arm shoulder={[82, 86]} elbow={[58, 84]} wrist={[66, 108]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[118, 86]} elbow={[142, 84]} wrist={[134, 108]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={82} botY={128} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={63} r={8.8} c={c} neck={[100, 81]} />
      <Leg hip={[94, 127]} knee={[93, 150]} ankle={[95, 168]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 127]} knee={[107, 150]} ankle={[105, 168]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Chair Dips (clean chair backrest behind athlete, elbows bent straight back, heels anchored flexed)
  chairdip: (c) => (
    <>
      <Floor y={168} shadow={[106, 62]} />
      <Chair x={122} seatY={122} floorY={168} />
      <Arm shoulder={[112, 98]} elbow={[136, 101]} wrist={[126, 121]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[106, 99]} elbow={[130, 103]} wrist={[122, 121]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[106, 97]} hip={[101, 137]} chest={6.6} waist={5.1} c={c} />
      <Head cx={100} cy={78} r={8.6} c={c} neck={[105, 95]} />
      <Leg hip={[102, 137]} knee={[72, 151]} ankle={[44, 165]} c={c} far foot={{ mode: 'flexed', dir: -1, floorY: 168 }} />
      <Leg hip={[99, 138]} knee={[68, 152]} ankle={[40, 165]} c={c} foot={{ mode: 'flexed', dir: -1, floorY: 168 }} />
    </>
  ),

  // Ring Support Hold (strict straight-arm lockout on rings with RTO turn-out arcs)
  ringsupport: (c) => (
    <>
      <Ring x={68} y={114} topX={68} topY={14} r={8.2} />
      <Ring x={132} y={114} topX={132} topY={14} r={8.2} />
      <Cue d="M54 118 Q49 112 54 106" />
      <Cue d="M146 118 Q151 112 146 106" />
      <Arm shoulder={[82, 82]} elbow={[75, 98]} wrist={[68, 114]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[118, 82]} elbow={[125, 98]} wrist={[132, 114]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={78} botY={126} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={59} r={8.8} c={c} neck={[100, 77]} />
      <Leg hip={[94, 125]} knee={[94, 152]} ankle={[94, 176]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 125]} knee={[106, 152]} ankle={[106, 176]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // ═══ FRONT LEVER PROGRESSION (5 unique tiers — authentic angled balance arms)

  // Tier 1: Tuck Front Lever (bar hang, arms angled slightly back to center mass, knees tucked tight)
  fl_tuck: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[81, 98]} elbow={[86, 67]} wrist={[92, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[73, 98]} elbow={[78, 67]} wrist={[84, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[74, 99]} hip={[119, 99]} chest={6.7} waist={5.1} c={c} />
      <Head cx={54} cy={98} r={8.5} c={c} neck={[71, 99]} />
      <Leg hip={[119, 98]} knee={[111, 74]} ankle={[95, 76]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[117, 100]} knee={[107, 76]} ankle={[91, 78]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 2: Advanced Tuck Front Lever (flat back, vertical thighs at 90°, horizontal shins)
  fl_adv_tuck: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[78, 98]} elbow={[84, 67]} wrist={[91, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[70, 98]} elbow={[76, 67]} wrist={[83, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[71, 99]} hip={[118, 99]} chest={6.7} waist={5.0} c={c} />
      <Head cx={51} cy={98} r={8.5} c={c} neck={[68, 99]} />
      <Leg hip={[119, 98]} knee={[124, 71]} ankle={[145, 73]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[117, 100]} knee={[120, 73]} ankle={[141, 75]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 3: Straddle Front Lever (horizontal hang, wide angled perspective straddle + pointed toes)
  fl_straddle: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[74, 96]} elbow={[82, 66]} wrist={[90, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[66, 96]} elbow={[74, 66]} wrist={[82, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[68, 97]} hip={[114, 97]} chest={6.6} waist={4.8} c={c} />
      <Head cx={48} cy={96} r={8.4} c={c} neck={[65, 97]} />
      <Leg hip={[114, 95]} knee={[143, 82]} ankle={[170, 72]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[114, 99]} knee={[143, 110]} ankle={[171, 118]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 4: Half-Lay Front Lever (straight open hips & thighs, knees bent cleanly 90° down)
  fl_half_lay: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[72, 96]} elbow={[81, 66]} wrist={[90, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[64, 96]} elbow={[73, 66]} wrist={[82, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[66, 97]} hip={[112, 97]} chest={6.6} waist={4.8} c={c} />
      <Head cx={46} cy={96} r={8.4} c={c} neck={[63, 97]} />
      <Leg hip={[112, 96]} knee={[146, 96]} ankle={[150, 124]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[112, 99]} knee={[144, 99]} ankle={[148, 128]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 5: Full Front Lever (razor-straight horizontal body to pointed gymnast toes)
  fl_full: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[70, 96]} elbow={[80, 66]} wrist={[90, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[62, 96]} elbow={[72, 66]} wrist={[82, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[64, 97]} hip={[110, 97]} chest={6.6} waist={4.8} c={c} />
      <Head cx={44} cy={96} r={8.4} c={c} neck={[61, 97]} />
      <Leg hip={[110, 95]} knee={[144, 95]} ankle={[174, 94]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[110, 99]} knee={[144, 99]} ankle={[174, 98]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // ═══ PULL STRENGTH & ISOLATION (17 unique poses) ═══════════════════════════

  // Muscle-up (explosive transition pressing chest above bar)
  muscleup: (c) => (
    <>
      <Cue d="M44 86 Q36 68 48 54" />
      <Cue d="M156 86 Q164 68 152 54" />
      <FrontTorso cx={100} topY={58} botY={114} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={39} r={8.8} c={c} neck={[100, 57]} />
      <Leg hip={[94, 113]} knee={[94, 144]} ankle={[95, 172]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 113]} knee={[106, 144]} ankle={[105, 172]} c={c} foot={{ mode: 'pointed' }} />
      <OverheadBar y={98} />
      <Arm shoulder={[83, 62]} elbow={[58, 76]} wrist={[72, 98]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[117, 62]} elbow={[142, 76]} wrist={[128, 98]} c={c} hand={{ mode: 'grip' }} />
    </>
  ),

  // Explosive Pull-up (chest pulled high to bar with upward momentum cues)
  explosive_pullup: (c) => (
    <>
      <OverheadBar y={58} />
      <Cue d="M46 94 L46 66 M41 72 L46 66 L51 72" />
      <Cue d="M154 94 L154 66 M149 72 L154 66 L159 72" />
      <Arm shoulder={[83, 64]} elbow={[58, 86]} wrist={[72, 58]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[117, 64]} elbow={[142, 86]} wrist={[128, 58]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={60} botY={112} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={39} r={8.8} c={c} neck={[100, 59]} />
      <Leg hip={[94, 111]} knee={[94, 142]} ankle={[94, 170]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 111]} knee={[106, 142]} ankle={[106, 170]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Weighted Pull-ups (chin over bar + dip belt & weight plate hanging cleanly between legs)
  weighted_pullup: (c) => (
    <>
      <OverheadBar y={46} />
      <Arm shoulder={[83, 62]} elbow={[58, 76]} wrist={[72, 46]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[117, 62]} elbow={[142, 76]} wrist={[128, 46]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={58} botY={108} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={31} r={8.8} c={c} neck={[100, 57]} />
      <Leg hip={[93, 107]} knee={[89, 140]} ankle={[92, 170]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[107, 107]} knee={[111, 140]} ankle={[108, 170]} c={c} foot={{ mode: 'pointed' }} />
      <g stroke="currentColor" opacity={0.78}>
        <line x1={100} y1={108} x2={100} y2={125} strokeWidth={2.2} />
        <circle cx={100} cy={135} r={10} fill="currentColor" fillOpacity={0.2} strokeWidth={2.3} />
        <circle cx={100} cy={135} r={2.5} fill="currentColor" stroke="none" />
      </g>
    </>
  ),

  // Bodyweight Pull-up (wide pronated grip, chin cleared above bar)
  pullup: (c) => (
    <>
      <OverheadBar y={46} />
      <Arm shoulder={[83, 62]} elbow={[54, 76]} wrist={[68, 46]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[117, 62]} elbow={[146, 76]} wrist={[132, 46]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={58} botY={110} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={31} r={8.8} c={c} neck={[100, 57]} />
      <Leg hip={[94, 109]} knee={[94, 142]} ankle={[94, 172]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 109]} knee={[106, 142]} ankle={[106, 172]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Chin-up (narrower shoulder-width supinated grip, elbows pulled tightly in)
  chinup: (c) => (
    <>
      <OverheadBar y={46} />
      <Arm shoulder={[84, 58]} elbow={[70, 74]} wrist={[84, 46]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[116, 58]} elbow={[130, 74]} wrist={[116, 46]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={56} botY={110} shW={16.5} hipW={10} c={c} />
      <Head cx={100} cy={29} r={8.8} c={c} neck={[100, 55]} />
      <Leg hip={[94, 109]} knee={[93, 141]} ankle={[95, 170]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 109]} knee={[107, 141]} ankle={[105, 170]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Front Lever Rows (tuck/adv-tuck horizontal lever rowed high to bar)
  flrow: (c) => (
    <>
      <OverheadBar y={34} />
      <Cue d="M104 54 L104 42 M100 46 L104 42 L108 46" />
      <Arm shoulder={[78, 70]} elbow={[97, 80]} wrist={[84, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[70, 70]} elbow={[90, 82]} wrist={[76, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[71, 70]} hip={[120, 71]} chest={6.6} waist={5.0} c={c} />
      <Head cx={52} cy={70} r={8.4} c={c} neck={[68, 70]} />
      <Leg hip={[120, 69]} knee={[136, 56]} ankle={[152, 74]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[118, 71]} knee={[133, 60]} ankle={[149, 78]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Ring Rows (45° inclined body pulling sternum to rings, flexed heels anchored cleanly on floor)
  ringrow: (c) => (
    <>
      <Floor y={168} shadow={[160, 22]} />
      <Ring x={82} y={80} topX={74} topY={14} r={7.8} far />
      <Ring x={70} y={84} topX={62} topY={14} r={8.2} />
      <Arm shoulder={[78, 97]} elbow={[98, 108]} wrist={[82, 80]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[72, 100]} elbow={[91, 114]} wrist={[70, 84]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[73, 98]} hip={[118, 132]} chest={6.6} waist={4.9} c={c} />
      <Head cx={56} cy={87} r={8.5} c={c} neck={[70, 97]} />
      <Leg hip={[119, 132]} knee={[142, 148]} ankle={[164, 165]} c={c} far foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
      <Leg hip={[117, 134]} knee={[140, 150]} ankle={[161, 165]} c={c} foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
    </>
  ),

  // Feet-Elevated Ring Rows (horizontal body, rings overhead + flexed heels resting on plyo box)
  feet_elev_row: (c) => (
    <>
      <Floor y={168} shadow={[118, 52]} />
      <Ring x={80} y={76} topX={76} topY={14} r={7.8} far />
      <Ring x={68} y={80} topX={64} topY={14} r={8.2} />
      <Box x={144} y={108} w={38} h={60} />
      <Arm shoulder={[74, 98]} elbow={[94, 108]} wrist={[80, 76]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[68, 100]} elbow={[87, 112]} wrist={[68, 80]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[68, 99]} hip={[116, 104]} chest={6.6} waist={4.9} c={c} />
      <Head cx={48} cy={97} r={8.5} c={c} neck={[65, 99]} />
      <Leg hip={[117, 103]} knee={[138, 104]} ankle={[158, 105]} c={c} far foot={{ mode: 'flexed', dir: 1, floorY: 108 }} />
      <Leg hip={[116, 106]} knee={[136, 106]} ankle={[155, 105]} c={c} foot={{ mode: 'flexed', dir: 1, floorY: 108 }} />
    </>
  ),

  // Rear-Delt Ring Rows (inclined body leaning back on taut straps, high flared elbows to shoulders)
  rear_delt_row: (c) => (
    <>
      <Floor y={168} shadow={[148, 22]} />
      <Ring x={76} y={72} topX={42} topY={14} r={7.8} far />
      <Ring x={64} y={76} topX={30} topY={14} r={8.2} />
      <Arm shoulder={[94, 86]} elbow={[108, 72]} wrist={[76, 72]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[88, 90]} elbow={[102, 78]} wrist={[64, 76]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[90, 88]} hip={[124, 128]} chest={6.6} waist={4.9} c={c} />
      <Head cx={78} cy={72} r={8.5} c={c} neck={[88, 86]} />
      <Leg hip={[125, 128]} knee={[140, 146]} ankle={[154, 165]} c={c} far foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
      <Leg hip={[122, 130]} knee={[137, 148]} ankle={[150, 165]} c={c} foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
      <Cue d="M114 70 L124 64" />
    </>
  ),

  // Ring Rear Delt Flyes (leaning back on taut angled straps, wide straight T-arms opening back)
  reardeltfly: (c) => (
    <>
      <Floor y={168} shadow={[100, 32]} />
      <Ring x={38} y={84} topX={58} topY={14} r={7.8} />
      <Ring x={162} y={84} topX={142} topY={14} r={7.8} />
      <Arm shoulder={[84, 88]} elbow={[61, 86]} wrist={[38, 84]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[116, 88]} elbow={[139, 86]} wrist={[162, 84]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={84} botY={128} shW={16.5} hipW={10} c={c} />
      <Head cx={100} cy={65} r={8.8} c={c} neck={[100, 83]} />
      <Leg hip={[94, 127]} knee={[91, 146]} ankle={[88, 164]} c={c} far foot={{ mode: 'front', floorY: 168 }} />
      <Leg hip={[106, 127]} knee={[109, 146]} ankle={[112, 164]} c={c} foot={{ mode: 'front', floorY: 168 }} />
      <Cue d="M48 70 Q58 64 68 70" />
      <Cue d="M152 70 Q142 64 132 70" />
    </>
  ),

  // Backpack Bent-Over Rows (flat-back hinged stance rowing loaded backpack cleanly to ribs)
  backpack_row: (c) => (
    <>
      <Floor y={168} shadow={[114, 24]} />
      <Leg hip={[124, 112]} knee={[117, 138]} ankle={[118, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[120, 113]} knee={[111, 139]} ankle={[112, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[78, 92]} hip={[122, 112]} chest={6.6} waist={5.0} c={c} />
      <Head cx={60} cy={83} r={8.5} c={c} neck={[75, 91]} />
      <rect
        x={66}
        y={116}
        width={25}
        height={23}
        rx={5}
        fill="currentColor"
        fillOpacity={0.2}
        stroke="currentColor"
        strokeWidth={2.1}
        opacity={0.78}
      />
      <Arm shoulder={[82, 94]} elbow={[98, 102]} wrist={[82, 118]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[77, 96]} elbow={[94, 105]} wrist={[77, 118]} c={c} hand={{ mode: 'grip' }} />
    </>
  ),

  // Ring Bicep Curls (straight lean-back on taut straps, high elbows curling hands cleanly to temples)
  ring_curl: (c) => (
    <>
      <Floor y={168} shadow={[152, 22]} />
      <Ring x={76} y={64} topX={42} topY={14} r={7.8} far />
      <Ring x={66} y={68} topX={32} topY={14} r={8.2} />
      <Arm shoulder={[94, 88]} elbow={[66, 86]} wrist={[76, 64]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[88, 91]} elbow={[58, 89]} wrist={[66, 68]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[90, 90]} hip={[124, 130]} chest={6.6} waist={4.9} c={c} />
      <Head cx={80} cy={72} r={8.5} c={c} neck={[89, 88]} />
      <Leg hip={[125, 130]} knee={[140, 148]} ankle={[154, 165]} c={c} far foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
      <Leg hip={[122, 132]} knee={[137, 150]} ankle={[150, 165]} c={c} foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
    </>
  ),

  // Dumbbell Curls (standing strict bilateral curl, elbows pinned to ribs, planted feet)
  curl: (c) => (
    <>
      <Floor y={168} shadow={[100, 28]} />
      <Leg hip={[93, 114]} knee={[91, 139]} ankle={[89, 164]} c={c} far foot={{ mode: 'front', floorY: 168 }} />
      <Leg hip={[107, 114]} knee={[109, 139]} ankle={[111, 164]} c={c} foot={{ mode: 'front', floorY: 168 }} />
      <FrontTorso cx={100} topY={66} botY={115} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={47} r={8.8} c={c} neck={[100, 65]} />
      <Arm shoulder={[83, 70]} elbow={[74, 98]} wrist={[69, 73]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[117, 70]} elbow={[126, 98]} wrist={[131, 73]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={68} y={69} horizontal />
      <Dumbbell x={132} y={69} horizontal />
    </>
  ),

  // Self-Resisted Curls (no equipment, opposite hand pressing down over working forearm)
  iso_curl: (c) => (
    <>
      <Floor y={168} shadow={[100, 28]} />
      <Leg hip={[93, 114]} knee={[91, 139]} ankle={[89, 164]} c={c} far foot={{ mode: 'front', floorY: 168 }} />
      <Leg hip={[107, 114]} knee={[109, 139]} ankle={[111, 164]} c={c} foot={{ mode: 'front', floorY: 168 }} />
      <FrontTorso cx={100} topY={66} botY={115} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={47} r={8.8} c={c} neck={[100, 65]} />
      <Arm shoulder={[83, 70]} elbow={[74, 98]} wrist={[96, 84]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[117, 70]} elbow={[118, 92]} wrist={[97, 81]} c={c} far hand={{ mode: 'grip' }} />
      <Cue d="M96 68 L96 76 M92 72 L96 76 L100 72" />
    </>
  ),

  // Band Face Pulls (anchored horizontal resistance band pulled to temples, athletic split stance)
  facepull: (c) => (
    <>
      <Floor y={168} shadow={[118, 28]} />
      <g stroke="currentColor" opacity={0.54} strokeLinecap="round">
        <line x1={22} y1={42} x2={22} y2={92} strokeWidth={3} />
        <line x1={22} y1={66} x2={82} y2={58} strokeWidth={2.1} />
        <line x1={22} y1={66} x2={84} y2={74} strokeWidth={2.1} />
      </g>
      <Leg hip={[116, 114]} knee={[106, 139]} ankle={[102, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[120, 114]} knee={[127, 140]} ankle={[133, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[112, 72]} hip={[118, 114]} chest={6.8} waist={5.1} c={c} />
      <Head cx={107} cy={52} r={8.6} c={c} neck={[111, 70]} />
      <Arm shoulder={[114, 72]} elbow={[132, 60]} wrist={[84, 58]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[112, 76]} elbow={[132, 76]} wrist={[84, 74]} c={c} hand={{ mode: 'grip' }} />
    </>
  ),

  // Prone Lat Hold (face down on floor, chest lifted, elbows driven tight to ribs, pointed toes hovering)
  prone_lat_hold: (c) => (
    <>
      <Floor y={162} shadow={[106, 62]} />
      <SideTorso shoulder={[62, 141]} hip={[116, 152]} chest={6.3} waist={4.8} c={c} />
      <Head cx={44} cy={133} r={8.3} c={c} neck={[59, 140]} />
      <Arm shoulder={[66, 141]} elbow={[94, 130]} wrist={[80, 144]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[63, 143]} elbow={[91, 134]} wrist={[77, 148]} c={c} hand={{ mode: 'open' }} />
      <Leg hip={[116, 150]} knee={[145, 151]} ankle={[172, 149]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[116, 153]} knee={[145, 154]} ankle={[172, 152]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M40 118 L40 108 M36 112 L40 108 L44 112" />
    </>
  ),

  // Prone W Raises (face down on floor, elbows bent in crisp W squeezing upper back)
  prone_w_raise: (c) => (
    <>
      <Floor y={162} shadow={[110, 60]} />
      <SideTorso shoulder={[66, 143]} hip={[118, 153]} chest={6.3} waist={4.8} c={c} />
      <Head cx={48} cy={137} r={8.3} c={c} neck={[63, 142]} />
      <Arm shoulder={[68, 142]} elbow={[84, 124]} wrist={[62, 116]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[66, 144]} elbow={[82, 128]} wrist={[58, 121]} c={c} hand={{ mode: 'open' }} />
      <Leg hip={[118, 151]} knee={[146, 154]} ankle={[171, 157]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[118, 154]} knee={[146, 156]} ankle={[171, 159]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M84 116 L84 106 M80 110 L84 106 L88 110" />
    </>
  ),

  // ═══ LEGS (11 unique poses — corrected biomechanical knee & foot topology) ═

  // Pistol Squat (facing right: hips sat back, standing knee tracking FORWARD over planted flat foot!)
  pistol: (c) => (
    <>
      <Floor y={168} shadow={[92, 24]} />
      {/* Non-working straight leg extended forward with pointed toe */}
      <Leg hip={[74, 132]} knee={[114, 130]} ankle={[152, 126]} c={c} far foot={{ mode: 'pointed' }} />
      {/* Working standing leg: hip back (72,134) -> knee forward (104,128) -> flat planted foot (90,164) */}
      <Leg hip={[72, 134]} knee={[104, 128]} ankle={[90, 164]} c={c} foot={{ mode: 'flat', dir: 1, floorY: 168 }} />
      <SideTorso shoulder={[84, 93]} hip={[72, 133]} chest={6.6} waist={5.2} c={c} />
      <Head cx={88} cy={74} r={8.6} c={c} neck={[85, 91]} />
      <Arm shoulder={[86, 96]} elbow={[110, 98]} wrist={[134, 98]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[83, 99]} elbow={[108, 102]} wrist={[132, 102]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  // Bulgarian Split Squat (facing left: front foot flat, rear knee hovering, rear instep/toe-pad on bench)
  splitsquat: (c) => (
    <>
      <Floor y={168} shadow={[92, 42]} />
      <Box x={136} y={128} w={44} h={40} />
      <Leg hip={[106, 114]} knee={[122, 148]} ankle={[144, 124]} c={c} far foot={{ mode: 'toepad', dir: 1, floorY: 128, tx: 148 }} />
      <Leg hip={[102, 115]} knee={[68, 130]} ankle={[68, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[100, 74]} hip={[104, 115]} chest={6.8} waist={5.1} c={c} />
      <Head cx={98} cy={55} r={8.7} c={c} neck={[100, 72]} />
      <Arm shoulder={[106, 78]} elbow={[110, 98]} wrist={[110, 116]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[95, 78]} elbow={[91, 98]} wrist={[91, 116]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={91} y={120} horizontal />
      <Dumbbell x={110} y={120} horizontal />
    </>
  ),

  // Floor Split Squat (facing left: front foot flat, rear foot on clean toe-pad on floor)
  floor_split_squat: (c) => (
    <>
      <Floor y={168} shadow={[106, 52]} />
      <Leg hip={[106, 116]} knee={[120, 151]} ankle={[146, 161]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 168, tx: 148 }} />
      <Leg hip={[102, 117]} knee={[68, 131]} ankle={[68, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[100, 74]} hip={[104, 117]} chest={6.8} waist={5.1} c={c} />
      <Head cx={98} cy={55} r={8.7} c={c} neck={[100, 72]} />
      <Arm shoulder={[106, 78]} elbow={[112, 98]} wrist={[108, 114]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[95, 78]} elbow={[89, 98]} wrist={[93, 114]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  // Backpack Squats (facing left: balanced CoM over mid-foot, deep athletic squat, backpack on upper back)
  backpack_squat: (c) => (
    <>
      <Floor y={168} shadow={[88, 26]} />
      <Leg hip={[116, 132]} knee={[78, 128]} ankle={[92, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[111, 134]} knee={[72, 130]} ankle={[86, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[90, 92]} hip={[113, 133]} chest={6.7} waist={5.2} c={c} />
      <path
        d="M98 90 L116 86 L124 114 L106 118 Z"
        fill="currentColor"
        fillOpacity={0.2}
        stroke="currentColor"
        strokeWidth={2.1}
        strokeLinejoin="round"
        opacity={0.78}
      />
      <Head cx={83} cy={73} r={8.6} c={c} neck={[89, 90]} />
      <Arm shoulder={[88, 96]} elbow={[65, 102]} wrist={[44, 100]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  // Tempo Bodyweight Squat (facing left: balanced CoM over mid-foot, arms counterbalancing forward)
  squat: (c) => (
    <>
      <Floor y={168} shadow={[90, 26]} />
      <Leg hip={[118, 132]} knee={[80, 128]} ankle={[94, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[113, 134]} knee={[74, 130]} ankle={[88, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[92, 92]} hip={[115, 133]} chest={6.7} waist={5.2} c={c} />
      <Head cx={85} cy={73} r={8.6} c={c} neck={[91, 90]} />
      <Arm shoulder={[94, 95]} elbow={[70, 98]} wrist={[48, 96]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[90, 98]} elbow={[66, 102]} wrist={[44, 100]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  // Weighted Step-ups (driving onto high plyo box holding dumbbells, front foot flat on box, rear toe-pad pushing off)
  stepup: (c) => (
    <>
      <Floor y={168} shadow={[118, 52]} />
      <Box x={118} y={108} w={58} h={60} />
      <Leg hip={[96, 98]} knee={[90, 131]} ankle={[82, 161]} c={c} far foot={{ mode: 'toepad', dir: 1, floorY: 168, tx: 85 }} />
      <Leg hip={[100, 98]} knee={[124, 78]} ankle={[132, 104]} c={c} foot={{ mode: 'flat', dir: 1, floorY: 108 }} />
      <SideTorso shoulder={[98, 56]} hip={[98, 99]} chest={6.8} waist={5.1} c={c} />
      <Head cx={100} cy={38} r={8.6} c={c} neck={[99, 55]} />
      <Arm shoulder={[104, 60]} elbow={[110, 80]} wrist={[110, 98]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[93, 60]} elbow={[87, 80]} wrist={[87, 98]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={87} y={102} horizontal />
      <Dumbbell x={110} y={102} horizontal />
      <Cue d="M154 92 L154 74 M150 79 L154 74 L158 79" />
    </>
  ),

  // Dumbbell Romanian Deadlift (true hip hinge: nearly vertical shins, hips pushed far back, arms strictly vertical under gravity!)
  rdl: (c) => (
    <>
      <Floor y={168} shadow={[102, 24]} />
      <Leg hip={[128, 108]} knee={[108, 134]} ankle={[106, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[124, 109]} knee={[102, 135]} ankle={[100, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[78, 92]} hip={[126, 109]} chest={6.7} waist={5.0} c={c} />
      <Head cx={60} cy={86} r={8.6} c={c} neck={[75, 91]} />
      <Arm shoulder={[82, 94]} elbow={[82, 118]} wrist={[82, 141]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[77, 95]} elbow={[77, 119]} wrist={[77, 142]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={78} y={145} horizontal />
    </>
  ),

  // Single-Leg Hip Hinge (balanced airplane hinge, standing foot flat, rear leg horizontal to pointed toe)
  single_leg_hinge: (c) => (
    <>
      <Floor y={168} shadow={[100, 18]} />
      <Leg hip={[106, 102]} knee={[139, 101]} ankle={[170, 99]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[104, 104]} knee={[102, 135]} ankle={[100, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[62, 102]} hip={[105, 103]} chest={6.5} waist={4.8} c={c} />
      <Head cx={44} cy={100} r={8.4} c={c} neck={[59, 102]} />
      <Arm shoulder={[66, 104]} elbow={[68, 125]} wrist={[71, 145]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[62, 105]} elbow={[63, 126]} wrist={[65, 147]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  // Single-Leg Glute Bridge (supine on floor, hips driven high, working foot planted flat, free leg pointed up)
  glute_bridge: (c) => (
    <>
      <Floor y={166} shadow={[98, 56]} />
      <Head cx={40} cy={156} r={8.4} c={c} neck={[56, 156]} />
      <SideTorso shoulder={[58, 155]} hip={[112, 129]} chest={6.4} waist={5.0} c={c} />
      <Leg hip={[112, 128]} knee={[136, 104]} ankle={[158, 82]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[114, 131]} knee={[142, 132]} ankle={[144, 162]} c={c} foot={{ mode: 'flat', dir: 1, floorY: 166 }} />
      <Arm shoulder={[60, 157]} elbow={[82, 163]} wrist={[104, 164]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 166 }} />
      <Cue d="M98 118 L98 104 M94 109 L98 104 L102 109" />
    </>
  ),

  // Single-Leg Standing Calf Raise (crisp toe-pad perched on elevated step edge, high lifted heel!)
  calf: (c) => (
    <>
      <Floor y={176} shadow={[96, 48]} />
      <Box x={30} y={156} w={84} h={20} />
      {/* Free leg tucked cleanly behind ankle with pointed toe */}
      <Leg hip={[98, 102]} knee={[90, 130]} ankle={[78, 140]} c={c} far foot={{ mode: 'pointed' }} />
      {/* Working leg standing tall in full plantarflexion on step edge toe-pad */}
      <Leg hip={[100, 102]} knee={[100, 126]} ankle={[100, 148]} c={c} foot={{ mode: 'toepad', dir: 1, floorY: 156, tx: 106 }} />
      <SideTorso shoulder={[98, 54]} hip={[99, 102]} chest={6.7} waist={5.0} c={c} />
      <Head cx={100} cy={36} r={8.6} c={c} neck={[99, 53]} />
      <Arm shoulder={[95, 58]} elbow={[87, 80]} wrist={[90, 100]} c={c} hand={{ mode: 'open' }} />
      <Cue d="M134 150 L134 130 M130 135 L134 130 L138 135" />
    </>
  ),

  // Seated Bent-Knee Calf Raise (seated on bench, vertical shin, crisp toe-pad pressing on block with lifted heel)
  bent_knee_calf: (c) => (
    <>
      <Floor y={168} shadow={[106, 62]} />
      <Box x={44} y={118} w={56} h={50} />
      <Box x={126} y={156} w={36} h={12} />
      <SideTorso shoulder={[82, 68]} hip={[84, 114]} chest={6.8} waist={5.2} c={c} />
      <Head cx={84} cy={50} r={8.6} c={c} neck={[83, 66]} />
      <Leg hip={[86, 114]} knee={[130, 114]} ankle={[132, 147]} c={c} foot={{ mode: 'toepad', dir: 1, floorY: 156, tx: 138 }} />
      <Arm shoulder={[86, 74]} elbow={[106, 92]} wrist={[126, 98]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={128} y={100} horizontal={false} />
      <Cue d="M168 148 L168 130 M164 135 L168 130 L172 135" />
    </>
  ),

  // ═══ CORE & L-SIT PROGRESSION (10 unique poses) ════════════════════════════

  // Tier 1: Tuck L-sit (locked vertical arms on parallettes, knees tucked high toward chest)
  lsit_tuck: (c) => (
    <>
      <Floor y={168} shadow={[94, 24]} />
      <Parallette x={94} y={148} floorY={168} w={36} />
      <Arm shoulder={[98, 98]} elbow={[98, 123]} wrist={[98, 147]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[90, 98]} elbow={[90, 123]} wrist={[90, 147]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[92, 97]} hip={[94, 134]} chest={6.6} waist={5.1} c={c} />
      <Head cx={92} cy={78} r={8.6} c={c} neck={[92, 95]} />
      <Leg hip={[96, 132]} knee={[124, 112]} ankle={[116, 136]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[94, 134]} knee={[120, 116]} ankle={[112, 140]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 2: Full L-sit (crisp 90° horizontal legs to pointed toes, locked arms on parallettes)
  lsit_full: (c) => (
    <>
      <Floor y={168} shadow={[78, 24]} />
      <Parallette x={78} y={148} floorY={168} w={34} />
      <Arm shoulder={[82, 98]} elbow={[82, 123]} wrist={[82, 147]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[74, 98]} elbow={[74, 123]} wrist={[74, 147]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[76, 97]} hip={[78, 134]} chest={6.6} waist={5.1} c={c} />
      <Head cx={76} cy={78} r={8.6} c={c} neck={[76, 95]} />
      <Leg hip={[80, 132]} knee={[122, 132]} ankle={[160, 132]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[78, 135]} knee={[120, 135]} ankle={[158, 135]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Tier 3: V-sit Hold (hips pressed forward, straight legs compressed high above 45° with pointed toes)
  lsit_vsit: (c) => (
    <>
      <Floor y={168} shadow={[82, 24]} />
      <Parallette x={82} y={148} floorY={168} w={34} />
      <Arm shoulder={[78, 98]} elbow={[82, 123]} wrist={[86, 147]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[70, 98]} elbow={[74, 123]} wrist={[78, 147]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[72, 97]} hip={[84, 134]} chest={6.6} waist={5.1} c={c} />
      <Head cx={68} cy={78} r={8.6} c={c} neck={[71, 95]} />
      <Leg hip={[86, 132]} knee={[116, 100]} ankle={[142, 70]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[84, 134]} knee={[114, 103]} ankle={[140, 74]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Scapular Push-up + Hold (locked arms, protracted rounded upper back, toe-pads planted on floor)
  scap_pushup: (c) => (
    <>
      <Floor y={166} shadow={[116, 58]} />
      <Arm shoulder={[68, 118]} elbow={[68, 141]} wrist={[68, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[62, 118]} elbow={[62, 141]} wrist={[62, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <CurvedTorso d="M64 118 Q84 104 115 136" c={c} w={12.4} />
      <Head cx={44} cy={117} r={8.4} c={c} neck={[60, 118]} />
      <Leg hip={[116, 136]} knee={[143, 148]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[114, 138]} knee={[141, 149]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
      <Cue d="M84 102 L84 88 M80 93 L84 88 L88 93" />
    </>
  ),

  // Hollow Body Hold (low-back pinned cleanly on floor, arms extended overhead, straight legs hovering)
  hollow: (c) => (
    <>
      <Floor y={164} shadow={[98, 34]} />
      <Arm shoulder={[60, 138]} elbow={[43, 130]} wrist={[26, 122]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[58, 140]} elbow={[41, 133]} wrist={[24, 126]} c={c} hand={{ mode: 'open' }} />
      <CurvedTorso d="M58 140 Q94 162 128 148" c={c} w={12.2} />
      <Head cx={49} cy={127} r={8.2} c={c} neck={[58, 138]} />
      <Leg hip={[128, 147]} knee={[150, 139]} ankle={[170, 130]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[127, 150]} knee={[149, 142]} ankle={[170, 134]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // Hanging Knee Raises (consistent side-profile hang from bar, knees tucked tightly past 90°)
  hanging_knee: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[86, 72]} elbow={[86, 54]} wrist={[86, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[78, 72]} elbow={[78, 54]} wrist={[78, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[80, 72]} hip={[82, 116]} chest={6.6} waist={5.1} c={c} />
      <Head cx={88} cy={56} r={8.5} c={c} neck={[82, 70]} />
      <Leg hip={[84, 114]} knee={[122, 102]} ankle={[114, 132]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[82, 116]} knee={[118, 106]} ankle={[110, 136]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M104 156 Q130 152 134 126" />
    </>
  ),

  // Hanging Leg Raises (side-profile bar hang, straight horizontal legs raised cleanly to 90° L)
  legraise: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[84, 72]} elbow={[84, 54]} wrist={[84, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[76, 72]} elbow={[76, 54]} wrist={[76, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[78, 72]} hip={[80, 116]} chest={6.6} waist={5.1} c={c} />
      <Head cx={86} cy={56} r={8.5} c={c} neck={[80, 70]} />
      <Leg hip={[82, 114]} knee={[124, 114]} ankle={[160, 114]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[80, 117]} knee={[122, 117]} ankle={[158, 117]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M102 158 Q138 154 156 128" />
    </>
  ),

  // Reverse Crunches (supine on floor, hips & tucked knees curled upward off mat)
  reverse_crunch: (c) => (
    <>
      <Floor y={164} shadow={[82, 42]} />
      <Head cx={44} cy={154} r={8.3} c={c} neck={[59, 155]} />
      <CurvedTorso d="M60 156 Q94 160 118 136" c={c} w={12.2} />
      <Arm shoulder={[64, 157]} elbow={[88, 162]} wrist={[110, 162]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 164 }} />
      <Leg hip={[118, 136]} knee={[108, 108]} ankle={[132, 114]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[116, 138]} knee={[104, 111]} ankle={[128, 118]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M144 134 Q138 114 120 104" />
    </>
  ),

  // Dead Bugs (supine on floor, opposite arm overhead & opposite straight leg hovering)
  dead_bug: (c) => (
    <>
      <Floor y={164} shadow={[88, 42]} />
      <Head cx={46} cy={154} r={8.3} c={c} neck={[60, 155]} />
      <SideTorso shoulder={[62, 156]} hip={[112, 156]} chest={6.2} waist={5.2} c={c} />
      {/* Opposite extended arm & leg hovering */}
      <Arm shoulder={[64, 154]} elbow={[44, 144]} wrist={[24, 138]} c={c} far hand={{ mode: 'open' }} />
      <Leg hip={[113, 154]} knee={[142, 149]} ankle={[168, 145]} c={c} far foot={{ mode: 'pointed' }} />
      {/* Vertical arm & 90° tabletop leg */}
      <Arm shoulder={[68, 152]} elbow={[68, 130]} wrist={[68, 108]} c={c} hand={{ mode: 'open' }} />
      <Leg hip={[112, 152]} knee={[112, 125]} ankle={[136, 125]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // High Plank Support (braced straight-arm hollow plank, flat palms & grounded toe-pads)
  high_plank: (c) => (
    <>
      <Floor y={166} shadow={[116, 58]} />
      <Arm shoulder={[68, 116]} elbow={[68, 140]} wrist={[68, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[60, 116]} elbow={[60, 140]} wrist={[60, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[62, 115]} hip={[115, 135]} chest={6.6} waist={4.8} c={c} />
      <Head cx={42} cy={109} r={8.5} c={c} neck={[58, 114]} />
      <Leg hip={[116, 135]} knee={[143, 147]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[114, 136]} knee={[141, 148]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  // ═══ PREHAB & MOBILITY (3 unique poses + rest) ═════════════════════════════

  // Wrist & Elbow Mobility (quadrupedal kneeling gentle forward lean over flat planted hands)
  wrist_prep: (c) => (
    <>
      <Floor y={166} shadow={[110, 52]} />
      <Arm shoulder={[66, 116]} elbow={[69, 140]} wrist={[74, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[58, 116]} elbow={[61, 140]} wrist={[66, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[60, 115]} hip={[116, 118]} chest={6.5} waist={5.0} c={c} />
      <Head cx={40} cy={109} r={8.4} c={c} neck={[56, 114]} />
      <Leg hip={[117, 118]} knee={[122, 159]} ankle={[152, 162]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[114, 120]} knee={[118, 160]} ankle={[148, 163]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M52 151 Q68 141 82 151" />
    </>
  ),

  // Wall Slides (standing back against right wall, planted flat feet, forearms sliding up wall)
  wall_slide: (c) => (
    <>
      <Floor y={168} shadow={[102, 22]} />
      <Wall x={128} y1={18} y2={168} side="right" />
      <Leg hip={[108, 116]} knee={[105, 141]} ankle={[102, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[104, 116]} knee={[100, 141]} ankle={[96, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[106, 70]} hip={[106, 116]} chest={6.6} waist={5.0} c={c} />
      <Head cx={104} cy={50} r={8.6} c={c} neck={[106, 68]} />
      <Arm shoulder={[110, 74]} elbow={[120, 58]} wrist={[121, 34]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[106, 74]} elbow={[116, 60]} wrist={[117, 36]} c={c} hand={{ mode: 'open' }} />
      <Cue d="M84 52 L84 32 M80 37 L84 32 L88 37" />
    </>
  ),

  // Prone Y-T-W Raises (face down on floor, straight arms lifted overhead in clean Y)
  prone_ytw: (c) => (
    <>
      <Floor y={162} shadow={[112, 58]} />
      <SideTorso shoulder={[70, 144]} hip={[122, 153]} chest={6.3} waist={4.8} c={c} />
      <Head cx={54} cy={138} r={8.3} c={c} neck={[67, 143]} />
      <Arm shoulder={[72, 142]} elbow={[50, 124]} wrist={[30, 108]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[70, 145]} elbow={[46, 129]} wrist={[26, 115]} c={c} hand={{ mode: 'open' }} />
      <Leg hip={[122, 151]} knee={[148, 155]} ankle={[172, 158]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[122, 154]} knee={[148, 157]} ankle={[172, 160]} c={c} foot={{ mode: 'pointed' }} />
      <Cue d="M36 102 L36 92 M32 96 L36 92 L40 96" />
    </>
  ),

  // Rest (calm seated athletic silhouette on plyo box with subtle breathing arc)
  rest: (c) => (
    <>
      <Floor y={168} shadow={[100, 40]} />
      <Box x={66} y={128} w={68} h={40} />
      <FrontTorso cx={100} topY={78} botY={126} shW={16} hipW={10} c={c} />
      <Head cx={100} cy={59} r={8.8} c={c} neck={[100, 77]} />
      <Arm shoulder={[84, 83]} elbow={[74, 105]} wrist={[82, 125]} c={c} hand={{ mode: 'open' }} />
      <Arm shoulder={[116, 83]} elbow={[126, 105]} wrist={[118, 125]} c={c} hand={{ mode: 'open' }} />
      <Leg hip={[92, 126]} knee={[85, 145]} ankle={[85, 164]} c={c} foot={{ mode: 'front', floorY: 168 }} />
      <Leg hip={[108, 126]} knee={[115, 145]} ankle={[115, 164]} c={c} far foot={{ mode: 'front', floorY: 168 }} />
      <Cue d="M82 44 Q100 34 118 44" />
    </>
  ),
};

// ── Dynamic Movement Start Frames (2-Frame Rep Transitions) ──────────────────
// Every dynamic exercise has a paired anatomical Start frame using the exact
// same apparatus & floor coordinates so the athlete transitions smoothly
// between Start and Peak via compositor-only opacity crossfading.
// Pure isometric holds (handstands, planches, front levers, L-sits, hollow,
// high plank, ring support, prone lat hold, rest) remain intentionally static.
export const POSE_START_FRAMES = {
  // ═══ HSPU / PIKE (4) ═══
  hspu_pike: (c) => (
    <>
      <Floor y={168} shadow={[64, 24]} />
      <Box x={138} y={118} w={42} h={50} />
      <Arm shoulder={[68, 114]} elbow={[68, 140]} wrist={[68, 166]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Arm shoulder={[62, 114]} elbow={[62, 140]} wrist={[62, 166]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[65, 113]} hip={[100, 72]} chest={6.6} waist={4.9} c={c} />
      <Head cx={54} cy={128} r={8.3} c={c} neck={[63, 115]} />
      <Leg hip={[101, 73]} knee={[125, 92]} ankle={[145, 111]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 118, tx: 147 }} />
      <Leg hip={[99, 74]} knee={[122, 94]} ankle={[142, 111]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 118, tx: 144 }} />
    </>
  ),

  hspu_wall_back: (c) => (
    <>
      <Floor y={168} shadow={[98, 24]} />
      <Wall x={144} y1={18} y2={168} side="right" />
      <Arm shoulder={[106, 117]} elbow={[104, 142]} wrist={[102, 166]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Arm shoulder={[98, 117]} elbow={[96, 142]} wrist={[94, 166]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[102, 116]} hip={[116, 75]} chest={6.6} waist={5.0} c={c} />
      <Head cx={95} cy={130} r={8.3} c={c} neck={[102, 118]} />
      <Leg hip={[117, 75]} knee={[130, 50]} ankle={[140, 27]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[115, 75]} knee={[128, 50]} ankle={[138, 27]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  hspu_wall_chest: (c) => (
    <>
      <Floor y={168} shadow={[84, 24]} />
      <Wall x={56} y1={18} y2={168} side="left" />
      <Parallette x={84} y={152} floorY={168} w={32} />
      <Arm shoulder={[84, 108]} elbow={[86, 130]} wrist={[88, 151]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[77, 108]} elbow={[79, 130]} wrist={[80, 151]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[80, 107]} hip={[73, 68]} chest={6.6} waist={4.9} c={c} />
      <Head cx={81} cy={122} r={8.3} c={c} neck={[80, 108]} />
      <Leg hip={[74, 68]} knee={[66, 44]} ankle={[61, 22]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[72, 68]} knee={[64, 44]} ankle={[59, 21]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  hspu_freestanding: (c) => (
    <>
      <Floor y={168} shadow={[100, 34]} />
      <Arm shoulder={[84, 114]} elbow={[77, 140]} wrist={[72, 166]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Arm shoulder={[116, 114]} elbow={[123, 140]} wrist={[128, 166]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 168 }} />
      <FrontTorso cx={100} topY={68} botY={116} shW={10} hipW={16} c={c} />
      <Head cx={100} cy={131} r={8.5} c={c} neck={[100, 117]} />
      <Leg hip={[95, 69]} knee={[95, 44]} ankle={[95, 20]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[105, 69]} knee={[105, 44]} ankle={[105, 20]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // ═══ PUSH STRENGTH & RINGS (10) ═══
  pushup: (c) => (
    <>
      <Floor y={166} shadow={[116, 58]} />
      <Arm shoulder={[68, 138]} elbow={[87, 146]} wrist={[68, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[62, 139]} elbow={[82, 147]} wrist={[62, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[64, 138]} hip={[116, 147]} chest={6.6} waist={4.8} c={c} />
      <Head cx={44} cy={135} r={8.5} c={c} neck={[60, 138]} />
      <Leg hip={[117, 147]} knee={[143, 153]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[115, 148]} knee={[141, 154]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  weighted_pushup: (c) => (
    <>
      <Floor y={166} shadow={[116, 58]} />
      <Arm shoulder={[68, 138]} elbow={[87, 146]} wrist={[68, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[62, 139]} elbow={[82, 147]} wrist={[62, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[64, 138]} hip={[116, 147]} chest={6.6} waist={4.8} c={c} />
      <path
        d="M68 130 L101 136 L98 145 L65 139 Z"
        fill="currentColor"
        fillOpacity={0.2}
        stroke="currentColor"
        strokeWidth={2.1}
        strokeLinejoin="round"
        opacity={0.78}
      />
      <Head cx={44} cy={135} r={8.5} c={c} neck={[60, 138]} />
      <Leg hip={[117, 147]} knee={[143, 153]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[115, 148]} knee={[141, 154]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  close_grip_pushup: (c) => (
    <>
      <Floor y={166} shadow={[118, 58]} />
      <Arm shoulder={[72, 118]} elbow={[74, 141]} wrist={[76, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[66, 118]} elbow={[68, 141]} wrist={[70, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[68, 118]} hip={[116, 136]} chest={6.5} waist={4.8} c={c} />
      <Head cx={48} cy={111} r={8.5} c={c} neck={[64, 117]} />
      <Leg hip={[117, 136]} knee={[143, 148]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[115, 137]} knee={[141, 149]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  diamond_pushup: (c) => (
    <>
      <Floor y={166} shadow={[114, 58]} />
      <polygon
        points="68,162 77,166 68,170 59,166"
        fill="currentColor"
        fillOpacity={0.22}
        stroke="currentColor"
        strokeWidth={1.7}
        opacity={0.72}
      />
      <Arm shoulder={[70, 116]} elbow={[71, 140]} wrist={[71, 164]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[63, 117]} elbow={[64, 140]} wrist={[65, 164]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[65, 116]} hip={[115, 135]} chest={6.6} waist={4.8} c={c} />
      <Head cx={45} cy={109} r={8.5} c={c} neck={[61, 115]} />
      <Leg hip={[116, 135]} knee={[143, 147]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[114, 136]} knee={[141, 148]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  deficitpushup: (c) => (
    <>
      <Floor y={168} shadow={[118, 56]} />
      <Parallette x={68} y={138} floorY={168} w={36} />
      <Arm shoulder={[70, 96]} elbow={[71, 117]} wrist={[72, 137]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[63, 96]} elbow={[64, 117]} wrist={[64, 137]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[65, 96]} hip={[115, 127]} chest={6.5} waist={4.8} c={c} />
      <Head cx={47} cy={86} r={8.4} c={c} neck={[61, 95]} />
      <Leg hip={[116, 127]} knee={[142, 144]} ankle={[166, 161]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 168, tx: 168 }} />
      <Leg hip={[114, 129]} knee={[140, 145]} ankle={[163, 161]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 168, tx: 165 }} />
    </>
  ),

  ring_pushup_elev: (c) => (
    <>
      <Floor y={168} shadow={[110, 56]} />
      <Ring x={70} y={124} topX={70} topY={14} r={7.8} far />
      <Ring x={58} y={128} topX={58} topY={14} r={8.2} />
      <Box x={142} y={114} w={40} h={54} />
      <Arm shoulder={[68, 86]} elbow={[69, 105]} wrist={[70, 124]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[60, 88]} elbow={[59, 108]} wrist={[58, 128]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[62, 87]} hip={[112, 98]} chest={6.5} waist={4.8} c={c} />
      <Head cx={43} cy={83} r={8.4} c={c} neck={[58, 87]} />
      <Leg hip={[113, 98]} knee={[134, 103]} ankle={[152, 107]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 114, tx: 154 }} />
      <Leg hip={[112, 100]} knee={[133, 105]} ankle={[150, 108]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 114, tx: 152 }} />
    </>
  ),

  pppu: (c) => (
    <>
      <Floor y={166} shadow={[118, 56]} />
      <Cue d="M102 163 L102 120" />
      <Arm shoulder={[72, 114]} elbow={[88, 139]} wrist={[104, 164]} c={c} far hand={{ mode: 'flat', dir: 1, floorY: 166 }} />
      <Arm shoulder={[66, 114]} elbow={[82, 139]} wrist={[98, 164]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 166 }} />
      <SideTorso shoulder={[68, 113]} hip={[116, 134]} chest={6.6} waist={4.8} c={c} />
      <Head cx={48} cy={104} r={8.4} c={c} neck={[64, 112]} />
      <Leg hip={[117, 134]} knee={[143, 147]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[115, 135]} knee={[141, 148]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  ringdip: (c) => (
    <>
      <Ring x={64} y={102} topX={64} topY={14} r={8.2} />
      <Ring x={136} y={102} topX={136} topY={14} r={8.2} />
      <Arm shoulder={[82, 64]} elbow={[73, 83]} wrist={[64, 102]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[118, 64]} elbow={[127, 83]} wrist={[136, 102]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={60} botY={108} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={41} r={8.8} c={c} neck={[100, 59]} />
      <Leg hip={[94, 107]} knee={[94, 136]} ankle={[94, 162]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 107]} knee={[106, 136]} ankle={[106, 162]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  dip: (c) => (
    <>
      <Floor y={174} shadow={[100, 52]} />
      <g stroke="currentColor" opacity={0.5} strokeLinecap="round">
        <line x1={44} y1={108} x2={78} y2={108} strokeWidth={3.4} />
        <line x1={122} y1={108} x2={156} y2={108} strokeWidth={3.4} />
        <line x1={54} y1={108} x2={54} y2={174} strokeWidth={2.4} />
        <line x1={146} y1={108} x2={146} y2={174} strokeWidth={2.4} />
      </g>
      <Arm shoulder={[82, 68]} elbow={[74, 88]} wrist={[66, 108]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[118, 68]} elbow={[126, 88]} wrist={[134, 108]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={64} botY={110} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={45} r={8.8} c={c} neck={[100, 63]} />
      <Leg hip={[94, 109]} knee={[94, 136]} ankle={[95, 160]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 109]} knee={[106, 136]} ankle={[105, 160]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  chairdip: (c) => (
    <>
      <Floor y={168} shadow={[106, 62]} />
      <Chair x={122} seatY={122} floorY={168} />
      <Arm shoulder={[114, 80]} elbow={[120, 101]} wrist={[126, 121]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[109, 81]} elbow={[116, 101]} wrist={[122, 121]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[109, 80]} hip={[103, 120]} chest={6.6} waist={5.1} c={c} />
      <Head cx={104} cy={61} r={8.6} c={c} neck={[108, 78]} />
      <Leg hip={[104, 120]} knee={[74, 142]} ankle={[44, 165]} c={c} far foot={{ mode: 'flexed', dir: -1, floorY: 168 }} />
      <Leg hip={[101, 121]} knee={[70, 143]} ankle={[40, 165]} c={c} foot={{ mode: 'flexed', dir: -1, floorY: 168 }} />
    </>
  ),

  // ═══ PULL STRENGTH & ISOLATION (16) ═══
  muscleup: (c) => (
    <>
      <OverheadBar y={98} />
      <Arm shoulder={[84, 114]} elbow={[64, 124]} wrist={[72, 98]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[116, 114]} elbow={[136, 124]} wrist={[128, 98]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={110} botY={154} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={90} r={8.8} c={c} neck={[100, 108]} />
      <Leg hip={[94, 153]} knee={[94, 172]} ankle={[95, 190]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 153]} knee={[106, 172]} ankle={[105, 190]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  explosive_pullup: (c) => (
    <>
      <OverheadBar y={58} />
      <Arm shoulder={[84, 96]} elbow={[78, 77]} wrist={[72, 58]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[116, 96]} elbow={[122, 77]} wrist={[128, 58]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={94} botY={140} shW={16.5} hipW={10} c={c} />
      <Head cx={100} cy={76} r={8.8} c={c} neck={[100, 93]} />
      <Leg hip={[94, 139]} knee={[94, 162]} ankle={[94, 184]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 139]} knee={[106, 162]} ankle={[106, 184]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  weighted_pullup: (c) => (
    <>
      <OverheadBar y={46} />
      <Arm shoulder={[84, 86]} elbow={[78, 66]} wrist={[72, 46]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[116, 86]} elbow={[122, 66]} wrist={[128, 46]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={84} botY={130} shW={16.5} hipW={10} c={c} />
      <Head cx={100} cy={66} r={8.8} c={c} neck={[100, 83]} />
      <Leg hip={[93, 129]} knee={[89, 156]} ankle={[92, 182]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[107, 129]} knee={[111, 156]} ankle={[108, 182]} c={c} foot={{ mode: 'pointed' }} />
      <g stroke="currentColor" opacity={0.78}>
        <line x1={100} y1={130} x2={100} y2={146} strokeWidth={2.2} />
        <circle cx={100} cy={156} r={10} fill="currentColor" fillOpacity={0.2} strokeWidth={2.3} />
        <circle cx={100} cy={156} r={2.5} fill="currentColor" stroke="none" />
      </g>
    </>
  ),

  pullup: (c) => (
    <>
      <OverheadBar y={46} />
      <Arm shoulder={[84, 86]} elbow={[76, 66]} wrist={[68, 46]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[116, 86]} elbow={[124, 66]} wrist={[132, 46]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={84} botY={132} shW={16.5} hipW={10} c={c} />
      <Head cx={100} cy={66} r={8.8} c={c} neck={[100, 83]} />
      <Leg hip={[94, 131]} knee={[94, 158]} ankle={[94, 184]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 131]} knee={[106, 158]} ankle={[106, 184]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  chinup: (c) => (
    <>
      <OverheadBar y={46} />
      <Arm shoulder={[85, 86]} elbow={[84, 66]} wrist={[84, 46]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[115, 86]} elbow={[116, 66]} wrist={[116, 46]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={84} botY={132} shW={16} hipW={10} c={c} />
      <Head cx={100} cy={66} r={8.8} c={c} neck={[100, 83]} />
      <Leg hip={[94, 131]} knee={[93, 158]} ankle={[95, 184]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[106, 131]} knee={[107, 158]} ankle={[105, 184]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  flrow: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[78, 98]} elbow={[81, 67]} wrist={[84, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[70, 98]} elbow={[73, 67]} wrist={[76, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[71, 99]} hip={[120, 99]} chest={6.6} waist={5.0} c={c} />
      <Head cx={52} cy={98} r={8.4} c={c} neck={[68, 99]} />
      <Leg hip={[120, 97]} knee={[136, 84]} ankle={[152, 102]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[118, 99]} knee={[133, 88]} ankle={[149, 106]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  ringrow: (c) => (
    <>
      <Floor y={168} shadow={[160, 22]} />
      <Ring x={82} y={80} topX={74} topY={14} r={7.8} far />
      <Ring x={70} y={84} topX={62} topY={14} r={8.2} />
      <Arm shoulder={[74, 124]} elbow={[78, 102]} wrist={[82, 80]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[68, 128]} elbow={[69, 106]} wrist={[70, 84]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[70, 126]} hip={[118, 147]} chest={6.6} waist={4.9} c={c} />
      <Head cx={51} cy={118} r={8.5} c={c} neck={[66, 125]} />
      <Leg hip={[119, 147]} knee={[142, 156]} ankle={[164, 165]} c={c} far foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
      <Leg hip={[117, 149]} knee={[140, 157]} ankle={[161, 165]} c={c} foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
    </>
  ),

  feet_elev_row: (c) => (
    <>
      <Floor y={168} shadow={[118, 52]} />
      <Ring x={80} y={76} topX={76} topY={14} r={7.8} far />
      <Ring x={68} y={80} topX={64} topY={14} r={8.2} />
      <Box x={144} y={108} w={38} h={60} />
      <Arm shoulder={[76, 126]} elbow={[78, 101]} wrist={[80, 76]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[68, 128]} elbow={[68, 104]} wrist={[68, 80]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[70, 127]} hip={[116, 118]} chest={6.6} waist={4.9} c={c} />
      <Head cx={50} cy={130} r={8.5} c={c} neck={[66, 127]} />
      <Leg hip={[117, 118]} knee={[138, 111]} ankle={[158, 105]} c={c} far foot={{ mode: 'flexed', dir: 1, floorY: 108 }} />
      <Leg hip={[116, 120]} knee={[136, 112]} ankle={[155, 105]} c={c} foot={{ mode: 'flexed', dir: 1, floorY: 108 }} />
    </>
  ),

  rear_delt_row: (c) => (
    <>
      <Floor y={168} shadow={[148, 22]} />
      <Ring x={76} y={72} topX={42} topY={14} r={7.8} far />
      <Ring x={64} y={76} topX={30} topY={14} r={8.2} />
      <Arm shoulder={[106, 98]} elbow={[91, 85]} wrist={[76, 72]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[100, 102]} elbow={[82, 89]} wrist={[64, 76]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[102, 100]} hip={[128, 136]} chest={6.6} waist={4.9} c={c} />
      <Head cx={92} cy={84} r={8.5} c={c} neck={[100, 98]} />
      <Leg hip={[129, 136]} knee={[142, 151]} ankle={[154, 165]} c={c} far foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
      <Leg hip={[126, 138]} knee={[139, 152]} ankle={[150, 165]} c={c} foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
    </>
  ),

  reardeltfly: (c) => (
    <>
      <Floor y={168} shadow={[100, 32]} />
      <Ring x={84} y={86} topX={58} topY={14} r={7.8} />
      <Ring x={116} y={86} topX={142} topY={14} r={7.8} />
      <Arm shoulder={[84, 88]} elbow={[84, 87]} wrist={[84, 86]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[116, 88]} elbow={[116, 87]} wrist={[116, 86]} c={c} hand={{ mode: 'grip' }} />
      <FrontTorso cx={100} topY={84} botY={128} shW={16.5} hipW={10} c={c} />
      <Head cx={100} cy={65} r={8.8} c={c} neck={[100, 83]} />
      <Leg hip={[94, 127]} knee={[91, 146]} ankle={[88, 164]} c={c} far foot={{ mode: 'front', floorY: 168 }} />
      <Leg hip={[106, 127]} knee={[109, 146]} ankle={[112, 164]} c={c} foot={{ mode: 'front', floorY: 168 }} />
    </>
  ),

  backpack_row: (c) => (
    <>
      <Floor y={168} shadow={[114, 24]} />
      <Leg hip={[124, 112]} knee={[117, 138]} ankle={[118, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[120, 113]} knee={[111, 139]} ankle={[112, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[78, 92]} hip={[122, 112]} chest={6.6} waist={5.0} c={c} />
      <Head cx={60} cy={83} r={8.5} c={c} neck={[75, 91]} />
      <rect
        x={66}
        y={138}
        width={25}
        height={23}
        rx={5}
        fill="currentColor"
        fillOpacity={0.2}
        stroke="currentColor"
        strokeWidth={2.1}
        opacity={0.78}
      />
      <Arm shoulder={[82, 94]} elbow={[82, 118]} wrist={[82, 140]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[77, 96]} elbow={[77, 119]} wrist={[77, 140]} c={c} hand={{ mode: 'grip' }} />
    </>
  ),

  ring_curl: (c) => (
    <>
      <Floor y={168} shadow={[152, 22]} />
      <Ring x={76} y={64} topX={42} topY={14} r={7.8} far />
      <Ring x={66} y={68} topX={32} topY={14} r={8.2} />
      <Arm shoulder={[106, 98]} elbow={[91, 81]} wrist={[76, 64]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[100, 102]} elbow={[83, 85]} wrist={[66, 68]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[102, 100]} hip={[128, 136]} chest={6.6} waist={4.9} c={c} />
      <Head cx={94} cy={82} r={8.5} c={c} neck={[101, 98]} />
      <Leg hip={[129, 136]} knee={[142, 151]} ankle={[154, 165]} c={c} far foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
      <Leg hip={[126, 138]} knee={[139, 152]} ankle={[150, 165]} c={c} foot={{ mode: 'flexed', dir: 1, floorY: 168 }} />
    </>
  ),

  curl: (c) => (
    <>
      <Floor y={168} shadow={[100, 28]} />
      <Leg hip={[93, 114]} knee={[91, 139]} ankle={[89, 164]} c={c} far foot={{ mode: 'front', floorY: 168 }} />
      <Leg hip={[107, 114]} knee={[109, 139]} ankle={[111, 164]} c={c} foot={{ mode: 'front', floorY: 168 }} />
      <FrontTorso cx={100} topY={66} botY={115} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={47} r={8.8} c={c} neck={[100, 65]} />
      <Arm shoulder={[83, 70]} elbow={[75, 96]} wrist={[72, 120]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[117, 70]} elbow={[125, 96]} wrist={[128, 120]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={71} y={124} horizontal />
      <Dumbbell x={129} y={124} horizontal />
    </>
  ),

  iso_curl: (c) => (
    <>
      <Floor y={168} shadow={[100, 28]} />
      <Leg hip={[93, 114]} knee={[91, 139]} ankle={[89, 164]} c={c} far foot={{ mode: 'front', floorY: 168 }} />
      <Leg hip={[107, 114]} knee={[109, 139]} ankle={[111, 164]} c={c} foot={{ mode: 'front', floorY: 168 }} />
      <FrontTorso cx={100} topY={66} botY={115} shW={17} hipW={10} c={c} />
      <Head cx={100} cy={47} r={8.8} c={c} neck={[100, 65]} />
      <Arm shoulder={[83, 70]} elbow={[76, 97]} wrist={[92, 116]} c={c} hand={{ mode: 'grip' }} />
      <Arm shoulder={[117, 70]} elbow={[118, 97]} wrist={[95, 113]} c={c} far hand={{ mode: 'grip' }} />
    </>
  ),

  facepull: (c) => (
    <>
      <Floor y={168} shadow={[118, 28]} />
      <g stroke="currentColor" opacity={0.54} strokeLinecap="round">
        <line x1={22} y1={42} x2={22} y2={92} strokeWidth={3} />
        <line x1={22} y1={66} x2={64} y2={66} strokeWidth={2.1} />
        <line x1={22} y1={66} x2={64} y2={72} strokeWidth={2.1} />
      </g>
      <Leg hip={[116, 114]} knee={[106, 139]} ankle={[102, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[120, 114]} knee={[127, 140]} ankle={[133, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[112, 72]} hip={[118, 114]} chest={6.8} waist={5.1} c={c} />
      <Head cx={107} cy={52} r={8.6} c={c} neck={[111, 70]} />
      <Arm shoulder={[114, 72]} elbow={[90, 69]} wrist={[66, 66]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[112, 76]} elbow={[88, 74]} wrist={[65, 72]} c={c} hand={{ mode: 'grip' }} />
    </>
  ),

  prone_w_raise: (c) => (
    <>
      <Floor y={162} shadow={[110, 60]} />
      <SideTorso shoulder={[66, 152]} hip={[118, 156]} chest={6.3} waist={4.8} c={c} />
      <Head cx={48} cy={150} r={8.3} c={c} neck={[63, 152]} />
      <Arm shoulder={[68, 152]} elbow={[84, 155]} wrist={[62, 158]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[66, 154]} elbow={[82, 157]} wrist={[58, 160]} c={c} hand={{ mode: 'open' }} />
      <Leg hip={[118, 155]} knee={[146, 157]} ankle={[171, 159]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[118, 157]} knee={[146, 158]} ankle={[171, 160]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // ═══ LEGS (11) ═══
  pistol: (c) => (
    <>
      <Floor y={168} shadow={[92, 24]} />
      <Leg hip={[90, 108]} knee={[122, 120]} ankle={[152, 134]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[88, 108]} knee={[91, 136]} ankle={[90, 164]} c={c} foot={{ mode: 'flat', dir: 1, floorY: 168 }} />
      <SideTorso shoulder={[90, 62]} hip={[88, 108]} chest={6.6} waist={5.2} c={c} />
      <Head cx={92} cy={43} r={8.6} c={c} neck={[91, 60]} />
      <Arm shoulder={[92, 66]} elbow={[114, 72]} wrist={[136, 76]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[89, 68]} elbow={[111, 75]} wrist={[133, 79]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  splitsquat: (c) => (
    <>
      <Floor y={168} shadow={[92, 42]} />
      <Box x={136} y={128} w={44} h={40} />
      <Leg hip={[98, 94]} knee={[122, 118]} ankle={[144, 124]} c={c} far foot={{ mode: 'toepad', dir: 1, floorY: 128, tx: 148 }} />
      <Leg hip={[94, 95]} knee={[78, 128]} ankle={[68, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[94, 52]} hip={[96, 95]} chest={6.8} waist={5.1} c={c} />
      <Head cx={92} cy={34} r={8.7} c={c} neck={[94, 51]} />
      <Arm shoulder={[100, 56]} elbow={[104, 78]} wrist={[104, 98]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[89, 56]} elbow={[85, 78]} wrist={[85, 98]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={85} y={102} horizontal />
      <Dumbbell x={104} y={102} horizontal />
    </>
  ),

  floor_split_squat: (c) => (
    <>
      <Floor y={168} shadow={[106, 52]} />
      <Leg hip={[102, 96]} knee={[124, 129]} ankle={[146, 161]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 168, tx: 148 }} />
      <Leg hip={[98, 97]} knee={[80, 130]} ankle={[68, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[98, 54]} hip={[100, 97]} chest={6.8} waist={5.1} c={c} />
      <Head cx={96} cy={36} r={8.7} c={c} neck={[98, 52]} />
      <Arm shoulder={[104, 58]} elbow={[110, 80]} wrist={[106, 98]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[93, 58]} elbow={[87, 80]} wrist={[91, 98]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  backpack_squat: (c) => (
    <>
      <Floor y={168} shadow={[88, 26]} />
      <Leg hip={[94, 108]} knee={[92, 136]} ankle={[92, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[88, 109]} knee={[86, 137]} ankle={[86, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[90, 62]} hip={[91, 109]} chest={6.7} waist={5.2} c={c} />
      <path
        d="M96 62 L113 62 L113 92 L96 92 Z"
        fill="currentColor"
        fillOpacity={0.2}
        stroke="currentColor"
        strokeWidth={2.1}
        strokeLinejoin="round"
        opacity={0.78}
      />
      <Head cx={88} cy={43} r={8.6} c={c} neck={[90, 60]} />
      <Arm shoulder={[88, 68]} elbow={[82, 90]} wrist={[80, 110]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  squat: (c) => (
    <>
      <Floor y={168} shadow={[90, 26]} />
      <Leg hip={[96, 108]} knee={[94, 136]} ankle={[94, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[90, 109]} knee={[88, 137]} ankle={[88, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[92, 62]} hip={[93, 109]} chest={6.7} waist={5.2} c={c} />
      <Head cx={90} cy={43} r={8.6} c={c} neck={[92, 60]} />
      <Arm shoulder={[94, 67]} elbow={[90, 90]} wrist={[88, 112]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[90, 69]} elbow={[86, 92]} wrist={[84, 114]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  stepup: (c) => (
    <>
      <Floor y={168} shadow={[118, 52]} />
      <Box x={118} y={108} w={58} h={60} />
      <Leg hip={[86, 114]} knee={[84, 139]} ankle={[82, 164]} c={c} far foot={{ mode: 'flat', dir: 1, floorY: 168 }} />
      <Leg hip={[90, 114]} knee={[116, 86]} ankle={[132, 104]} c={c} foot={{ mode: 'flat', dir: 1, floorY: 108 }} />
      <SideTorso shoulder={[92, 70]} hip={[88, 114]} chest={6.8} waist={5.1} c={c} />
      <Head cx={94} cy={52} r={8.6} c={c} neck={[93, 69]} />
      <Arm shoulder={[98, 74]} elbow={[102, 94]} wrist={[102, 112]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[86, 74]} elbow={[82, 94]} wrist={[82, 112]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={82} y={116} horizontal />
      <Dumbbell x={102} y={116} horizontal />
    </>
  ),

  rdl: (c) => (
    <>
      <Floor y={168} shadow={[102, 24]} />
      <Leg hip={[108, 106]} knee={[106, 135]} ankle={[106, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[102, 107]} knee={[100, 136]} ankle={[100, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[104, 60]} hip={[105, 107]} chest={6.7} waist={5.0} c={c} />
      <Head cx={102} cy={41} r={8.6} c={c} neck={[104, 59]} />
      <Arm shoulder={[104, 66]} elbow={[98, 90]} wrist={[94, 112]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[100, 67]} elbow={[94, 91]} wrist={[90, 113]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={92} y={117} horizontal />
    </>
  ),

  single_leg_hinge: (c) => (
    <>
      <Floor y={168} shadow={[100, 18]} />
      <Leg hip={[105, 106]} knee={[114, 134]} ankle={[122, 158]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[102, 106]} knee={[101, 135]} ankle={[100, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[101, 60]} hip={[103, 106]} chest={6.5} waist={4.8} c={c} />
      <Head cx={99} cy={41} r={8.4} c={c} neck={[101, 59]} />
      <Arm shoulder={[103, 66]} elbow={[99, 88]} wrist={[96, 109]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[99, 67]} elbow={[95, 89]} wrist={[92, 110]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  glute_bridge: (c) => (
    <>
      <Floor y={166} shadow={[98, 56]} />
      <Head cx={40} cy={156} r={8.4} c={c} neck={[56, 156]} />
      <SideTorso shoulder={[58, 157]} hip={[112, 157]} chest={6.4} waist={5.0} c={c} />
      <Leg hip={[112, 155]} knee={[136, 130]} ankle={[158, 108]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[114, 157]} knee={[136, 134]} ankle={[144, 162]} c={c} foot={{ mode: 'flat', dir: 1, floorY: 166 }} />
      <Arm shoulder={[60, 158]} elbow={[82, 163]} wrist={[104, 164]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 166 }} />
    </>
  ),

  calf: (c) => (
    <>
      <Floor y={176} shadow={[96, 48]} />
      <Box x={30} y={156} w={84} h={20} />
      <Leg hip={[98, 114]} knee={[90, 142]} ankle={[78, 152]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[100, 114]} knee={[100, 137]} ankle={[100, 158]} c={c} foot={{ mode: 'flat', dir: 1, floorY: 161 }} />
      <SideTorso shoulder={[98, 66]} hip={[99, 114]} chest={6.7} waist={5.0} c={c} />
      <Head cx={100} cy={48} r={8.6} c={c} neck={[99, 65]} />
      <Arm shoulder={[95, 70]} elbow={[87, 92]} wrist={[90, 112]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  bent_knee_calf: (c) => (
    <>
      <Floor y={168} shadow={[106, 62]} />
      <Box x={44} y={118} w={56} h={50} />
      <Box x={126} y={156} w={36} h={12} />
      <SideTorso shoulder={[82, 68]} hip={[84, 114]} chest={6.8} waist={5.2} c={c} />
      <Head cx={84} cy={50} r={8.6} c={c} neck={[83, 66]} />
      <Leg hip={[86, 114]} knee={[130, 122]} ankle={[132, 155]} c={c} foot={{ mode: 'flat', dir: 1, floorY: 158 }} />
      <Arm shoulder={[86, 74]} elbow={[106, 98]} wrist={[126, 106]} c={c} hand={{ mode: 'grip' }} />
      <Dumbbell x={128} y={108} horizontal={false} />
    </>
  ),

  // ═══ CORE DYNAMIC (5) ═══
  scap_pushup: (c) => (
    <>
      <Floor y={166} shadow={[116, 58]} />
      <Arm shoulder={[68, 124]} elbow={[68, 144]} wrist={[68, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[62, 124]} elbow={[62, 144]} wrist={[62, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[64, 124]} hip={[115, 138]} chest={6.5} waist={4.9} c={c} />
      <Head cx={44} cy={121} r={8.4} c={c} neck={[60, 124]} />
      <Leg hip={[116, 138]} knee={[143, 149]} ankle={[166, 159]} c={c} far foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 168 }} />
      <Leg hip={[114, 139]} knee={[141, 150]} ankle={[163, 159]} c={c} foot={{ mode: 'toepad', dir: -1, floorY: 166, tx: 165 }} />
    </>
  ),

  hanging_knee: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[86, 72]} elbow={[86, 54]} wrist={[86, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[78, 72]} elbow={[78, 54]} wrist={[78, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[80, 72]} hip={[82, 116]} chest={6.6} waist={5.1} c={c} />
      <Head cx={88} cy={56} r={8.5} c={c} neck={[82, 70]} />
      <Leg hip={[84, 116]} knee={[85, 148]} ankle={[85, 178]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[81, 116]} knee={[81, 148]} ankle={[81, 178]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  legraise: (c) => (
    <>
      <OverheadBar y={34} />
      <Arm shoulder={[84, 72]} elbow={[84, 54]} wrist={[84, 36]} c={c} far hand={{ mode: 'grip' }} />
      <Arm shoulder={[76, 72]} elbow={[76, 54]} wrist={[76, 36]} c={c} hand={{ mode: 'grip' }} />
      <SideTorso shoulder={[78, 72]} hip={[80, 116]} chest={6.6} waist={5.1} c={c} />
      <Head cx={86} cy={56} r={8.5} c={c} neck={[80, 70]} />
      <Leg hip={[82, 116]} knee={[83, 148]} ankle={[83, 178]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[79, 116]} knee={[79, 148]} ankle={[79, 178]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  reverse_crunch: (c) => (
    <>
      <Floor y={164} shadow={[82, 42]} />
      <Head cx={44} cy={154} r={8.3} c={c} neck={[59, 155]} />
      <SideTorso shoulder={[60, 156]} hip={[114, 156]} chest={6.3} waist={5.2} c={c} />
      <Arm shoulder={[64, 157]} elbow={[88, 162]} wrist={[110, 162]} c={c} hand={{ mode: 'flat', dir: 1, floorY: 164 }} />
      <Leg hip={[115, 154]} knee={[124, 128]} ankle={[150, 130]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[113, 156]} knee={[120, 130]} ankle={[146, 132]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  dead_bug: (c) => (
    <>
      <Floor y={164} shadow={[88, 42]} />
      <Head cx={46} cy={154} r={8.3} c={c} neck={[60, 155]} />
      <SideTorso shoulder={[62, 156]} hip={[112, 156]} chest={6.2} waist={5.2} c={c} />
      <Arm shoulder={[64, 152]} elbow={[64, 130]} wrist={[64, 108]} c={c} far hand={{ mode: 'open' }} />
      <Leg hip={[114, 152]} knee={[116, 125]} ankle={[140, 125]} c={c} far foot={{ mode: 'pointed' }} />
      <Arm shoulder={[68, 152]} elbow={[68, 130]} wrist={[68, 108]} c={c} hand={{ mode: 'open' }} />
      <Leg hip={[112, 152]} knee={[112, 125]} ankle={[136, 125]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  // ═══ PREHAB DYNAMIC (3) ═══
  wrist_prep: (c) => (
    <>
      <Floor y={166} shadow={[110, 52]} />
      <Arm shoulder={[74, 116]} elbow={[74, 140]} wrist={[74, 164]} c={c} far hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <Arm shoulder={[66, 116]} elbow={[66, 140]} wrist={[66, 164]} c={c} hand={{ mode: 'flat', dir: -1, floorY: 166 }} />
      <SideTorso shoulder={[68, 115]} hip={[118, 118]} chest={6.5} waist={5.0} c={c} />
      <Head cx={48} cy={109} r={8.4} c={c} neck={[64, 114]} />
      <Leg hip={[119, 118]} knee={[122, 159]} ankle={[152, 162]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[116, 120]} knee={[118, 160]} ankle={[148, 163]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),

  wall_slide: (c) => (
    <>
      <Floor y={168} shadow={[102, 22]} />
      <Wall x={128} y1={18} y2={168} side="right" />
      <Leg hip={[108, 116]} knee={[105, 141]} ankle={[102, 164]} c={c} far foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <Leg hip={[104, 116]} knee={[100, 141]} ankle={[96, 164]} c={c} foot={{ mode: 'flat', dir: -1, floorY: 168 }} />
      <SideTorso shoulder={[106, 70]} hip={[106, 116]} chest={6.6} waist={5.0} c={c} />
      <Head cx={104} cy={50} r={8.6} c={c} neck={[106, 68]} />
      <Arm shoulder={[110, 74]} elbow={[121, 86]} wrist={[122, 64]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[106, 74]} elbow={[117, 88]} wrist={[118, 66]} c={c} hand={{ mode: 'open' }} />
    </>
  ),

  prone_ytw: (c) => (
    <>
      <Floor y={162} shadow={[112, 58]} />
      <SideTorso shoulder={[70, 150]} hip={[122, 155]} chest={6.3} waist={4.8} c={c} />
      <Head cx={54} cy={148} r={8.3} c={c} neck={[67, 150]} />
      <Arm shoulder={[72, 151]} elbow={[50, 154]} wrist={[30, 158]} c={c} far hand={{ mode: 'open' }} />
      <Arm shoulder={[70, 153]} elbow={[46, 156]} wrist={[26, 159]} c={c} hand={{ mode: 'open' }} />
      <Leg hip={[122, 154]} knee={[148, 157]} ankle={[172, 159]} c={c} far foot={{ mode: 'pointed' }} />
      <Leg hip={[122, 156]} knee={[148, 158]} ankle={[172, 160]} c={c} foot={{ mode: 'pointed' }} />
    </>
  ),
};

// Backward-compatible visual aliases for previously logged sessions.
const VISUAL_ALIASES = {
  handstand: 'hs_freestanding',
  planche: 'pl_full',
  hspu: 'hspu_freestanding',
  pikepushup: 'hspu_pike',
  frontlever: 'fl_full',
  lsit: 'lsit_full',
  scap: 'scap_pushup',
  prehab: 'wrist_prep',
  ringpushup: 'ring_pushup_elev',
  declinepushup: 'ring_pushup_elev',
};

// ── Shared Calm Pose-Transition Clock ────────────────────────────────────────
// A single lightweight interval drives all live 2-frame silhouettes in sync
// (~1.3s per phase) and automatically pauses when Reduce Motion is enabled
// (OS or APEX setting) or when the browser tab is hidden.
let clockPhase = 'peak';
let clockTimer = null;
const clockListeners = new Set();

function isMotionReduced() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true;
  if (document.documentElement?.dataset?.reduceMotion === 'true') return true;
  if (document.visibilityState === 'hidden') return true;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return true;
  }
  return false;
}

function notifyClock() {
  clockListeners.forEach((fn) => fn(clockPhase));
}

function syncClock() {
  const shouldRun = clockListeners.size > 0 && !isMotionReduced();
  if (shouldRun && !clockTimer) {
    clockTimer = window.setInterval(() => {
      clockPhase = clockPhase === 'peak' ? 'start' : 'peak';
      notifyClock();
    }, 1300);
  } else if (!shouldRun && clockTimer) {
    window.clearInterval(clockTimer);
    clockTimer = null;
    if (clockPhase !== 'peak') {
      clockPhase = 'peak';
      notifyClock();
    }
  }
}

let clockGlobalHooksAttached = false;
function attachClockGlobalHooks() {
  if (clockGlobalHooksAttached || typeof window === 'undefined' || typeof document === 'undefined') return;
  clockGlobalHooksAttached = true;

  document.addEventListener('visibilitychange', syncClock);
  if (typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.addEventListener) mq.addEventListener('change', syncClock);
    else if (mq.addListener) mq.addListener(syncClock);
  }
  if (typeof MutationObserver === 'function' && document.documentElement) {
    const obs = new MutationObserver(syncClock);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-reduce-motion'] });
  }
}

function usePosePhase(canAnimate, phaseMode) {
  const [phase, setPhase] = useState(() => (isMotionReduced() ? 'peak' : clockPhase));

  useEffect(() => {
    if (phaseMode === 'start' || phaseMode === 'peak') return undefined;
    if (!canAnimate) return undefined;
    attachClockGlobalHooks();
    const listener = (next) => setPhase(next);
    clockListeners.add(listener);
    setPhase(isMotionReduced() ? 'peak' : clockPhase);
    syncClock();
    return () => {
      clockListeners.delete(listener);
      syncClock();
    };
  }, [canAnimate, phaseMode]);

  if (phaseMode === 'start') return 'start';
  if (phaseMode === 'peak') return 'peak';
  if (!canAnimate) return 'peak';
  return phase;
}

export function hasPoseMotion(visualId) {
  const resolvedId = VISUAL_ALIASES[visualId] || visualId;
  return Boolean(POSE_START_FRAMES[resolvedId]);
}

// ── Per-Exercise Watermark Framing & Stage Layout Profiles ───────────────────
// Every distinct pose gets tailored placement inside the workout hero so the
// watermark frames the title cleanly without colliding with text, variation
// metadata, or the set bar below.
//
// Archetypes:
// - tallRight:      Vertical figures (handstands, pull-ups, dips, standing lifts)
//                   anchored crisply along the right margin with title breathing room.
// - wideLow:        Floor horizontal figures (push-ups, planks, prone holds, hollow)
//                   lifted slightly upward so their horizon line sits cleanly right-of-meta.
// - wideSuspended:  Overhead horizontal hangs (front levers, rows) shifted smoothly
//                   into the upper-right hero pocket with compact ladder spacing.
// - compactCenter:  Compact tucked/seated/hinge poses (L-sit, tuck planche, squats,
//                   pistol, chair dip, calf raises) balanced neatly in the right stage.
const WM_PRESETS = {
  tallRight: {
    top: '-4px',
    right: '-14px',
    size: 'clamp(164px, 43vw, 206px)',
    opacity: 0.24,
    titleMax: '70%',
    mask: 'none',
    compactLadder: false,
  },
  tallNarrow: {
    top: '-6px',
    right: '-20px',
    size: 'clamp(168px, 44vw, 212px)',
    opacity: 0.25,
    titleMax: '74%',
    mask: 'none',
    compactLadder: false,
  },
  wideLow: {
    top: '-18px',
    right: '-8px',
    size: 'clamp(178px, 47vw, 224px)',
    opacity: 0.2,
    titleMax: '76%',
    mask: 'left',
    compactLadder: true,
  },
  wideSuspended: {
    top: '2px',
    right: '-8px',
    size: 'clamp(176px, 46vw, 220px)',
    opacity: 0.21,
    titleMax: '74%',
    mask: 'left',
    compactLadder: true,
  },
  compactRight: {
    top: '-4px',
    right: '-10px',
    size: 'clamp(168px, 44vw, 212px)',
    opacity: 0.22,
    titleMax: '72%',
    mask: 'left-soft',
    compactLadder: false,
  },
};

// Explicit per-exercise placement overrides covering every canonical pose.
export const WATERMARK_LAYOUTS = {
  // Handstands (tall & slender — hug right edge cleanly, keep title crisp on left)
  hs_wall_back:      { ...WM_PRESETS.tallNarrow, right: '-16px', top: '-4px' },
  hs_wall_chest:     { ...WM_PRESETS.tallNarrow, right: '-10px', top: '-4px' },
  hs_freestanding:   { ...WM_PRESETS.tallNarrow, right: '-22px', top: '-6px' },

  // Planche tiers (progressively wider horizontal silhouettes)
  pl_lean:           { ...WM_PRESETS.wideLow, top: '-22px', right: '-6px' },
  pl_tuck:           { ...WM_PRESETS.compactRight, top: '-12px', right: '-12px' },
  pl_adv_tuck:       { ...WM_PRESETS.compactRight, top: '-12px', right: '-8px' },
  pl_straddle:       { ...WM_PRESETS.wideLow, top: '-14px', right: '-6px' },
  pl_full:           { ...WM_PRESETS.wideLow, top: '-14px', right: '-4px' },

  // HSPU tiers
  hspu_pike:         { ...WM_PRESETS.compactRight, top: '-10px', right: '-8px' },
  hspu_wall_back:    { ...WM_PRESETS.tallNarrow, right: '-14px', top: '-4px' },
  hspu_wall_chest:   { ...WM_PRESETS.tallNarrow, right: '-10px', top: '-4px' },
  hspu_freestanding: { ...WM_PRESETS.tallRight, right: '-16px', top: '-4px' },

  // Push strength & rings
  pushup:            { ...WM_PRESETS.wideLow, top: '-22px' },
  weighted_pushup:   { ...WM_PRESETS.wideLow, top: '-22px' },
  close_grip_pushup: { ...WM_PRESETS.wideLow, top: '-24px' },
  diamond_pushup:    { ...WM_PRESETS.wideLow, top: '-22px' },
  deficitpushup:     { ...WM_PRESETS.wideLow, top: '-22px' },
  ring_pushup_elev:  { ...WM_PRESETS.wideSuspended, top: '-8px', right: '-6px' },
  pppu:              { ...WM_PRESETS.wideLow, top: '-22px' },
  ringdip:           { ...WM_PRESETS.tallRight, top: '-4px', right: '-14px' },
  dip:               { ...WM_PRESETS.tallRight, top: '-4px', right: '-14px' },
  chairdip:          { ...WM_PRESETS.compactRight, top: '-8px', right: '-8px' },
  ringsupport:       { ...WM_PRESETS.tallRight, top: '-6px', right: '-16px' },

  // Front lever tiers (bar-suspended horizontal silhouettes)
  fl_tuck:           { ...WM_PRESETS.wideSuspended, top: '4px', right: '-10px' },
  fl_adv_tuck:       { ...WM_PRESETS.wideSuspended, top: '4px', right: '-8px' },
  fl_straddle:       { ...WM_PRESETS.wideSuspended, top: '4px', right: '-6px' },
  fl_half_lay:       { ...WM_PRESETS.wideSuspended, top: '4px', right: '-6px' },
  fl_full:           { ...WM_PRESETS.wideSuspended, top: '4px', right: '-4px' },

  // Pull strength & isolation
  muscleup:          { ...WM_PRESETS.tallRight, top: '-4px', right: '-14px' },
  explosive_pullup:  { ...WM_PRESETS.tallRight, top: '-4px', right: '-14px' },
  weighted_pullup:   { ...WM_PRESETS.tallRight, top: '-4px', right: '-16px' },
  pullup:            { ...WM_PRESETS.tallRight, top: '-4px', right: '-16px' },
  chinup:            { ...WM_PRESETS.tallNarrow, top: '-4px', right: '-18px' },
  flrow:             { ...WM_PRESETS.wideSuspended, top: '6px', right: '-8px' },
  ringrow:           { ...WM_PRESETS.wideSuspended, top: '-4px', right: '-6px' },
  feet_elev_row:     { ...WM_PRESETS.wideSuspended, top: '-4px', right: '-6px' },
  rear_delt_row:     { ...WM_PRESETS.compactRight, top: '-4px', right: '-8px' },
  reardeltfly:       { ...WM_PRESETS.tallRight, top: '-4px', right: '-10px', titleMax: '68%' },
  backpack_row:      { ...WM_PRESETS.compactRight, top: '-8px', right: '-12px' },
  ring_curl:         { ...WM_PRESETS.compactRight, top: '-4px', right: '-8px' },
  curl:              { ...WM_PRESETS.tallNarrow, top: '-6px', right: '-16px' },
  iso_curl:          { ...WM_PRESETS.tallNarrow, top: '-6px', right: '-18px' },
  facepull:          { ...WM_PRESETS.compactRight, top: '-6px', right: '-10px' },
  prone_lat_hold:    { ...WM_PRESETS.wideLow, top: '-28px', right: '-6px' },
  prone_w_raise:     { ...WM_PRESETS.wideLow, top: '-26px', right: '-6px' },

  // Legs
  pistol:            { ...WM_PRESETS.compactRight, top: '-8px', right: '-8px' },
  splitsquat:        { ...WM_PRESETS.compactRight, top: '-6px', right: '-6px' },
  floor_split_squat: { ...WM_PRESETS.compactRight, top: '-6px', right: '-8px' },
  backpack_squat:    { ...WM_PRESETS.compactRight, top: '-8px', right: '-10px' },
  squat:             { ...WM_PRESETS.compactRight, top: '-8px', right: '-10px' },
  stepup:            { ...WM_PRESETS.tallRight, top: '-4px', right: '-10px' },
  rdl:               { ...WM_PRESETS.compactRight, top: '-8px', right: '-12px' },
  single_leg_hinge:  { ...WM_PRESETS.wideLow, top: '-12px', right: '-4px' },
  glute_bridge:      { ...WM_PRESETS.wideLow, top: '-22px', right: '-6px' },
  calf:              { ...WM_PRESETS.tallNarrow, top: '-4px', right: '-16px' },
  bent_knee_calf:    { ...WM_PRESETS.compactRight, top: '-6px', right: '-8px' },

  // Core & L-sit tiers
  lsit_tuck:         { ...WM_PRESETS.compactRight, top: '-8px', right: '-12px' },
  lsit_full:         { ...WM_PRESETS.compactRight, top: '-10px', right: '-8px' },
  lsit_vsit:         { ...WM_PRESETS.compactRight, top: '-6px', right: '-10px' },
  scap_pushup:       { ...WM_PRESETS.wideLow, top: '-22px' },
  hollow:            { ...WM_PRESETS.wideLow, top: '-28px', right: '-6px' },
  hanging_knee:      { ...WM_PRESETS.tallNarrow, top: '0px', right: '-14px' },
  legraise:          { ...WM_PRESETS.wideSuspended, top: '2px', right: '-6px' },
  reverse_crunch:    { ...WM_PRESETS.wideLow, top: '-24px', right: '-8px' },
  dead_bug:          { ...WM_PRESETS.wideLow, top: '-28px', right: '-6px' },
  high_plank:        { ...WM_PRESETS.wideLow, top: '-22px' },

  // Prehab & Rest
  wrist_prep:        { ...WM_PRESETS.wideLow, top: '-22px', right: '-8px' },
  wall_slide:        { ...WM_PRESETS.tallNarrow, top: '-4px', right: '-14px' },
  prone_ytw:         { ...WM_PRESETS.wideLow, top: '-24px', right: '-6px' },
  rest:              { ...WM_PRESETS.compactRight, top: '-6px', right: '-12px' },
};

export function getWatermarkLayout(visualId) {
  const resolvedId = VISUAL_ALIASES[visualId] || visualId;
  return WATERMARK_LAYOUTS[resolvedId] || WM_PRESETS.compactRight;
}

export const AVAILABLE_VISUAL_IDS = new Set([
  ...Object.keys(POSES),
  ...Object.keys(VISUAL_ALIASES),
]);

export default function ExerciseVisual({
  visualId,
  category = 'skill',
  className = '',
  color,
  badge = false,
  animate = true,
  phaseMode = 'auto',
}) {
  const themeColor = color || CATEGORY_COLORS[category] || CATEGORY_COLORS.skill;
  const resolvedId = VISUAL_ALIASES[visualId] || visualId;
  const pose = POSES[resolvedId] || POSES.rest;
  const startPose = POSE_START_FRAMES[resolvedId] || null;
  const canAnimate = Boolean(startPose) && (animate || phaseMode !== 'auto');
  const activePhase = usePosePhase(Boolean(startPose) && animate, phaseMode);
  const canBreathe = !startPose && animate && phaseMode === 'auto';
  const breatheOrigin = resolvedId.startsWith('fl_') || resolvedId === 'ringsupport'
    ? '100px 34px'
    : '100px 168px';

  const svgContent = canAnimate ? (
    <Figure themeColor={themeColor}>
      <g className="apex-pose-frame" style={{ opacity: activePhase === 'start' ? 1 : 0 }}>
        {startPose(themeColor)}
      </g>
      <g className="apex-pose-frame" style={{ opacity: activePhase === 'peak' ? 1 : 0 }}>
        {pose(themeColor)}
      </g>
    </Figure>
  ) : (
    <Figure themeColor={themeColor}>
      {canBreathe ? (
        <g className="apex-pose-breathe" style={{ transformOrigin: breatheOrigin }}>
          {pose(themeColor)}
        </g>
      ) : (
        pose(themeColor)
      )}
    </Figure>
  );

  if (badge) {
    return (
      <div
        className={`relative flex items-center justify-center rounded-2xl border border-border bg-card/80 p-2 ${className}`}
      >
        {svgContent}
      </div>
    );
  }

  return <div className={className}>{svgContent}</div>;
}