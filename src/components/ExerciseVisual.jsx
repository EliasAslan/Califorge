import React, { useEffect, useState } from 'react';

// Califorge Continuous Anatomical Silhouette Engine
// ─────────────────────────────────────────────────────────────────────────────
// Clean two-layer solid athletic silhouettes with real-time 2-bone inverse
// kinematics (IK) and constant-length limb interpolation:
//   • Layer 1 (Apparatus Back): understated architectural floor, wall, bar, rings.
//   • Layer 2 (Far Limbs): single composited translucent group (opacity 0.38)
//     so far upper/lower limbs fuse seamlessly with zero elbow/knee overlap dots.
//   • Layer 3 (Near Body): single solid silhouette fill with zero internal seam
//     strokes so head, neck, torso, arms, and legs melt into one dynamic form.
//   • Layer 4 (Apparatus Front): subtle foreground bar/grip/prop accents.

export const CATEGORY_COLORS = {
  push: 'hsl(var(--c-push, 58 75% 80%))',
  pull: 'hsl(var(--c-pull, 202 55% 82%))',
  legs: 'hsl(var(--c-legs, 140 33% 83%))',
  core: 'hsl(var(--c-core, 262 46% 85%))',
  skill: 'hsl(var(--c-skill, 168 33% 89%))',
  prehab: 'hsl(var(--c-prehab, 329 76% 89%))',
};

const f = (n) => Math.round(n * 10) / 10;
const lerp = (a, b, t) => a + (b - a) * t;
const lerpPt = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

function lerpAngle(a1, a2, t) {
  let diff = ((a2 - a1 + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a1 + diff * t;
}

// Analytical 2-bone IK solver: guarantees constant bone lengths and anatomically
// valid joint bend direction throughout continuous rep motion.
// Supports numeric bend (+1 / -1) or directional anatomical hints ('left' | 'right' | 'up' | 'down').
function solveIK(root, target, L1, L2, bend = 1) {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const rawD = Math.hypot(dx, dy);
  const minD = Math.abs(L1 - L2) + 0.6;
  const maxD = L1 + L2 - 0.12;
  const d = Math.max(minD, Math.min(maxD, rawD || minD));
  const ux = rawD > 0.001 ? dx / rawD : 0;
  const uy = rawD > 0.001 ? dy / rawD : 1;
  const cosA = Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)));
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  if (typeof bend === 'string') {
    const mPos = [
      root[0] + (ux * cosA - uy * sinA) * L1,
      root[1] + (uy * cosA + ux * sinA) * L1,
    ];
    const mNeg = [
      root[0] + (ux * cosA + uy * sinA) * L1,
      root[1] + (uy * cosA - ux * sinA) * L1,
    ];
    if (bend === 'left') return mPos[0] <= mNeg[0] ? mPos : mNeg;
    if (bend === 'right') return mPos[0] >= mNeg[0] ? mPos : mNeg;
    if (bend === 'up') return mPos[1] <= mNeg[1] ? mPos : mNeg;
    if (bend === 'down') return mPos[1] >= mNeg[1] ? mPos : mNeg;
    return mPos;
  }
  const px = -uy * bend;
  const py = ux * bend;
  return [
    root[0] + (ux * cosA + px * sinA) * L1,
    root[1] + (uy * cosA + py * sinA) * L1,
  ];
}

function resolveLimb(limb, defL1, defL2) {
  if (!limb) return null;
  if (limb.m) return { a: limb.a, m: limb.m, b: limb.b, tip: limb.tip };
  const L1 = limb.L1 ?? defL1;
  const L2 = limb.L2 ?? defL2;
  const m = solveIK(limb.a, limb.b, L1, L2, limb.bend ?? 1);
  return { a: limb.a, m, b: limb.b, tip: limb.tip };
}

function interpolateLimb(l0, l1, t, defL1, defL2) {
  if (!l0 && !l1) return null;
  if (!l0) return resolveLimb(l1, defL1, defL2);
  if (!l1) return resolveLimb(l0, defL1, defL2);

  // If both keyframes specify IK anchors, interpolate endpoints and solve IK.
  if (!l0.m && !l1.m) {
    const a = lerpPt(l0.a, l1.a, t);
    const b = lerpPt(l0.b, l1.b, t);
    const L1 = lerp(l0.L1 ?? defL1, l1.L1 ?? defL1, t);
    const L2 = lerp(l0.L2 ?? defL2, l1.L2 ?? defL2, t);
    const bend = t < 0.5 ? (l0.bend ?? l1.bend ?? 1) : (l1.bend ?? l0.bend ?? 1);
    return { a, m: solveIK(a, b, L1, L2, bend), b, tip: t < 0.5 ? l0.tip : l1.tip };
  }

  // Otherwise rotate bones smoothly with constant interpolated lengths.
  const r0 = resolveLimb(l0, defL1, defL2);
  const r1 = resolveLimb(l1, defL1, defL2);
  const a = lerpPt(r0.a, r1.a, t);
  const len1_0 = Math.hypot(r0.m[0] - r0.a[0], r0.m[1] - r0.a[1]) || defL1;
  const len1_1 = Math.hypot(r1.m[0] - r1.a[0], r1.m[1] - r1.a[1]) || defL1;
  const ang1_0 = Math.atan2(r0.m[1] - r0.a[1], r0.m[0] - r0.a[0]);
  const ang1_1 = Math.atan2(r1.m[1] - r1.a[1], r1.m[0] - r1.a[0]);
  const ang1 = lerpAngle(ang1_0, ang1_1, t);
  const len1 = lerp(len1_0, len1_1, t);
  const m = [a[0] + Math.cos(ang1) * len1, a[1] + Math.sin(ang1) * len1];

  const len2_0 = Math.hypot(r0.b[0] - r0.m[0], r0.b[1] - r0.m[1]) || defL2;
  const len2_1 = Math.hypot(r1.b[0] - r1.m[0], r1.b[1] - r1.m[1]) || defL2;
  const ang2_0 = Math.atan2(r0.b[1] - r0.m[1], r0.b[0] - r0.m[0]);
  const ang2_1 = Math.atan2(r1.b[1] - r1.m[1], r1.b[0] - r1.m[0]);
  const ang2 = lerpAngle(ang2_0, ang2_1, t);
  const len2 = lerp(len2_0, len2_1, t);
  const b = [m[0] + Math.cos(ang2) * len2, m[1] + Math.sin(ang2) * len2];

  return { a, m, b, tip: t < 0.5 ? r0.tip : r1.tip };
}

function interpolateFrame(f0, f1, t) {
  if (!f0) return f1;
  if (!f1) return f0;
  if (t <= 0) return f0;
  if (t >= 1) return f1;

  const spineMid = f0.spineMid || f1.spineMid
    ? lerpPt(
        f0.spineMid || lerpPt(f0.sh, f0.hip, 0.5),
        f1.spineMid || lerpPt(f1.sh, f1.hip, 0.5),
        t,
      )
    : null;

  return {
    view: f1.view || f0.view || 'side',
    facing: f1.facing ?? f0.facing ?? 1,
    head: lerpPt(f0.head, f1.head, t),
    neck: f0.neck && f1.neck ? lerpPt(f0.neck, f1.neck, t) : null,
    sh: lerpPt(f0.sh, f1.sh, t),
    hip: lerpPt(f0.hip, f1.hip, t),
    shW: lerp(f0.shW ?? 15.5, f1.shW ?? 15.5, t),
    hipW: lerp(f0.hipW ?? 9.5, f1.hipW ?? 9.5, t),
    chest: lerp(f0.chest ?? 7.4, f1.chest ?? 7.4, t),
    waist: lerp(f0.waist ?? 5.1, f1.waist ?? 5.1, t),
    spineMid,
    nearArm: interpolateLimb(f0.nearArm, f1.nearArm, t, 23, 21),
    farArm: interpolateLimb(f0.farArm, f1.farArm, t, 23, 21),
    nearLeg: interpolateLimb(f0.nearLeg, f1.nearLeg, t, 28, 27),
    farLeg: interpolateLimb(f0.farLeg, f1.farLeg, t, 28, 27),
    backpack: f1.backpack || f0.backpack,
    handBag: f0.handBag && f1.handBag ? lerpPt(f0.handBag, f1.handBag, t) : (f1.handBag || f0.handBag || null),
    weightBelt: f0.weightBelt && f1.weightBelt ? lerpPt(f0.weightBelt, f1.weightBelt, t) : (f1.weightBelt || f0.weightBelt || null),
    db: f0.db && f1.db ? f0.db.map((pt, i) => lerpPt(pt, f1.db[i] || pt, t)) : (f1.db || f0.db || null),
    band: f0.band && f1.band ? [lerpPt(f0.band[0], f1.band[0], t), lerpPt(f0.band[1], f1.band[1], t)] : (f1.band || f0.band || null),
    ringsPos: f0.ringsPos && f1.ringsPos ? f0.ringsPos.map((pt, i) => lerpPt(pt, f1.ringsPos[i] || pt, t)) : (f1.ringsPos || f0.ringsPos || null),
  };
}

// ── Organic Silhouette Geometry Primitives ──────────────────────────────────

function taperedCapsule(p1, p2, r1, r2) {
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

// Sculpted athletic muscle contour between two joints (smooth deltoid/quad/calf taper).
function sculptedSegment(p1, p2, r1, r2, { bellyT = 0.32, swell = 0.9, taperT = 0.78, pinch = 0.25 } = {}) {
  const [x1, y1] = p1;
  const [x2, y2] = p2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.hypot(dx, dy);
  if (d < 0.05 || d <= Math.abs(r1 - r2) + 0.05) return taperedCapsule(p1, p2, r1, r2);
  const scale = Math.min(1, Math.max(0, (d - Math.abs(r1 - r2) - 2) / 20));
  if (scale < 0.15) return taperedCapsule(p1, p2, r1, r2);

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

  const nx = -dy / d;
  const ny = dx / d;
  const outS = swell * scale;
  const inP = pinch * scale;

  const cb1x = b1x + (b2x - b1x) * bellyT - nx * outS;
  const cb1y = b1y + (b2y - b1y) * bellyT - ny * outS;
  const cb2x = b1x + (b2x - b1x) * taperT + nx * inP;
  const cb2y = b1y + (b2y - b1y) * taperT + ny * inP;

  const ca1x = a1x + (a2x - a1x) * taperT - nx * inP;
  const ca1y = a1y + (a2y - a1y) * taperT - ny * inP;
  const ca2x = a1x + (a2x - a1x) * bellyT + nx * outS;
  const ca2y = a1y + (a2y - a1y) * bellyT + ny * outS;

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

function FootPath({ ankle, knee, tip }) {
  if (!tip) return null;
  const [ax, ay] = ankle;
  const mode = tip.mode || 'pointed';
  const dir = tip.dir ?? 1;

  if (mode === 'flat') {
    const y = tip.floorY ?? ay + 3.6;
    const heelX = ax - dir * 4.0;
    const toeX = ax + dir * 11.2;
    const topToeY = y - 3.2;
    return (
      <path
        d={`M ${f(ax - dir * 2.2)} ${f(ay - 1)} L ${f(heelX)} ${f(y - 2.2)} Q ${f(heelX - dir * 0.5)} ${f(y)} ${f(heelX + dir * 2.0)} ${f(y)} L ${f(toeX - dir * 1.4)} ${f(y)} Q ${f(toeX + dir * 1.3)} ${f(y)} ${f(toeX + dir * 0.5)} ${f(topToeY)} Q ${f(ax + dir * 6.0)} ${f(topToeY - 0.8)} ${f(ax + dir * 2.2)} ${f(ay - 0.8)} Z`}
      />
    );
  }
  if (mode === 'toepad') {
    const y = tip.floorY ?? ay + 5.5;
    const padX = ax + dir * 5.0;
    return (
      <path
        d={`M ${f(ax - dir * 2.1)} ${f(ay - 0.8)} L ${f(ax - dir * 2.8)} ${f(Math.min(y - 2.6, ay + 2.4))} Q ${f(ax)} ${f(y)} ${f(padX - dir * 1.2)} ${f(y)} L ${f(padX + dir * 4.4)} ${f(y)} Q ${f(padX + dir * 5.4)} ${f(y)} ${f(padX + dir * 4.6)} ${f(y - 2.8)} L ${f(ax + dir * 2.2)} ${f(ay - 0.8)} Z`}
      />
    );
  }
  if (mode === 'flexed') {
    const y = tip.floorY ?? ay + 3.2;
    const toeX = ax + dir * 4.8;
    const toeY = y - 9.6;
    return (
      <path
        d={`M ${f(ax - dir * 2.2)} ${f(ay - 1)} L ${f(ax - dir * 2.4)} ${f(y - 1.4)} Q ${f(ax - dir * 1.0)} ${f(y + 0.4)} ${f(ax + dir * 1.8)} ${f(y - 0.6)} L ${f(toeX + dir * 1.4)} ${f(toeY + 1.2)} Q ${f(toeX + dir * 0.6)} ${f(toeY - 1.2)} ${f(toeX - dir * 1.2)} ${f(toeY - 0.4)} L ${f(ax + dir * 1.8)} ${f(ay - 1.2)} Z`}
      />
    );
  }
  if (mode === 'front') {
    const y = tip.floorY ?? ay + 3.8;
    return (
      <path
        d={`M ${f(ax - 2.5)} ${f(ay - 1)} L ${f(ax - 4.4)} ${f(y - 1.6)} Q ${f(ax - 4.4)} ${f(y)} ${f(ax - 2.2)} ${f(y)} L ${f(ax + 2.2)} ${f(y)} Q ${f(ax + 4.4)} ${f(y)} ${f(ax + 4.4)} ${f(y - 1.6)} L ${f(ax + 2.5)} ${f(ay - 1)} Z`}
      />
    );
  }
  // Pointed athletic gymnast toe aligned seamlessly along the shin axis
  const [kx, ky] = knee || [ax, ay - 20];
  const vx = ax - kx;
  const vy = ay - ky;
  const len = Math.hypot(vx, vy) || 1;
  return <path d={taperedCapsule(ankle, [ax + (vx / len) * 9.8, ay + (vy / len) * 9.8], 2.3, 0.85)} />;
}

function HandPath({ wrist, elbow, tip }) {
  if (!tip) return <circle cx={f(wrist[0])} cy={f(wrist[1])} r={2.7} />;
  const [wx, wy] = wrist;
  const mode = tip.mode || 'grip';
  const dir = tip.dir ?? 1;

  if (mode === 'flat') {
    const y = tip.floorY ?? wy + 1.8;
    return (
      <path
        d={`M ${f(wx - dir * 2.1)} ${f(wy - 0.6)} L ${f(wx - dir * 2.2)} ${f(y)} L ${f(wx + dir * 7.2)} ${f(y)} Q ${f(wx + dir * 8.2)} ${f(y)} ${f(wx + dir * 7.4)} ${f(y - 2.2)} L ${f(wx + dir * 2.0)} ${f(wy - 0.8)} Z`}
      />
    );
  }
  if (mode === 'open') {
    const [ex, ey] = elbow || [wx - dir * 10, wy];
    const vx = wx - ex;
    const vy = wy - ey;
    const len = Math.hypot(vx, vy) || 1;
    return <path d={taperedCapsule(wrist, [wx + (vx / len) * 6.5, wy + (vy / len) * 6.5], 2.2, 1.1)} />;
  }
  return <circle cx={f(wx)} cy={f(wy)} r={2.8} />;
}

function ArmPaths({ limb }) {
  if (!limb) return null;
  const { a, m, b, tip } = limb;
  return (
    <>
      <path d={sculptedSegment(a, m, 4.7, 3.2, { bellyT: 0.28, swell: 0.85, taperT: 0.78, pinch: 0.22 })} />
      <path d={sculptedSegment(m, b, 3.25, 2.05, { bellyT: 0.26, swell: 0.72, taperT: 0.76, pinch: 0.22 })} />
      <HandPath wrist={b} elbow={m} tip={tip} />
    </>
  );
}

function LegPaths({ limb }) {
  if (!limb) return null;
  const { a, m, b, tip } = limb;
  return (
    <>
      <path d={sculptedSegment(a, m, 6.0, 3.9, { bellyT: 0.34, swell: 1.05, taperT: 0.8, pinch: 0.32 })} />
      <path d={sculptedSegment(m, b, 3.85, 2.25, { bellyT: 0.28, swell: 1.2, taperT: 0.78, pinch: 0.44 })} />
      <FootPath ankle={b} knee={m} tip={tip} />
    </>
  );
}

function TorsoPaths({ frame }) {
  const { view = 'side', sh, hip, head, neck, shW = 15.5, hipW = 9.5, chest = 7.4, waist = 5.1, spineMid } = frame;
  const neckAnchor = neck || sh;
  const neckAngle = (Math.atan2(neckAnchor[1] - head[1], neckAnchor[0] - head[0]) * 180) / Math.PI - 90;

  let torsoEl = null;
  if (view === 'front') {
    const cx = (sh[0] + hip[0]) / 2;
    const topY = sh[1];
    const botY = hip[1];
    const h = botY - topY;
    const inverted = hipW > shW;
    const xTL = cx - shW;
    const xTR = cx + shW;
    const xBL = cx - hipW;
    const xBR = cx + hipW;
    const wMid = Math.min(shW, hipW) * 0.9;
    const d = inverted
      ? `M ${f(cx)} ${f(topY - 0.8)} Q ${f(xTR + 0.8)} ${f(topY - 0.8)} ${f(xTR + 0.8)} ${f(topY + 4.0)} C ${f(cx + wMid + 1.2)} ${f(topY + h * 0.3)} ${f(xBR + 2.0)} ${f(topY + h * 0.66)} ${f(xBR + 1.0)} ${f(botY - h * 0.14)} C ${f(xBR - 1.8)} ${f(botY + 0.6)} ${f(cx + hipW * 0.42)} ${f(botY + 1.4)} ${f(cx)} ${f(botY + 1.4)} C ${f(cx - hipW * 0.42)} ${f(botY + 1.4)} ${f(xBL + 1.8)} ${f(botY + 0.6)} ${f(xBL - 1.0)} ${f(botY - h * 0.14)} C ${f(xBL - 2.0)} ${f(topY + h * 0.66)} ${f(cx - wMid - 1.2)} ${f(topY + h * 0.3)} ${f(xTL - 0.8)} ${f(topY + 4.0)} Q ${f(xTL - 0.8)} ${f(topY - 0.8)} ${f(cx)} ${f(topY - 0.8)} Z`
      : `M ${f(cx)} ${f(topY - 1.2)} C ${f(cx + shW * 0.44)} ${f(topY - 1.2)} ${f(xTR - 2.0)} ${f(topY + 0.6)} ${f(xTR + 1.0)} ${f(topY + h * 0.14)} C ${f(xTR + 2.2)} ${f(topY + h * 0.36)} ${f(cx + wMid + 1.4)} ${f(topY + h * 0.74)} ${f(xBR + 0.8)} ${f(botY - 3.6)} Q ${f(xBR + 0.8)} ${f(botY + 1.4)} ${f(xBR - 3.8)} ${f(botY + 1.4)} L ${f(xBL + 3.8)} ${f(botY + 1.4)} Q ${f(xBL - 0.8)} ${f(botY + 1.4)} ${f(xBL - 0.8)} ${f(botY - 3.6)} C ${f(cx - wMid - 1.4)} ${f(topY + h * 0.74)} ${f(xTL - 2.2)} ${f(topY + h * 0.36)} ${f(xTL - 1.0)} ${f(topY + h * 0.14)} C ${f(xTL + 2.0)} ${f(topY + 0.6)} ${f(cx - shW * 0.44)} ${f(topY - 1.2)} ${f(cx)} ${f(topY - 1.2)} Z`;
    torsoEl = <path d={d} />;
  } else if (spineMid) {
    // Curved athletic torso rendered as two blended sculpted segments for hollow/arch curves
    torsoEl = (
      <>
        <path d={sculptedSegment(sh, spineMid, chest, (chest + waist) * 0.48, { bellyT: 0.3, swell: 0.8, taperT: 0.75, pinch: 0.2 })} />
        <path d={sculptedSegment(spineMid, hip, (chest + waist) * 0.48, waist, { bellyT: 0.35, swell: 0.5, taperT: 0.75, pinch: 0.2 })} />
      </>
    );
  } else {
    torsoEl = (
      <path
        d={sculptedSegment(sh, hip, chest, waist, { bellyT: 0.26, swell: 1.15, taperT: 0.74, pinch: 0.5 })}
      />
    );
  }

  return (
    <>
      {torsoEl}
      <path d={taperedCapsule(head, neckAnchor, 3.0, 4.1)} />
      <ellipse
        cx={f(head[0])}
        cy={f(head[1])}
        rx={7.9}
        ry={8.7}
        transform={`rotate(${f(neckAngle)} ${f(head[0])} ${f(head[1])})`}
      />
    </>
  );
}

// ── Minimalist Architectural Apparatus ──────────────────────────────────────

function ApparatusBack({ app, frame, accent }) {
  if (!app) return null;
  const line = 'hsl(var(--foreground) / 0.24)';
  const subtle = 'hsl(var(--foreground) / 0.08)';
  const strong = 'hsl(var(--foreground) / 0.36)';
  const accentStroke = `color-mix(in srgb, ${accent} 78%, hsl(var(--foreground)) 22%)`;
  const accentSoft = `color-mix(in srgb, ${accent} 22%, transparent)`;
  const strapColor = `color-mix(in srgb, ${accent} 44%, hsl(var(--foreground)) 56%)`;

  return (
    <g aria-hidden="true">
      {app.floor != null && (
        <>
          <line x1="16" y1={app.floor} x2="184" y2={app.floor} stroke={line} strokeWidth="1.6" strokeLinecap="round" />
          {app.shadow && (
            <ellipse cx={app.shadow[0]} cy={app.floor + 1.5} rx={app.shadow[1]} ry="2.6" fill={subtle} />
          )}
        </>
      )}
      {app.wall != null && (
        <>
          <rect
            x={app.wallSide === 'left' ? 16 : app.wall}
            y="16"
            width={app.wallSide === 'left' ? app.wall - 16 : 184 - app.wall}
            height={(app.floor ?? 168) - 16}
            fill={subtle}
            rx="2"
          />
          <line x1={app.wall} y1="16" x2={app.wall} y2={app.floor ?? 168} stroke={strong} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {app.door && (
        <>
          <rect x={app.door.x} y={app.door.topY} width="12" height={(app.floor ?? 172) - app.door.topY} rx="2" fill={subtle} stroke={strong} strokeWidth="1.6" />
          {app.door.handleY != null ? (
            /* Side door-edge / handle grip anchor for door rows */
            <g>
              <rect x={app.door.x - 4} y={app.door.handleY - 5} width="8" height="10" rx="2.2" fill={accentStroke} opacity="0.85" />
              <line x1={app.door.x} y1={app.door.handleY - 12} x2={app.door.x} y2={app.door.handleY + 12} stroke={accentStroke} strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
            </g>
          ) : (
            /* Folded towel pad at top of door for door pull-ups */
            <rect x={app.door.x - 2} y={app.door.topY - 3} width="16" height="5" rx="2.5" fill={accentStroke} opacity="0.88" />
          )}
        </>
      )}
      {app.bar != null && (
        <g>
          <line x1={app.barX1 ?? 22} y1={app.bar} x2={app.barX2 ?? 178} y2={app.bar} stroke={strong} strokeWidth="3.2" strokeLinecap="round" />
          <line x1={app.barX1 ?? 58} y1={app.bar} x2={app.barX2 ?? 142} y2={app.bar} stroke={accentStroke} strokeWidth="3.2" strokeLinecap="round" opacity="0.78" />
        </g>
      )}
      {app.barDot && (
        <g>
          {app.barDot.mount === 'floor' ? (
            <line
              x1={app.barDot.x}
              y1={app.barDot.y}
              x2={app.barDot.x}
              y2={app.floor ?? 186}
              stroke={line}
              strokeWidth="2.0"
              strokeLinecap="round"
              opacity="0.55"
            />
          ) : (
            <line
              x1={app.barDot.x}
              y1="10"
              x2={app.barDot.x}
              y2={app.barDot.y}
              stroke={line}
              strokeWidth="2.0"
              strokeLinecap="round"
              opacity="0.7"
            />
          )}
          <circle cx={app.barDot.x} cy={app.barDot.y} r="4.6" fill="hsl(var(--background))" stroke={accentStroke} strokeWidth="2.2" />
        </g>
      )}
      {app.towelDrop && (
        <path
          d={`M ${app.towelDrop.x - 6} ${app.bar ?? 28} L ${app.towelDrop.x - 8} ${app.towelDrop.y + 4} L ${app.towelDrop.x + 8} ${app.towelDrop.y + 4} L ${app.towelDrop.x + 6} ${app.bar ?? 28} Z`}
          fill={accentSoft}
          stroke={accentStroke}
          strokeWidth="1.7"
          strokeLinejoin="round"
        />
      )}
      {app.rings && (frame.ringsPos || app.rings).map((pos, idx) => {
        // Position each ring so its bottom rim passes directly through the athlete's
        // gripping hand `pos` along the taut strap vector toward the overhead anchor.
        const anchorX = Array.isArray(app.ringAnchor)
          ? app.ringAnchor[0]
          : pos[0] + (app.ringAnchorOffsetX ?? 0);
        const anchorY = Array.isArray(app.ringAnchor) ? app.ringAnchor[1] : 10;
        const dx = anchorX - pos[0];
        const dy = anchorY - pos[1];
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const r = 6.0;
        const cx = pos[0] + ux * (r - 0.5);
        const cy = pos[1] + uy * (r - 0.5);
        const topX = cx + ux * r;
        const topY = cy + uy * r;
        const isFarSide = idx === 1 && (frame.ringsPos || app.rings).length === 2 && frame.view === 'side';
        return (
          <g key={idx} opacity={isFarSide ? 0.46 : 0.94}>
            <line x1={f(anchorX)} y1={f(anchorY)} x2={f(topX)} y2={f(topY)} stroke={strapColor} strokeWidth="1.75" strokeLinecap="round" opacity="0.65" />
            <circle cx={f(cx)} cy={f(cy)} r={r} fill="none" stroke={accentStroke} strokeWidth="2.3" />
          </g>
        );
      })}
      {app.parallettes && app.parallettes.map((p, idx) => (
        p.endOn ? (
          /* True front-view end-on parallette stand (compact grip tube + splayed A-frame legs) */
          <g key={idx}>
            <line x1={p.x - 4} y1={p.y + 1.5} x2={p.x - 7.5} y2={app.floor ?? 166} stroke={line} strokeWidth="2.2" strokeLinecap="round" />
            <line x1={p.x + 4} y1={p.y + 1.5} x2={p.x + 7.5} y2={app.floor ?? 166} stroke={line} strokeWidth="2.2" strokeLinecap="round" />
            <line x1={p.x - 9} y1={app.floor ?? 166} x2={p.x + 9} y2={app.floor ?? 166} stroke={strong} strokeWidth="2.2" strokeLinecap="round" />
            <rect x={p.x - 4.5} y={p.y - 2.2} width="9" height="4.4" rx="2.2" fill={accentStroke} />
          </g>
        ) : (
          /* Side-view parallette or dip bar rail */
          <g key={idx}>
            <line x1={p.x - (p.w ?? 16) + 4} y1={p.y + 1} x2={p.x - (p.w ?? 16) + 2} y2={app.floor ?? 166} stroke={line} strokeWidth="2.2" strokeLinecap="round" />
            <line x1={p.x + (p.w ?? 16) - 4} y1={p.y + 1} x2={p.x + (p.w ?? 16) - 2} y2={app.floor ?? 166} stroke={line} strokeWidth="2.2" strokeLinecap="round" />
            <line x1={p.x - (p.w ?? 16) - 1} y1={app.floor ?? 166} x2={p.x + (p.w ?? 16) + 1} y2={app.floor ?? 166} stroke={strong} strokeWidth="2.0" strokeLinecap="round" />
            <line x1={p.x - (p.w ?? 16)} y1={p.y} x2={p.x + (p.w ?? 16)} y2={p.y} stroke={accentStroke} strokeWidth="3.0" strokeLinecap="round" />
          </g>
        )
      ))}
      {app.box && (
        <g>
          <rect
            x={app.box.x}
            y={app.box.y}
            width={app.box.w}
            height={app.box.h}
            rx="3"
            fill={subtle}
            stroke={strong}
            strokeWidth="1.7"
          />
          <line
            x1={app.box.x + 2}
            y1={app.box.y + 1}
            x2={app.box.x + app.box.w - 2}
            y2={app.box.y + 1}
            stroke={accentStroke}
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.72"
          />
        </g>
      )}
      {app.chair && (
        <g>
          <line x1={app.chair.x + 34} y1={app.chair.seatY - 36} x2={app.chair.x + 34} y2={app.floor ?? 166} stroke={strong} strokeWidth="2.4" strokeLinecap="round" />
          <line x1={app.chair.x + 4} y1={app.chair.seatY} x2={app.chair.x + 4} y2={app.floor ?? 166} stroke={line} strokeWidth="2.2" strokeLinecap="round" />
          <line x1={app.chair.x} y1={app.chair.seatY} x2={app.chair.x + 36} y2={app.chair.seatY} stroke={accentStroke} strokeWidth="2.8" strokeLinecap="round" />
        </g>
      )}
      {app.anchorBar && (
        <g>
          <line x1={app.anchorBar[0]} y1={app.anchorBar[1]} x2={app.anchorBar[0]} y2={app.floor ?? 166} stroke={line} strokeWidth="2.0" strokeLinecap="round" />
          <circle cx={app.anchorBar[0]} cy={app.anchorBar[1]} r="4.4" fill={accentStroke} opacity="0.88" />
        </g>
      )}
      {app.bandAnchor && frame.nearArm && (
        <g>
          <line x1={app.bandAnchor[0] + 3} y1="24" x2={app.bandAnchor[0] + 3} y2={app.floor ?? 166} stroke={strong} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx={app.bandAnchor[0] + 1} cy={app.bandAnchor[1]} r="3.2" fill={accentStroke} />
          <line
            x1={app.bandAnchor[0]}
            y1={app.bandAnchor[1]}
            x2={frame.nearArm.b[0]}
            y2={frame.nearArm.b[1]}
            stroke={accentStroke}
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.88"
          />
        </g>
      )}
    </g>
  );
}

function ApparatusFront({ app, frame, accent }) {
  const strong = 'hsl(var(--foreground) / 0.55)';
  const accentStroke = `color-mix(in srgb, ${accent} 82%, hsl(var(--foreground)) 18%)`;
  return (
    <g aria-hidden="true">
      {app?.barDot && (
        <circle cx={app.barDot.x} cy={app.barDot.y} r="3.5" fill="hsl(var(--background))" stroke={accentStroke} strokeWidth="2.2" />
      )}
      {frame.backpack && (
        (() => {
          const mid = lerpPt(frame.sh, frame.hip, 0.36);
          const dx = frame.sh[0] - frame.hip[0];
          const dy = frame.sh[1] - frame.hip[1];
          const d = Math.hypot(dx, dy) || 1;
          const dir = frame.facing ?? 1;
          // Place pack cleanly on the athlete's back (opposite facing direction)
          const nx = (dy / d) * dir;
          const ny = (-dx / d) * dir;
          const px = mid[0] + nx * 8.5;
          const py = mid[1] + ny * 8.5;
          const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
          return (
            <rect
              x={f(px - 10)}
              y={f(py - 5.2)}
              width="20"
              height="10.4"
              rx="4"
              transform={`rotate(${f(ang)} ${f(px)} ${f(py)})`}
              fill={accent}
              opacity="0.82"
            />
          );
        })()
      )}
      {frame.handBag && (
        /* Weighted backpack held vertically by its top carry handle (backpack rows) */
        <g>
          <path
            d={`M ${f(frame.handBag[0] - 4.5)} ${f(frame.handBag[1] + 5)} Q ${f(frame.handBag[0])} ${f(frame.handBag[1] - 2)} ${f(frame.handBag[0] + 4.5)} ${f(frame.handBag[1] + 5)}`}
            fill="none"
            stroke={strong}
            strokeWidth="2.0"
            strokeLinecap="round"
          />
          <rect
            x={f(frame.handBag[0] - 8.5)}
            y={f(frame.handBag[1] + 4.5)}
            width="17"
            height="20"
            rx="4.5"
            fill={accent}
            opacity="0.84"
          />
          <line
            x1={f(frame.handBag[0] - 5)}
            y1={f(frame.handBag[1] + 12)}
            x2={f(frame.handBag[0] + 5)}
            y2={f(frame.handBag[1] + 12)}
            stroke="hsl(var(--background))"
            strokeWidth="1.4"
            strokeLinecap="round"
            opacity="0.55"
          />
        </g>
      )}
      {frame.weightBelt && (
        <g>
          <line x1={f(frame.hip[0])} y1={f(frame.hip[1] + 2)} x2={f(frame.weightBelt[0])} y2={f(frame.weightBelt[1] - 7)} stroke={strong} strokeWidth="1.8" />
          <circle cx={f(frame.weightBelt[0])} cy={f(frame.weightBelt[1])} r="7.5" fill={accent} opacity="0.84" />
          <circle cx={f(frame.weightBelt[0])} cy={f(frame.weightBelt[1])} r="2.2" fill="hsl(var(--background))" />
        </g>
      )}
      {frame.db && frame.db.map((pt, idx) => (
        /* Side-profile end-on hex/round dumbbell plate centered right on the gripping hand */
        <g key={idx}>
          <circle cx={f(pt[0])} cy={f(pt[1])} r="5.6" fill={accent} opacity="0.88" />
          <circle cx={f(pt[0])} cy={f(pt[1])} r="2.0" fill="hsl(var(--background))" opacity="0.72" />
        </g>
      ))}
      {frame.band && (
        <line
          x1={f(frame.band[0][0])}
          y1={f(frame.band[0][1])}
          x2={f(frame.band[1][0])}
          y2={f(frame.band[1][1])}
          stroke={accent}
          strokeWidth="2.5"
          strokeLinecap="round"
          opacity="0.88"
        />
      )}
    </g>
  );
}

// Fitted procedural athletic shorts anchored to the pelvis & upper thighs on every frame.
function ShortsLayer({ frame, accent, layer = 'near' }) {
  const { view = 'side', sh, hip, hipW = 9.5, waist = 5.1, nearLeg, farLeg } = frame;
  const shortsFill = `color-mix(in srgb, ${accent} 64%, hsl(var(--foreground)) 36%)`;
  const farShortsFill = `color-mix(in srgb, ${accent} 48%, hsl(var(--foreground)) 52%)`;
  const waistbandColor = `color-mix(in srgb, ${accent} 88%, #ffffff 12%)`;

  if (layer === 'far') {
    if (view === 'front' || !farLeg) return null;
    const farCuff = lerpPt(farLeg.a, farLeg.m, 0.44);
    return (
      <g fill={farShortsFill} opacity="0.62" aria-hidden="true">
        <path d={taperedCapsule(farLeg.a, farCuff, 6.4, 5.1)} />
      </g>
    );
  }

  // Front view shorts (handles both upright and inverted handstands cleanly)
  if (view === 'front') {
    const waistPt = lerpPt(sh, hip, 0.78);
    const farCuff = farLeg ? lerpPt(farLeg.a, farLeg.m, 0.44) : null;
    const nearCuff = nearLeg ? lerpPt(nearLeg.a, nearLeg.m, 0.44) : null;
    const dx = hip[0] - sh[0];
    const dy = hip[1] - sh[1];
    const d = Math.hypot(dx, dy) || 1;
    const nx = -dy / d;
    const ny = dx / d;
    const halfW = hipW + 0.8;
    return (
      <g aria-hidden="true">
        <g fill={shortsFill}>
          <path d={taperedCapsule(waistPt, hip, halfW * 0.92, halfW)} />
          {farLeg && farCuff && <path d={taperedCapsule(farLeg.a, farCuff, 6.3, 5.1)} />}
          {nearLeg && nearCuff && <path d={taperedCapsule(nearLeg.a, nearCuff, 6.3, 5.1)} />}
        </g>
        <line
          x1={f(waistPt[0] - nx * (halfW * 0.86))}
          y1={f(waistPt[1] - ny * (halfW * 0.86))}
          x2={f(waistPt[0] + nx * (halfW * 0.86))}
          y2={f(waistPt[1] + ny * (halfW * 0.86))}
          stroke={waistbandColor}
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.8"
        />
      </g>
    );
  }

  // Side view shorts: pelvis wrap + upper near-thigh cuff + clean waistband seam
  const waistPt = lerpPt(sh, hip, 0.78);
  const nearCuff = nearLeg ? lerpPt(nearLeg.a, nearLeg.m, 0.44) : null;
  const dx = hip[0] - sh[0];
  const dy = hip[1] - sh[1];
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d;
  const ny = dx / d;
  const bandHalf = (waist || 5.1) + 0.6;

  return (
    <g aria-hidden="true">
      <g fill={shortsFill}>
        <path d={taperedCapsule(waistPt, hip, (waist || 5.1) + 0.7, (waist || 5.1) + 1.5)} />
        {nearLeg && nearCuff && <path d={taperedCapsule(nearLeg.a, nearCuff, 6.5, 5.2)} />}
      </g>
      <line
        x1={f(waistPt[0] - nx * bandHalf)}
        y1={f(waistPt[1] - ny * bandHalf)}
        x2={f(waistPt[0] + nx * bandHalf)}
        y2={f(waistPt[1] + ny * bandHalf)}
        stroke={waistbandColor}
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.82"
      />
    </g>
  );
}

// Seamless layered athletic silhouette renderer with fitted shorts and accented apparatus.
function renderRig(rig, accentColor, t = 1) {
  const activeFrame = rig.start
    ? (rig.mid
        ? (t <= 0.5
            ? interpolateFrame(rig.start, rig.mid, t * 2)
            : interpolateFrame(rig.mid, rig.peak, (t - 0.5) * 2))
        : interpolateFrame(rig.start, rig.peak, t))
    : rig.peak;

  const nearArm = resolveLimb(activeFrame.nearArm, 23, 21);
  const farArm = resolveLimb(activeFrame.farArm, 23, 21);
  const nearLeg = resolveLimb(activeFrame.nearLeg, 28, 27);
  const farLeg = resolveLimb(activeFrame.farLeg, 28, 27);
  const resolvedFrame = { ...activeFrame, nearArm, farArm, nearLeg, farLeg };
  const isFront = activeFrame.view === 'front';

  return (
    <>
      <ApparatusBack app={rig.app} frame={resolvedFrame} accent={accentColor} />

      {/* Layer 2: Far limbs (composited as a single translucent group — zero dark joint dots) */}
      {!isFront && (farArm || farLeg) && (
        <g fill="currentColor" opacity="0.36">
          <LegPaths limb={farLeg} />
          <ArmPaths limb={farArm} />
        </g>
      )}
      {!isFront && <ShortsLayer frame={resolvedFrame} accent={accentColor} layer="far" />}

      {/* Layer 3: Solid athletic torso & legs -> fitted shorts -> foreground near arm */}
      <g fill="currentColor">
        {isFront && (
          <>
            <LegPaths limb={farLeg} />
            <ArmPaths limb={farArm} />
          </>
        )}
        <TorsoPaths frame={resolvedFrame} />
        <LegPaths limb={nearLeg} />
      </g>

      <ShortsLayer frame={resolvedFrame} accent={accentColor} layer="near" />

      <g fill="currentColor">
        <ArmPaths limb={nearArm} />
      </g>

      <ApparatusFront app={rig.app} frame={resolvedFrame} accent={accentColor} />
    </>
  );
}

// ── Helper Builders for Clean, Anatomically Consistent Rigs ──────────────────

const FLOOR_Y = 166;

// Locked straight limb (prevents IK elbow/knee sag on planks, planche, handstands, levers).
function straightLimb(a, b, tip) {
  return { a, m: lerpPt(a, b, 0.52), b, tip };
}

// Standard side-view push-up builder (faces right: toes anchored left, hands right).
// Rigid body pivots around toes so shoulders travel naturally forward over/past wrists at
// the bottom, driving elbows cleanly UP & BACK above the torso with zero floor penetration.
function makePushupRig({
  handX = 128,
  handY = 164,
  footX = 38,
  footY = 162,
  legLen = 52,
  torsoLen = 45,
  startDeg = 25,
  botDeg = 9,
  handFarOffset = 5,
  app = { floor: FLOOR_Y, shadow: [94, 56] },
  backpack = false,
  rings = false,
  toepadFloorY = null,
} = {}) {
  const footFloor = toepadFloorY ?? (footY + 2);
  // Compute exact straight-arm length at top plank so arms lock cleanly at start and stay
  // 100% glued to the floor/rings throughout the entire descent without drifting.
  const startRad = (startDeg * Math.PI) / 180;
  const topShX = footX + (legLen + torsoLen) * Math.cos(startRad);
  const topShY = footY - (legLen + torsoLen) * Math.sin(startRad);
  const armSpan = Math.hypot(handX - topShX, handY - (topShY + 1));
  const L1 = Math.max(19, Math.min(25, armSpan * 0.51));
  const L2 = Math.max(18, Math.min(24, armSpan * 0.49));
  const makeFrame = (deg) => {
    const rad = (deg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const hip = [footX + legLen * c, footY - legLen * s];
    const sh = [footX + (legLen + torsoLen) * c, footY - (legLen + torsoLen) * s];
    const head = [sh[0] + 17.5 * c, sh[1] - 17.5 * s - 0.5];
    const handTip = { mode: rings ? 'grip' : 'flat', dir: 1, floorY: handY + 2 };
    const footTip = { mode: 'toepad', dir: 1, floorY: footFloor };
    const nearHand = [handX, handY];
    const farHand = [handX + handFarOffset, handY];
    return {
      view: 'side',
      facing: 1,
      head,
      sh,
      hip,
      nearArm: { a: [sh[0], sh[1] + 1], b: nearHand, L1, L2, bend: 'left', tip: handTip },
      farArm: { a: [sh[0] + 3, sh[1] - 1], b: farHand, L1, L2, bend: 'left', tip: handTip },
      nearLeg: straightLimb(hip, [footX, footY - 2], footTip),
      farLeg: straightLimb([hip[0] + 3, hip[1] - 1], [footX + 5, footY - 2], footTip),
      backpack,
      ringsPos: rings ? [nearHand, farHand] : undefined,
    };
  };
  return {
    app,
    start: makeFrame(startDeg),
    peak: makeFrame(botDeg),
  };
}

// Front-view pull-up / chin-up / explosive pull-up builder (symmetrical arms on opposite sides).
function makePullupRig({
  gripHalf = 28,
  barY = 34,
  peakHeadY = 23,
  peakShY = 42,
  weightBelt = false,
  towelDrop = null,
} = {}) {
  const handY = towelDrop ? towelDrop.y : barY;
  const makeFrame = (shY, headY) => {
    const hipY = shY + 42;
    const kneeY = hipY + 27;
    const ankY = kneeY + 26;
    return {
      view: 'front',
      head: [100, headY],
      sh: [100, shY],
      hip: [100, hipY],
      shW: 16,
      hipW: 9.5,
      // Left arm (bends outward-left: bend = -1) & Right arm (bends outward-right: bend = +1)
      farArm: { a: [86, shY + 3], b: [100 - gripHalf, handY], L1: 23, L2: 22, bend: -1, tip: { mode: 'grip' } },
      nearArm: { a: [114, shY + 3], b: [100 + gripHalf, handY], L1: 23, L2: 22, bend: 1, tip: { mode: 'grip' } },
      farLeg: { a: [94, hipY], m: [94, kneeY], b: [95, ankY], tip: { mode: 'pointed' } },
      nearLeg: { a: [106, hipY], m: [106, kneeY], b: [105, ankY], tip: { mode: 'pointed' } },
      weightBelt: weightBelt ? [100, hipY + 18] : null,
    };
  };
  return {
    app: { bar: barY, towelDrop },
    start: makeFrame(handY + 42, handY + 26),
    peak: makeFrame(peakShY, peakHeadY),
  };
}

// Side-view row builder (rigid supine body pivoting on anchored heels toward rings).
function makeRowRig({
  handX = 122,
  handY = 92,
  footX = 38,
  footY = 162,
  elevatedBox = false,
  highElbows = false,
} = {}) {
  const legLen = 51;
  const torsoLen = 44;
  const startDeg = elevatedBox ? -4 : 18;
  const peakDeg = elevatedBox ? 17 : 38;
  const gripY = highElbows ? handY - 8 : handY;
  const sRad = (startDeg * Math.PI) / 180;
  const sShX = footX + (legLen + torsoLen) * Math.cos(sRad);
  const sShY = footY - (legLen + torsoLen) * Math.sin(sRad);
  const armSpan = Math.hypot(handX - sShX, gripY - sShY);
  const L1 = Math.max(20, Math.min(25, armSpan * 0.51));
  const L2 = Math.max(19, Math.min(24, armSpan * 0.49));
  const makeFrame = (deg) => {
    const rad = (deg * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const hip = [footX + legLen * c, footY - legLen * s];
    const sh = [footX + (legLen + torsoLen) * c, footY - (legLen + torsoLen) * s];
    const head = [sh[0] + 17.5 * c, sh[1] - 17.5 * s];
    const nearHand = [handX, gripY];
    const farHand = [handX + 6, gripY];
    const footTip = { mode: 'flexed', dir: 1, floorY: footY + 2 };
    return {
      view: 'side',
      facing: 1,
      head,
      sh,
      hip,
      nearArm: { a: sh, b: nearHand, L1, L2, bend: 'right', tip: { mode: 'grip' } },
      farArm: { a: [sh[0] + 4, sh[1] - 2], b: farHand, L1, L2, bend: 'right', tip: { mode: 'grip' } },
      nearLeg: straightLimb(hip, [footX, footY], footTip),
      farLeg: straightLimb([hip[0] + 3, hip[1] - 1], [footX + 5, footY], footTip),
      ringsPos: [nearHand, farHand],
    };
  };
  return {
    app: {
      floor: FLOOR_Y,
      rings: [[handX, gripY], [handX + 6, gripY]],
      ringAnchorOffsetX: 16,
      box: elevatedBox ? { x: 22, y: 128, w: 32, h: 38 } : null,
      shadow: [96, 50],
    },
    start: makeFrame(startDeg),
    peak: makeFrame(peakDeg),
  };
}

// Side-view dip builder (top straight-arm lockout -> deep shoulder-below-elbow dip).
// Keeps legs cleanly bent above FLOOR_Y and shoulders slightly forward so elbows point up & back.
function makeDipRig({ rings = true } = {}) {
  const handX = 104;
  const handY = 104;
  const makeFrame = (sh, hip, knee, ank) => ({
    view: 'side',
    facing: 1,
    head: [sh[0] + 6, sh[1] - 17],
    sh,
    hip,
    nearArm: { a: [sh[0], sh[1] + 1], b: [handX, handY], L1: 22, L2: 21.5, bend: 'left', tip: { mode: 'grip' } },
    farArm: { a: [sh[0] + 4, sh[1]], b: [handX + 6, handY], L1: 22, L2: 21.5, bend: 'left', tip: { mode: 'grip' } },
    nearLeg: { a: hip, m: knee, b: ank, tip: { mode: 'pointed' } },
    farLeg: { a: [hip[0] + 3, hip[1]], m: [knee[0] + 3, knee[1]], b: [ank[0] + 4, ank[1]], tip: { mode: 'pointed' } },
    ringsPos: rings ? [[handX, handY], [handX + 6, handY]] : undefined,
  });
  return {
    app: rings
      ? { rings: [[handX, handY], [handX + 6, handY]] }
      : { floor: FLOOR_Y, parallettes: [{ x: handX, y: handY, w: 20 }] },
    start: makeFrame([104, 60], [100, 104], [104, 130], [88, 148]),
    peak: makeFrame([116, 100], [98, 140], [104, 154], [82, 156]),
  };
}

// Side-view squat builder (tall stand -> below-parallel full-depth squat).
function makeSquatRig({ backpack = false } = {}) {
  const footX = 104;
  const footY = 162;
  const start = {
    view: 'side',
    facing: 1,
    head: [104, 42],
    sh: [102, 60],
    hip: [100, 104],
    nearArm: backpack
      ? { a: [102, 62], m: [108, 82], b: [112, 68], tip: { mode: 'grip' } }
      : { a: [102, 62], m: [100, 84], b: [104, 104], tip: { mode: 'open' } },
    farArm: backpack
      ? { a: [105, 62], m: [112, 82], b: [116, 68], tip: { mode: 'grip' } }
      : { a: [105, 62], m: [105, 84], b: [108, 104], tip: { mode: 'open' } },
    nearLeg: { a: [100, 104], b: [footX, footY], L1: 29, L2: 29, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    farLeg: { a: [103, 104], b: [footX + 6, footY], L1: 29, L2: 29, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    backpack,
  };
  const peak = {
    view: 'side',
    facing: 1,
    head: [108, 78],
    sh: [102, 95],
    hip: [82, 136],
    nearArm: backpack
      ? { a: [102, 96], m: [114, 114], b: [116, 98], tip: { mode: 'grip' } }
      : { a: [102, 96], m: [124, 96], b: [144, 94], tip: { mode: 'open' } },
    farArm: backpack
      ? { a: [106, 96], m: [118, 114], b: [120, 98], tip: { mode: 'grip' } }
      : { a: [106, 95], m: [128, 94], b: [148, 92], tip: { mode: 'open' } },
    nearLeg: { a: [82, 136], b: [footX, footY], L1: 29, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    farLeg: { a: [86, 136], b: [footX + 6, footY], L1: 29, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    backpack,
  };
  return { app: { floor: FLOOR_Y, shadow: [104, 24] }, start, peak };
}

// ── Complete Canonical Pose Rig Library (All 84 Visual IDs) ──────────────────

const RIGS = {
  // ── Handstand Progression (Static Isometrics, Locked Straight Arms) ──
  hs_wall_back: {
    app: { floor: FLOOR_Y, wall: 144, wallSide: 'right', shadow: [118, 18] },
    peak: {
      view: 'side', facing: -1,
      head: [114, 132], sh: [116, 120], hip: [126, 78],
      nearArm: straightLimb([116, 120], [118, 164], { mode: 'flat', dir: -1, floorY: FLOOR_Y }),
      farArm: straightLimb([119, 120], [122, 164], { mode: 'flat', dir: -1, floorY: FLOOR_Y }),
      nearLeg: { a: [126, 78], m: [134, 52], b: [141, 28], tip: { mode: 'pointed' } },
      farLeg: { a: [128, 78], m: [136, 52], b: [142, 28], tip: { mode: 'pointed' } },
    },
  },
  hs_wall_chest: {
    app: { floor: FLOOR_Y, wall: 144, wallSide: 'right', shadow: [110, 18] },
    peak: {
      view: 'side', facing: 1,
      head: [114, 132], sh: [110, 120], hip: [122, 78],
      nearArm: straightLimb([110, 120], [108, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      farArm: straightLimb([113, 120], [112, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      nearLeg: { a: [122, 78], m: [132, 52], b: [141, 26], tip: { mode: 'pointed' } },
      farLeg: { a: [124, 78], m: [134, 52], b: [142, 26], tip: { mode: 'pointed' } },
    },
  },
  hs_freestanding: {
    app: { floor: FLOOR_Y, shadow: [100, 18] },
    peak: {
      view: 'side', facing: 1,
      head: [100, 133], sh: [100, 120], hip: [100, 76],
      nearArm: straightLimb([100, 120], [100, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      farArm: straightLimb([103, 120], [103, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      nearLeg: { a: [100, 76], m: [100, 48], b: [100, 22], tip: { mode: 'pointed' } },
      farLeg: { a: [102, 76], m: [102, 48], b: [102, 22], tip: { mode: 'pointed' } },
    },
  },

  // ── Planche Progression (Locked Straight Arms + Strong Forward Shoulder Lean) ──
  pl_lean: {
    app: { floor: FLOOR_Y, shadow: [98, 56] },
    peak: {
      view: 'side', facing: 1,
      head: [158, 113], sh: [142, 122], hip: [96, 138], spineMid: [120, 125],
      nearArm: straightLimb([142, 122], [118, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      farArm: straightLimb([145, 121], [122, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      nearLeg: straightLimb([96, 138], [44, 160], { mode: 'toepad', dir: 1, floorY: FLOOR_Y }),
      farLeg: straightLimb([99, 137], [48, 160], { mode: 'toepad', dir: 1, floorY: FLOOR_Y }),
    },
  },
  pl_tuck: {
    app: { floor: FLOOR_Y, parallettes: [{ x: 100, y: 150, w: 18 }], shadow: [100, 28] },
    peak: {
      view: 'side', facing: 1,
      head: [138, 102], sh: [120, 108], hip: [78, 108], spineMid: [99, 100],
      nearArm: straightLimb([120, 108], [100, 150], { mode: 'grip' }),
      farArm: straightLimb([123, 107], [104, 150], { mode: 'grip' }),
      nearLeg: { a: [78, 108], m: [98, 124], b: [76, 136], tip: { mode: 'pointed' } },
      farLeg: { a: [81, 107], m: [101, 123], b: [80, 135], tip: { mode: 'pointed' } },
    },
  },
  pl_adv_tuck: {
    app: { floor: FLOOR_Y, parallettes: [{ x: 106, y: 150, w: 18 }], shadow: [104, 34] },
    peak: {
      view: 'side', facing: 1,
      head: [146, 104], sh: [128, 108], hip: [84, 108], spineMid: [106, 105],
      nearArm: straightLimb([128, 108], [106, 150], { mode: 'grip' }),
      farArm: straightLimb([131, 107], [110, 150], { mode: 'grip' }),
      nearLeg: { a: [84, 108], m: [84, 134], b: [60, 134], tip: { mode: 'pointed' } },
      farLeg: { a: [87, 107], m: [88, 133], b: [64, 133], tip: { mode: 'pointed' } },
    },
  },
  pl_straddle: {
    app: { floor: FLOOR_Y, parallettes: [{ x: 116, y: 150, w: 18 }], shadow: [106, 48] },
    peak: {
      view: 'side', facing: 1,
      head: [158, 104], sh: [140, 108], hip: [96, 108], spineMid: [118, 105],
      nearArm: straightLimb([140, 108], [116, 150], { mode: 'grip' }),
      farArm: straightLimb([143, 107], [120, 150], { mode: 'grip' }),
      nearLeg: { a: [96, 108], m: [68, 114], b: [40, 120], tip: { mode: 'pointed' } },
      farLeg: { a: [98, 107], m: [74, 101], b: [50, 96], tip: { mode: 'pointed' } },
    },
  },
  pl_full: {
    app: { floor: FLOOR_Y, parallettes: [{ x: 118, y: 150, w: 18 }], shadow: [104, 58] },
    peak: {
      view: 'side', facing: 1,
      head: [162, 105], sh: [144, 108], hip: [99, 108], spineMid: [122, 105],
      nearArm: straightLimb([144, 108], [118, 150], { mode: 'grip' }),
      farArm: straightLimb([147, 107], [122, 150], { mode: 'grip' }),
      nearLeg: { a: [99, 108], m: [68, 108], b: [36, 108], tip: { mode: 'pointed' } },
      farLeg: { a: [101, 107], m: [71, 107], b: [39, 107], tip: { mode: 'pointed' } },
    },
  },

  // ── HSPU Progression (True Tripod Head Travel + Anchored Hands + Vertical Forearms) ──
  pike_pushup_floor: {
    app: { floor: FLOOR_Y, shadow: [96, 48] },
    start: {
      view: 'side', facing: 1,
      head: [126, 130], sh: [118, 122], hip: [86, 92],
      nearArm: { a: [118, 122], b: [124, 164], L1: 21.5, L2: 21.2, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [121, 121], b: [128, 164], L1: 21.5, L2: 21.2, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: straightLimb([86, 92], [52, 160], { mode: 'toepad', dir: 1, floorY: FLOOR_Y }),
      farLeg: straightLimb([89, 92], [57, 160], { mode: 'toepad', dir: 1, floorY: FLOOR_Y }),
    },
    peak: {
      view: 'side', facing: 1,
      head: [146, 155], sh: [132, 144], hip: [100, 113],
      nearArm: { a: [132, 144], b: [124, 164], L1: 21.5, L2: 21.2, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [135, 143], b: [128, 164], L1: 21.5, L2: 21.2, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: straightLimb([100, 113], [52, 160], { mode: 'toepad', dir: 1, floorY: FLOOR_Y }),
      farLeg: straightLimb([103, 113], [57, 160], { mode: 'toepad', dir: 1, floorY: FLOOR_Y }),
    },
  },
  hspu_pike: {
    app: { floor: FLOOR_Y, box: { x: 24, y: 118, w: 38, h: 48 }, shadow: [120, 26] },
    start: {
      view: 'side', facing: 1,
      head: [122, 130], sh: [118, 120], hip: [104, 78],
      nearArm: { a: [118, 120], b: [120, 164], L1: 22.5, L2: 22, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [121, 120], b: [124, 164], L1: 22.5, L2: 22, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: straightLimb([104, 78], [52, 116], { mode: 'toepad', dir: 1, floorY: 118 }),
      farLeg: straightLimb([107, 78], [56, 116], { mode: 'toepad', dir: 1, floorY: 118 }),
    },
    peak: {
      view: 'side', facing: 1,
      head: [142, 155], sh: [128, 144], hip: [112, 102],
      nearArm: { a: [128, 144], b: [120, 164], L1: 22.5, L2: 22, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [131, 144], b: [124, 164], L1: 22.5, L2: 22, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: straightLimb([112, 102], [52, 116], { mode: 'toepad', dir: 1, floorY: 118 }),
      farLeg: straightLimb([115, 102], [56, 116], { mode: 'toepad', dir: 1, floorY: 118 }),
    },
  },
  hspu_wall_back: {
    app: { floor: FLOOR_Y, wall: 144, wallSide: 'right', shadow: [114, 20] },
    start: {
      view: 'side', facing: -1,
      head: [114, 132], sh: [116, 120], hip: [126, 78],
      nearArm: { a: [116, 120], b: [118, 164], L1: 22.5, L2: 22, bend: 'right', tip: { mode: 'flat', dir: -1, floorY: FLOOR_Y } },
      farArm: { a: [119, 120], b: [122, 164], L1: 22.5, L2: 22, bend: 'right', tip: { mode: 'flat', dir: -1, floorY: FLOOR_Y } },
      nearLeg: { a: [126, 78], m: [134, 52], b: [141, 28], tip: { mode: 'pointed' } },
      farLeg: { a: [128, 78], m: [136, 52], b: [142, 28], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: -1,
      head: [98, 155], sh: [108, 144], hip: [120, 102],
      nearArm: { a: [108, 144], b: [118, 164], L1: 22.5, L2: 22, bend: 'right', tip: { mode: 'flat', dir: -1, floorY: FLOOR_Y } },
      farArm: { a: [111, 144], b: [122, 164], L1: 22.5, L2: 22, bend: 'right', tip: { mode: 'flat', dir: -1, floorY: FLOOR_Y } },
      nearLeg: { a: [120, 102], m: [131, 76], b: [141, 52], tip: { mode: 'pointed' } },
      farLeg: { a: [122, 102], m: [133, 76], b: [142, 52], tip: { mode: 'pointed' } },
    },
  },
  hspu_wall_chest: {
    app: { floor: FLOOR_Y, wall: 144, wallSide: 'right', shadow: [112, 20] },
    start: {
      view: 'side', facing: 1,
      head: [114, 132], sh: [110, 120], hip: [122, 78],
      nearArm: { a: [110, 120], b: [108, 164], L1: 22.5, L2: 22, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [113, 120], b: [112, 164], L1: 22.5, L2: 22, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: { a: [122, 78], m: [132, 52], b: [141, 26], tip: { mode: 'pointed' } },
      farLeg: { a: [124, 78], m: [134, 52], b: [142, 26], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [128, 155], sh: [120, 144], hip: [130, 102],
      nearArm: { a: [120, 144], b: [108, 164], L1: 22.5, L2: 22, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [123, 144], b: [112, 164], L1: 22.5, L2: 22, bend: 'left', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: { a: [130, 102], m: [136, 76], b: [141, 50], tip: { mode: 'pointed' } },
      farLeg: { a: [132, 102], m: [138, 76], b: [142, 50], tip: { mode: 'pointed' } },
    },
  },
  hspu_freestanding: {
    app: { floor: FLOOR_Y, parallettes: [{ x: 78, y: 152, endOn: true }, { x: 122, y: 152, endOn: true }], shadow: [100, 32] },
    start: {
      view: 'front',
      head: [100, 122], sh: [100, 110], hip: [100, 68], shW: 15.5, hipW: 9.5,
      farArm: { a: [86, 110], b: [78, 152], L1: 22, L2: 21, bend: 'left', tip: { mode: 'grip' } },
      nearArm: { a: [114, 110], b: [122, 152], L1: 22, L2: 21, bend: 'right', tip: { mode: 'grip' } },
      farLeg: { a: [95, 68], m: [95, 44], b: [96, 20], tip: { mode: 'pointed' } },
      nearLeg: { a: [105, 68], m: [105, 44], b: [104, 20], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'front',
      head: [100, 156], sh: [100, 144], hip: [100, 102], shW: 15.5, hipW: 9.5,
      farArm: { a: [86, 144], b: [78, 152], L1: 22, L2: 21, bend: 'left', tip: { mode: 'grip' } },
      nearArm: { a: [114, 144], b: [122, 152], L1: 22, L2: 21, bend: 'right', tip: { mode: 'grip' } },
      farLeg: { a: [95, 102], m: [95, 76], b: [96, 52], tip: { mode: 'pointed' } },
      nearLeg: { a: [105, 102], m: [105, 76], b: [104, 52], tip: { mode: 'pointed' } },
    },
  },

  // ── Push Strength & Rings ──
  pushup: makePushupRig(),
  weighted_pushup: makePushupRig({ backpack: true }),
  close_grip_pushup: makePushupRig({ handX: 126, handFarOffset: 3 }),
  diamond_pushup: makePushupRig({ handX: 127, handFarOffset: 1 }),
  deficitpushup: makePushupRig({
    handX: 124, handY: 148, footX: 40, footY: 162, startDeg: 35, botDeg: 9,
    app: { floor: FLOOR_Y, parallettes: [{ x: 126, y: 148, w: 16 }], shadow: [94, 56] },
  }),
  ring_pushup_elev: makePushupRig({
    handX: 132, handY: 126, footX: 46, footY: 124, legLen: 50, torsoLen: 44, startDeg: 24, botDeg: 2,
    handFarOffset: 6, rings: true, toepadFloorY: 126,
    app: { floor: FLOOR_Y, rings: [[132, 126], [138, 126]], box: { x: 22, y: 126, w: 34, h: 40 }, shadow: [96, 52] },
  }),
  pppu: makePushupRig({ handX: 110, footX: 38, startDeg: 24, botDeg: 9 }),
  archer_pushup: {
    app: { floor: FLOOR_Y, shadow: [100, 62] },
    start: {
      view: 'front',
      head: [100, 96], sh: [100, 112], hip: [100, 138], shW: 15, hipW: 10,
      farArm: straightLimb([86, 114], [44, 164], { mode: 'flat', dir: -1, floorY: FLOOR_Y }),
      nearArm: { a: [114, 114], b: [156, 164], L1: 33, L2: 33, bend: 'right', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [94, 138], m: [90, 150], b: [86, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      nearLeg: { a: [106, 138], m: [110, 150], b: [114, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
    },
    peak: {
      view: 'front',
      head: [130, 124], sh: [128, 138], hip: [110, 154], shW: 15, hipW: 10,
      farArm: straightLimb([114, 140], [44, 164], { mode: 'flat', dir: -1, floorY: FLOOR_Y }),
      nearArm: { a: [142, 140], b: [156, 164], L1: 22, L2: 21, bend: 'right', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [102, 154], m: [94, 158], b: [86, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      nearLeg: { a: [118, 154], m: [116, 158], b: [114, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
    },
  },
  ringdip: makeDipRig({ rings: true }),
  dip: makeDipRig({ rings: false }),
  chairdip: {
    app: { floor: FLOOR_Y, chair: { x: 122, seatY: 118 }, shadow: [86, 40] },
    start: {
      view: 'side', facing: -1,
      head: [116, 62], sh: [116, 78], hip: [106, 118],
      nearArm: { a: [116, 78], b: [124, 118], L1: 21, L2: 20.5, bend: 'right', tip: { mode: 'grip' } },
      farArm: { a: [113, 78], b: [120, 118], L1: 21, L2: 20.5, bend: 'right', tip: { mode: 'grip' } },
      nearLeg: straightLimb([106, 118], [56, 162], { mode: 'flexed', dir: -1, floorY: FLOOR_Y }),
      farLeg: straightLimb([103, 118], [50, 162], { mode: 'flexed', dir: -1, floorY: FLOOR_Y }),
    },
    peak: {
      view: 'side', facing: -1,
      head: [112, 92], sh: [112, 108], hip: [104, 146],
      nearArm: { a: [112, 108], b: [124, 118], L1: 21, L2: 20.5, bend: 'right', tip: { mode: 'grip' } },
      farArm: { a: [109, 108], b: [120, 118], L1: 21, L2: 20.5, bend: 'right', tip: { mode: 'grip' } },
      nearLeg: straightLimb([104, 146], [56, 162], { mode: 'flexed', dir: -1, floorY: FLOOR_Y }),
      farLeg: straightLimb([101, 146], [50, 162], { mode: 'flexed', dir: -1, floorY: FLOOR_Y }),
    },
  },
  ringsupport: {
    app: { rings: [[76, 104], [124, 104]] },
    peak: {
      view: 'front',
      head: [100, 44], sh: [100, 60], hip: [100, 104], shW: 16, hipW: 9.5,
      farArm: straightLimb([84, 62], [76, 104], { mode: 'grip' }),
      nearArm: straightLimb([116, 62], [124, 104], { mode: 'grip' }),
      farLeg: { a: [94, 104], m: [94, 134], b: [95, 164], tip: { mode: 'pointed' } },
      nearLeg: { a: [106, 104], m: [106, 134], b: [105, 164], tip: { mode: 'pointed' } },
      ringsPos: [[76, 104], [124, 104]],
    },
  },

  // ── Front & Back Lever Progression (Static Isometrics, Side-View Bar Cross-Section) ──
  fl_tuck: {
    app: { barDot: { x: 102, y: 34, mount: 'top' } },
    peak: {
      view: 'side', facing: 1,
      head: [66, 92], sh: [84, 94], hip: [128, 94],
      nearArm: straightLimb([84, 94], [102, 34], { mode: 'grip' }),
      farArm: straightLimb([80, 93], [100, 34], { mode: 'grip' }),
      nearLeg: { a: [128, 94], m: [108, 74], b: [130, 66], tip: { mode: 'pointed' } },
      farLeg: { a: [125, 93], m: [105, 73], b: [127, 65], tip: { mode: 'pointed' } },
    },
  },
  fl_adv_tuck: {
    app: { barDot: { x: 96, y: 34, mount: 'top' } },
    peak: {
      view: 'side', facing: 1,
      head: [58, 92], sh: [76, 94], hip: [120, 94],
      nearArm: straightLimb([76, 94], [96, 34], { mode: 'grip' }),
      farArm: straightLimb([72, 93], [94, 34], { mode: 'grip' }),
      nearLeg: { a: [120, 94], m: [120, 66], b: [144, 66], tip: { mode: 'pointed' } },
      farLeg: { a: [117, 93], m: [117, 65], b: [141, 65], tip: { mode: 'pointed' } },
    },
  },
  fl_straddle: {
    app: { barDot: { x: 90, y: 34, mount: 'top' } },
    peak: {
      view: 'side', facing: 1,
      head: [46, 92], sh: [64, 94], hip: [108, 94],
      nearArm: straightLimb([64, 94], [90, 34], { mode: 'grip' }),
      farArm: straightLimb([60, 93], [88, 34], { mode: 'grip' }),
      nearLeg: { a: [108, 94], m: [134, 100], b: [160, 105], tip: { mode: 'pointed' } },
      farLeg: { a: [106, 93], m: [130, 86], b: [154, 80], tip: { mode: 'pointed' } },
    },
  },
  fl_half_lay: {
    app: { barDot: { x: 92, y: 34, mount: 'top' } },
    peak: {
      view: 'side', facing: 1,
      head: [48, 92], sh: [66, 94], hip: [110, 94],
      nearArm: straightLimb([66, 94], [92, 34], { mode: 'grip' }),
      farArm: straightLimb([62, 93], [90, 34], { mode: 'grip' }),
      nearLeg: { a: [110, 94], m: [138, 94], b: [138, 120], tip: { mode: 'pointed' } },
      farLeg: { a: [108, 93], m: [135, 93], b: [135, 119], tip: { mode: 'pointed' } },
    },
  },
  fl_full: {
    app: { barDot: { x: 84, y: 34, mount: 'top' } },
    peak: {
      view: 'side', facing: 1,
      head: [38, 92], sh: [56, 94], hip: [100, 94],
      nearArm: straightLimb([56, 94], [84, 34], { mode: 'grip' }),
      farArm: straightLimb([52, 93], [82, 34], { mode: 'grip' }),
      nearLeg: { a: [100, 94], m: [130, 94], b: [160, 94], tip: { mode: 'pointed' } },
      farLeg: { a: [98, 93], m: [128, 93], b: [158, 93], tip: { mode: 'pointed' } },
    },
  },
  bl_tuck: {
    app: { barDot: { x: 100, y: 34, mount: 'top' } },
    peak: {
      view: 'side', facing: 1,
      head: [138, 96], sh: [120, 94], hip: [76, 94],
      nearArm: straightLimb([120, 94], [100, 34], { mode: 'grip' }),
      farArm: straightLimb([124, 93], [102, 34], { mode: 'grip' }),
      nearLeg: { a: [76, 94], m: [96, 116], b: [74, 126], tip: { mode: 'pointed' } },
      farLeg: { a: [80, 93], m: [100, 115], b: [78, 125], tip: { mode: 'pointed' } },
    },
  },

  // ── Pull Strength, Door Pull-Ups & Rows ──
  pullup: makePullupRig({ gripHalf: 28 }),
  weighted_pullup: makePullupRig({ gripHalf: 28, weightBelt: true }),
  chinup: makePullupRig({ gripHalf: 16 }),
  explosive_pullup: makePullupRig({ gripHalf: 30, peakHeadY: 16, peakShY: 34 }),
  towel_pullup: makePullupRig({ gripHalf: 7, barY: 28, towelDrop: { x: 100, y: 50 }, peakHeadY: 36, peakShY: 54 }),
  door_pullup: {
    app: { floor: 174, door: { x: 134, topY: 34 } },
    start: {
      view: 'side', facing: 1,
      head: [110, 62], sh: [110, 78], hip: [106, 120],
      nearArm: { a: [110, 78], b: [134, 34], L1: 25.5, L2: 24.5, bend: 'down', tip: { mode: 'grip' } },
      farArm: { a: [114, 77], b: [138, 34], L1: 25.5, L2: 24.5, bend: 'down', tip: { mode: 'grip' } },
      nearLeg: { a: [106, 120], m: [118, 144], b: [104, 166], tip: { mode: 'pointed' } },
      farLeg: { a: [109, 120], m: [122, 144], b: [108, 166], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [116, 24], sh: [112, 42], hip: [106, 86],
      nearArm: { a: [112, 42], b: [134, 34], L1: 25.5, L2: 24.5, bend: 'down', tip: { mode: 'grip' } },
      farArm: { a: [116, 41], b: [138, 34], L1: 25.5, L2: 24.5, bend: 'down', tip: { mode: 'grip' } },
      nearLeg: { a: [106, 86], m: [118, 112], b: [104, 136], tip: { mode: 'pointed' } },
      farLeg: { a: [109, 86], m: [122, 112], b: [108, 136], tip: { mode: 'pointed' } },
    },
  },
  scap_pullup: makePullupRig({ gripHalf: 24, peakHeadY: 50, peakShY: 66 }),
  muscleup: {
    // Side-view bar cross-section strictly IN FRONT of the torso (x = 114, y = 92).
    // Because sh.x < bar.x across hang -> pull -> transition -> dip lockout,
    // bend: 'down' sweeps the elbow in one continuous arc: under the bar on the
    // high pull, tucked directly beneath the wrists at bar height, behind the ribs
    // during the dip transition, and locked straight at top support.
    app: { barDot: { x: 114, y: 92, mount: 'floor' } },
    start: {
      view: 'side', facing: 1,
      head: [100, 114], sh: [100, 130], hip: [98, 166],
      nearArm: { a: [100, 130], b: [114, 92], L1: 21, L2: 20.5, bend: 'down', tip: { mode: 'grip' } },
      farArm: { a: [103, 129], b: [114, 92], L1: 21, L2: 20.5, bend: 'down', tip: { mode: 'grip' } },
      nearLeg: { a: [98, 166], m: [100, 178], b: [86, 178], tip: { mode: 'pointed' } },
      farLeg: { a: [101, 166], m: [103, 178], b: [89, 178], tip: { mode: 'pointed' } },
    },
    mid: {
      view: 'side', facing: 1,
      head: [120, 72], sh: [104, 84], hip: [94, 122],
      nearArm: { a: [104, 84], b: [114, 92], L1: 21, L2: 20.5, bend: 'down', tip: { mode: 'grip' } },
      farArm: { a: [107, 83], b: [114, 92], L1: 21, L2: 20.5, bend: 'down', tip: { mode: 'grip' } },
      nearLeg: { a: [94, 122], m: [102, 148], b: [92, 170], tip: { mode: 'pointed' } },
      farLeg: { a: [97, 122], m: [105, 148], b: [95, 170], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [108, 36], sh: [104, 52], hip: [102, 91],
      nearArm: { a: [104, 52], b: [114, 92], L1: 21, L2: 20.5, bend: 'down', tip: { mode: 'grip' } },
      farArm: { a: [107, 52], b: [114, 92], L1: 21, L2: 20.5, bend: 'down', tip: { mode: 'grip' } },
      nearLeg: { a: [102, 91], m: [102, 121], b: [100, 151], tip: { mode: 'pointed' } },
      farLeg: { a: [105, 91], m: [105, 121], b: [103, 151], tip: { mode: 'pointed' } },
    },
  },
  skin_the_cat: {
    app: { rings: [[100, 48], [106, 48]] },
    start: {
      view: 'side', facing: 1,
      head: [98, 78], sh: [98, 94], hip: [98, 136],
      nearArm: straightLimb([98, 94], [100, 48], { mode: 'grip' }),
      farArm: straightLimb([102, 94], [106, 48], { mode: 'grip' }),
      nearLeg: { a: [98, 136], m: [118, 118], b: [98, 112], tip: { mode: 'pointed' } },
      farLeg: { a: [101, 136], m: [121, 118], b: [101, 112], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [112, 112], sh: [100, 96], hip: [96, 138], spineMid: [104, 118],
      nearArm: straightLimb([100, 96], [100, 48], { mode: 'grip' }),
      farArm: straightLimb([104, 96], [106, 48], { mode: 'grip' }),
      nearLeg: { a: [96, 138], m: [96, 162], b: [94, 182], tip: { mode: 'pointed' } },
      farLeg: { a: [99, 138], m: [99, 162], b: [97, 182], tip: { mode: 'pointed' } },
    },
  },
  flrow: {
    app: { barDot: { x: 96, y: 34, mount: 'top' } },
    start: {
      view: 'side', facing: 1,
      head: [66, 82], sh: [84, 84], hip: [128, 84],
      nearArm: { a: [84, 84], b: [96, 34], L1: 26, L2: 26, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [80, 83], b: [94, 34], L1: 26, L2: 26, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [128, 84], m: [110, 64], b: [132, 58], tip: { mode: 'pointed' } },
      farLeg: { a: [125, 83], m: [107, 63], b: [129, 57], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [66, 56], sh: [84, 58], hip: [128, 58],
      nearArm: { a: [84, 58], b: [96, 34], L1: 26, L2: 26, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [80, 57], b: [94, 34], L1: 26, L2: 26, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [128, 58], m: [110, 38], b: [132, 32], tip: { mode: 'pointed' } },
      farLeg: { a: [125, 57], m: [107, 37], b: [129, 31], tip: { mode: 'pointed' } },
    },
  },
  ringrow: makeRowRig({ elevatedBox: false }),
  feet_elev_row: makeRowRig({ elevatedBox: true, footX: 40, footY: 126 }),
  rear_delt_row: makeRowRig({ elevatedBox: false, highElbows: true }),
  door_row: {
    app: { floor: FLOOR_Y, door: { x: 140, topY: 36, handleY: 94 }, shadow: [100, 44] },
    start: {
      view: 'side', facing: 1,
      head: [78, 80], sh: [90, 92], hip: [106, 130],
      nearArm: { a: [90, 92], b: [136, 94], L1: 24, L2: 23, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [94, 91], b: [140, 94], L1: 24, L2: 23, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [106, 130], b: [126, 162], L1: 27, L2: 26, bend: -1, tip: { mode: 'flexed', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [110, 130], b: [131, 162], L1: 27, L2: 26, bend: -1, tip: { mode: 'flexed', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [112, 62], sh: [114, 78], hip: [118, 120],
      nearArm: { a: [114, 78], b: [136, 94], L1: 24, L2: 23, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [118, 77], b: [140, 94], L1: 24, L2: 23, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [118, 120], b: [126, 162], L1: 27, L2: 26, bend: -1, tip: { mode: 'flexed', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [122, 120], b: [131, 162], L1: 27, L2: 26, bend: -1, tip: { mode: 'flexed', dir: 1, floorY: FLOOR_Y } },
    },
  },
  reardeltfly: {
    app: { floor: FLOOR_Y, rings: [[96, 88], [104, 88]], ringAnchor: [100, 10], shadow: [100, 26] },
    start: {
      view: 'front',
      head: [100, 56], sh: [100, 72], hip: [100, 114], shW: 15, hipW: 9.5,
      farArm: { a: [86, 74], m: [90, 82], b: [96, 88], tip: { mode: 'grip' } },
      nearArm: { a: [114, 74], m: [110, 82], b: [104, 88], tip: { mode: 'grip' } },
      farLeg: { a: [94, 114], m: [93, 138], b: [92, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      nearLeg: { a: [106, 114], m: [107, 138], b: [108, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      ringsPos: [[96, 88], [104, 88]],
    },
    peak: {
      view: 'front',
      head: [100, 48], sh: [100, 64], hip: [100, 108], shW: 16, hipW: 9.5,
      farArm: { a: [84, 66], m: [62, 66], b: [42, 68], tip: { mode: 'grip' } },
      nearArm: { a: [116, 66], m: [138, 66], b: [158, 68], tip: { mode: 'grip' } },
      farLeg: { a: [94, 108], m: [93, 136], b: [92, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      nearLeg: { a: [106, 108], m: [107, 136], b: [108, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      ringsPos: [[42, 68], [158, 68]],
    },
  },
  backpack_row: {
    app: { floor: FLOOR_Y, shadow: [96, 30] },
    start: {
      view: 'side', facing: 1,
      head: [136, 76], sh: [120, 86], hip: [82, 106],
      nearArm: { a: [120, 86], b: [122, 130], L1: 23, L2: 22, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [123, 85], b: [126, 130], L1: 23, L2: 22, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [82, 106], b: [90, 162], L1: 29, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [86, 106], b: [96, 162], L1: 29, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      handBag: [124, 130],
    },
    peak: {
      view: 'side', facing: 1,
      head: [136, 76], sh: [120, 86], hip: [82, 106],
      nearArm: { a: [120, 86], b: [106, 106], L1: 23, L2: 22, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [123, 85], b: [110, 106], L1: 23, L2: 22, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [82, 106], b: [90, 162], L1: 29, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [86, 106], b: [96, 162], L1: 29, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      handBag: [108, 106],
    },
  },
  ring_curl: {
    app: { floor: FLOOR_Y, rings: [[124, 88], [130, 88]], ringAnchorOffsetX: 16, shadow: [92, 42] },
    start: {
      view: 'side', facing: 1,
      head: [70, 96], sh: [82, 108], hip: [102, 138],
      nearArm: { a: [82, 108], b: [124, 88], L1: 24, L2: 23, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [85, 107], b: [130, 88], L1: 24, L2: 23, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [102, 138], b: [128, 162], L1: 25, L2: 24, bend: -1, tip: { mode: 'flexed', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [105, 138], b: [134, 162], L1: 25, L2: 24, bend: -1, tip: { mode: 'flexed', dir: 1, floorY: FLOOR_Y } },
      ringsPos: [[124, 88], [130, 88]],
    },
    peak: {
      view: 'side', facing: 1,
      head: [106, 74], sh: [106, 90], hip: [114, 128],
      nearArm: { a: [106, 90], b: [124, 88], L1: 24, L2: 23, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [110, 89], b: [130, 88], L1: 24, L2: 23, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [114, 128], b: [128, 162], L1: 25, L2: 24, bend: -1, tip: { mode: 'flexed', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [117, 128], b: [134, 162], L1: 25, L2: 24, bend: -1, tip: { mode: 'flexed', dir: 1, floorY: FLOOR_Y } },
      ringsPos: [[124, 88], [130, 88]],
    },
  },
  curl: {
    app: { floor: FLOOR_Y, shadow: [100, 20] },
    start: {
      view: 'side', facing: 1,
      head: [102, 42], sh: [100, 58], hip: [100, 102],
      nearArm: { a: [100, 60], m: [100, 83], b: [102, 104], tip: { mode: 'grip' } },
      farArm: { a: [103, 60], m: [104, 83], b: [106, 104], tip: { mode: 'grip' } },
      nearLeg: { a: [100, 102], b: [100, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [103, 102], b: [105, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      db: [[102, 105]],
    },
    peak: {
      view: 'side', facing: 1,
      head: [102, 42], sh: [100, 58], hip: [100, 102],
      nearArm: { a: [100, 60], m: [103, 83], b: [116, 65], tip: { mode: 'grip' } },
      farArm: { a: [103, 60], m: [106, 83], b: [119, 66], tip: { mode: 'grip' } },
      nearLeg: { a: [100, 102], b: [100, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [103, 102], b: [105, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      db: [[117, 64]],
    },
  },
  iso_curl: {
    app: { floor: FLOOR_Y, shadow: [100, 20] },
    start: {
      view: 'side', facing: 1,
      head: [102, 42], sh: [100, 58], hip: [100, 102],
      nearArm: { a: [100, 60], m: [102, 83], b: [114, 98], tip: { mode: 'grip' } },
      farArm: { a: [103, 60], m: [110, 80], b: [115, 95], tip: { mode: 'open' } },
      nearLeg: { a: [100, 102], b: [100, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [103, 102], b: [105, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [102, 42], sh: [100, 58], hip: [100, 102],
      nearArm: { a: [100, 60], m: [103, 83], b: [118, 68], tip: { mode: 'grip' } },
      farArm: { a: [103, 60], m: [114, 78], b: [119, 65], tip: { mode: 'open' } },
      nearLeg: { a: [100, 102], b: [100, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [103, 102], b: [105, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    },
  },
  facepull: {
    app: { floor: FLOOR_Y, bandAnchor: [164, 58], shadow: [86, 22] },
    start: {
      view: 'side', facing: 1,
      head: [88, 44], sh: [86, 60], hip: [86, 104],
      nearArm: { a: [86, 60], m: [108, 60], b: [130, 58], tip: { mode: 'grip' } },
      farArm: { a: [89, 59], m: [111, 59], b: [133, 57], tip: { mode: 'grip' } },
      nearLeg: { a: [86, 104], b: [84, 162], L1: 30, L2: 29, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [89, 104], b: [92, 162], L1: 30, L2: 29, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [88, 44], sh: [86, 60], hip: [86, 104],
      nearArm: { a: [86, 60], m: [68, 56], b: [88, 44], tip: { mode: 'grip' } },
      farArm: { a: [89, 59], m: [73, 54], b: [92, 43], tip: { mode: 'grip' } },
      nearLeg: { a: [86, 104], b: [84, 162], L1: 30, L2: 29, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [89, 104], b: [92, 162], L1: 30, L2: 29, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    },
  },
  prone_lat_hold: {
    app: { floor: FLOOR_Y, shadow: [100, 62] },
    peak: {
      view: 'side', facing: 1,
      head: [154, 146], sh: [136, 152], hip: [92, 158], spineMid: [114, 158],
      nearArm: { a: [136, 152], m: [112, 146], b: [118, 154], tip: { mode: 'open' } },
      farArm: { a: [138, 150], m: [116, 144], b: [122, 152], tip: { mode: 'open' } },
      nearLeg: { a: [92, 158], m: [64, 160], b: [36, 162], tip: { mode: 'pointed' } },
      farLeg: { a: [95, 157], m: [67, 159], b: [39, 161], tip: { mode: 'pointed' } },
    },
  },
  prone_w_raise: {
    app: { floor: FLOOR_Y, shadow: [100, 62] },
    start: {
      view: 'side', facing: 1,
      head: [152, 155], sh: [134, 157], hip: [90, 159],
      nearArm: { a: [134, 157], m: [152, 158], b: [168, 160], tip: { mode: 'open' } },
      farArm: { a: [136, 155], m: [154, 156], b: [170, 158], tip: { mode: 'open' } },
      nearLeg: { a: [90, 159], m: [62, 161], b: [34, 162], tip: { mode: 'pointed' } },
      farLeg: { a: [93, 158], m: [65, 160], b: [37, 161], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [154, 142], sh: [136, 148], hip: [90, 159], spineMid: [114, 157],
      nearArm: { a: [136, 148], m: [118, 138], b: [132, 134], tip: { mode: 'open' } },
      farArm: { a: [138, 146], m: [122, 136], b: [136, 132], tip: { mode: 'open' } },
      nearLeg: { a: [90, 159], m: [62, 161], b: [34, 162], tip: { mode: 'pointed' } },
      farLeg: { a: [93, 158], m: [65, 160], b: [37, 161], tip: { mode: 'pointed' } },
    },
  },

  // ── Legs (Full-Depth Squats, Hinges, Calves) ──
  squat: makeSquatRig({ backpack: false }),
  backpack_squat: makeSquatRig({ backpack: true }),
  pistol: {
    app: { floor: FLOOR_Y, shadow: [96, 22] },
    start: {
      view: 'side', facing: 1,
      head: [96, 42], sh: [94, 58], hip: [94, 102],
      nearArm: { a: [94, 60], m: [116, 62], b: [138, 62], tip: { mode: 'open' } },
      farArm: { a: [97, 59], m: [119, 61], b: [141, 61], tip: { mode: 'open' } },
      nearLeg: { a: [94, 102], b: [96, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [97, 102], m: [120, 114], b: [144, 126], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [104, 84], sh: [98, 100], hip: [78, 140],
      nearArm: { a: [98, 100], m: [122, 100], b: [146, 98], tip: { mode: 'open' } },
      farArm: { a: [101, 99], m: [125, 99], b: [149, 97], tip: { mode: 'open' } },
      nearLeg: { a: [78, 140], b: [96, 162], L1: 28, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [82, 140], m: [110, 144], b: [138, 146], tip: { mode: 'pointed' } },
    },
  },
  cossack_squat: {
    app: { floor: FLOOR_Y, shadow: [100, 48] },
    start: {
      view: 'front',
      head: [100, 44], sh: [100, 60], hip: [100, 104], shW: 15, hipW: 9.5,
      farArm: { a: [86, 62], m: [84, 82], b: [92, 96], tip: { mode: 'open' } },
      nearArm: { a: [114, 62], m: [116, 82], b: [108, 96], tip: { mode: 'open' } },
      farLeg: { a: [94, 104], b: [60, 162], L1: 34, L2: 34, bend: 1, tip: { mode: 'front', floorY: FLOOR_Y } },
      nearLeg: { a: [106, 104], b: [140, 162], L1: 34, L2: 34, bend: -1, tip: { mode: 'front', floorY: FLOOR_Y } },
    },
    peak: {
      view: 'front',
      head: [126, 78], sh: [126, 94], hip: [128, 136], shW: 15, hipW: 9.5,
      farArm: { a: [112, 96], m: [100, 104], b: [96, 98], tip: { mode: 'open' } },
      nearArm: { a: [140, 96], m: [134, 106], b: [118, 98], tip: { mode: 'open' } },
      farLeg: { a: [120, 136], b: [56, 162], L1: 35, L2: 34, bend: 1, tip: { mode: 'flexed', dir: -1, floorY: FLOOR_Y } },
      nearLeg: { a: [134, 136], b: [142, 162], L1: 28, L2: 28, bend: -1, tip: { mode: 'front', floorY: FLOOR_Y } },
    },
  },
  splitsquat: {
    app: { floor: FLOOR_Y, box: { x: 26, y: 124, w: 34, h: 42 }, shadow: [118, 22] },
    start: {
      view: 'side', facing: 1,
      head: [104, 42], sh: [102, 58], hip: [100, 102],
      nearArm: { a: [102, 60], m: [102, 82], b: [104, 104], tip: { mode: 'grip' } },
      farArm: { a: [105, 60], m: [106, 82], b: [108, 104], tip: { mode: 'grip' } },
      nearLeg: { a: [100, 102], b: [126, 162], L1: 33, L2: 33, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [97, 102], b: [54, 122], L1: 27, L2: 26, bend: -1, tip: { mode: 'toepad', dir: 1, floorY: 124 } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [106, 70], sh: [104, 86], hip: [98, 128],
      nearArm: { a: [104, 88], m: [104, 110], b: [106, 132], tip: { mode: 'grip' } },
      farArm: { a: [107, 88], m: [108, 110], b: [110, 132], tip: { mode: 'grip' } },
      nearLeg: { a: [98, 128], b: [126, 162], L1: 29, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [95, 128], b: [54, 122], L1: 27, L2: 26, bend: -1, tip: { mode: 'toepad', dir: 1, floorY: 124 } },
    },
  },
  floor_split_squat: {
    app: { floor: FLOOR_Y, shadow: [98, 44] },
    start: {
      view: 'side', facing: 1,
      head: [102, 42], sh: [100, 58], hip: [98, 102],
      nearArm: { a: [100, 60], m: [100, 82], b: [100, 102], tip: { mode: 'open' } },
      farArm: { a: [103, 60], m: [104, 82], b: [104, 102], tip: { mode: 'open' } },
      nearLeg: { a: [98, 102], b: [128, 162], L1: 34, L2: 34, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [95, 102], b: [62, 161], L1: 34, L2: 34, bend: -1, tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [104, 72], sh: [102, 88], hip: [98, 130],
      nearArm: { a: [102, 90], m: [102, 112], b: [102, 132], tip: { mode: 'open' } },
      farArm: { a: [105, 90], m: [106, 112], b: [106, 132], tip: { mode: 'open' } },
      nearLeg: { a: [98, 130], b: [128, 162], L1: 29, L2: 28, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [95, 130], b: [62, 161], L1: 28, L2: 28, bend: -1, tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
  },
  stepup: {
    app: { floor: FLOOR_Y, box: { x: 102, y: 122, w: 50, h: 44 }, shadow: [120, 26] },
    start: {
      view: 'side', facing: 1,
      head: [94, 52], sh: [92, 68], hip: [88, 110],
      nearArm: { a: [92, 70], m: [94, 92], b: [96, 112], tip: { mode: 'grip' } },
      farArm: { a: [95, 70], m: [97, 92], b: [99, 112], tip: { mode: 'grip' } },
      nearLeg: { a: [88, 110], b: [122, 119], L1: 28, L2: 27, bend: -1, tip: { mode: 'flat', dir: 1, floorY: 122 } },
      farLeg: { a: [85, 110], b: [76, 162], L1: 28, L2: 27, bend: -1, tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [122, 22], sh: [120, 38], hip: [120, 80],
      nearArm: { a: [120, 40], m: [120, 62], b: [120, 82], tip: { mode: 'grip' } },
      farArm: { a: [123, 40], m: [123, 62], b: [123, 82], tip: { mode: 'grip' } },
      nearLeg: straightLimb([120, 80], [122, 119], { mode: 'flat', dir: 1, floorY: 122 }),
      farLeg: { a: [117, 80], m: [112, 102], b: [108, 124], tip: { mode: 'pointed' } },
    },
  },
  rdl: {
    app: { floor: FLOOR_Y, shadow: [98, 22] },
    start: {
      view: 'side', facing: 1,
      head: [100, 42], sh: [98, 58], hip: [98, 102],
      nearArm: { a: [98, 60], m: [100, 82], b: [102, 104], tip: { mode: 'grip' } },
      farArm: { a: [101, 60], m: [103, 82], b: [105, 104], tip: { mode: 'grip' } },
      nearLeg: { a: [98, 102], b: [100, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [101, 102], b: [105, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      db: [[102, 106]],
    },
    mid: {
      view: 'side', facing: 1,
      head: [129, 59], sh: [117, 70], hip: [89, 103],
      nearArm: { a: [117, 70], m: [115, 92], b: [113, 114], tip: { mode: 'grip' } },
      farArm: { a: [120, 69], m: [118, 91], b: [116, 113], tip: { mode: 'grip' } },
      nearLeg: { a: [89, 103], b: [100, 162], L1: 30.5, L2: 30.5, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [92, 103], b: [105, 162], L1: 30.5, L2: 30.5, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      db: [[113, 116]],
    },
    peak: {
      view: 'side', facing: 1,
      head: [142, 94], sh: [124, 96], hip: [82, 104],
      nearArm: { a: [124, 96], m: [122, 118], b: [120, 140], tip: { mode: 'grip' } },
      farArm: { a: [127, 95], m: [125, 117], b: [123, 139], tip: { mode: 'grip' } },
      nearLeg: { a: [82, 104], b: [100, 162], L1: 31, L2: 31, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [85, 104], b: [105, 162], L1: 31, L2: 31, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      db: [[120, 142]],
    },
  },
  single_leg_hinge: {
    app: { floor: FLOOR_Y, shadow: [100, 22] },
    start: {
      view: 'side', facing: 1,
      head: [100, 42], sh: [98, 58], hip: [98, 102],
      nearArm: { a: [98, 60], m: [100, 82], b: [102, 104], tip: { mode: 'open' } },
      farArm: { a: [101, 60], m: [103, 82], b: [105, 104], tip: { mode: 'open' } },
      nearLeg: { a: [98, 102], b: [100, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [95, 102], m: [92, 130], b: [88, 156], tip: { mode: 'pointed' } },
    },
    mid: {
      view: 'side', facing: 1,
      head: [137, 61], sh: [126, 72], hip: [97, 103],
      nearArm: { a: [126, 72], m: [126, 94], b: [126, 116], tip: { mode: 'open' } },
      farArm: { a: [129, 71], m: [129, 93], b: [129, 115], tip: { mode: 'open' } },
      nearLeg: { a: [97, 103], b: [100, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [96, 103], m: [76, 122], b: [56, 140], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [154, 100], sh: [138, 102], hip: [96, 104],
      nearArm: { a: [138, 102], m: [138, 124], b: [138, 146], tip: { mode: 'open' } },
      farArm: { a: [141, 101], m: [141, 123], b: [141, 145], tip: { mode: 'open' } },
      nearLeg: { a: [96, 104], b: [100, 162], L1: 30, L2: 30, bend: -1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [96, 104], m: [68, 102], b: [40, 100], tip: { mode: 'pointed' } },
    },
  },
  nordic_curl: {
    app: { floor: FLOOR_Y, anchorBar: [50, 158], shadow: [86, 46] },
    start: {
      view: 'side', facing: 1,
      head: [92, 66], sh: [92, 82], hip: [90, 126],
      nearArm: { a: [92, 84], m: [104, 102], b: [116, 94], tip: { mode: 'open' } },
      farArm: { a: [95, 84], m: [107, 102], b: [119, 94], tip: { mode: 'open' } },
      nearLeg: { a: [90, 126], m: [88, 160], b: [52, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [93, 126], m: [91, 160], b: [55, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
    mid: {
      view: 'side', facing: 1,
      head: [135, 86], sh: [125, 98], hip: [102, 134],
      nearArm: { a: [125, 98], m: [136, 114], b: [148, 116], tip: { mode: 'open' } },
      farArm: { a: [128, 97], m: [139, 113], b: [151, 115], tip: { mode: 'open' } },
      nearLeg: { a: [102, 134], m: [88, 160], b: [52, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [105, 134], m: [91, 160], b: [55, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [164, 116], sh: [148, 124], hip: [110, 144],
      nearArm: { a: [148, 124], m: [158, 144], b: [166, 162], tip: { mode: 'open' } },
      farArm: { a: [151, 123], m: [161, 143], b: [169, 162], tip: { mode: 'open' } },
      nearLeg: { a: [110, 144], m: [88, 160], b: [52, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [113, 144], m: [91, 160], b: [55, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
  },
  glute_bridge: {
    app: { floor: FLOOR_Y, shadow: [96, 54] },
    start: {
      view: 'side', facing: 1,
      head: [50, 156], sh: [68, 158], hip: [110, 158],
      nearArm: { a: [68, 158], m: [92, 162], b: [116, 164], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [71, 157], m: [95, 161], b: [119, 164], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: { a: [110, 158], b: [142, 162], L1: 27, L2: 27, bend: 'up', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [112, 157], m: [134, 136], b: [158, 122], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [50, 156], sh: [68, 158], hip: [101, 132],
      nearArm: { a: [68, 158], m: [92, 162], b: [116, 164], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [71, 157], m: [95, 161], b: [119, 164], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: { a: [101, 132], b: [142, 162], L1: 28, L2: 28, bend: 'up', tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [103, 131], m: [129, 110], b: [155, 92], tip: { mode: 'pointed' } },
    },
  },
  calf: {
    app: { floor: FLOOR_Y, box: { x: 80, y: 148, w: 34, h: 18 }, shadow: [100, 22] },
    start: {
      view: 'side', facing: 1,
      head: [100, 38], sh: [98, 54], hip: [98, 98],
      nearArm: { a: [98, 56], m: [98, 78], b: [100, 98], tip: { mode: 'open' } },
      farArm: { a: [101, 56], m: [101, 78], b: [103, 98], tip: { mode: 'open' } },
      nearLeg: { a: [98, 98], b: [104, 150], L1: 27, L2: 27, bend: -1, tip: { mode: 'flat', dir: 1, floorY: 154 } },
      farLeg: { a: [96, 98], m: [100, 124], b: [86, 136], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [100, 26], sh: [98, 42], hip: [98, 86],
      nearArm: { a: [98, 44], m: [98, 66], b: [100, 86], tip: { mode: 'open' } },
      farArm: { a: [101, 44], m: [101, 66], b: [103, 86], tip: { mode: 'open' } },
      nearLeg: { a: [98, 86], b: [104, 140], L1: 28, L2: 27, bend: -1, tip: { mode: 'toepad', dir: 1, floorY: 148 } },
      farLeg: { a: [96, 86], m: [100, 112], b: [86, 124], tip: { mode: 'pointed' } },
    },
  },
  bent_knee_calf: {
    app: { floor: FLOOR_Y, box: { x: 54, y: 118, w: 42, h: 48 }, shadow: [102, 34] },
    start: {
      view: 'side', facing: 1,
      head: [82, 56], sh: [80, 72], hip: [82, 114],
      nearArm: { a: [80, 74], m: [92, 96], b: [112, 110], tip: { mode: 'open' } },
      farArm: { a: [83, 74], m: [95, 96], b: [115, 110], tip: { mode: 'open' } },
      nearLeg: { a: [82, 114], m: [114, 116], b: [118, 162], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [85, 114], m: [118, 116], b: [122, 162], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [82, 56], sh: [80, 72], hip: [82, 114],
      nearArm: { a: [80, 74], m: [92, 94], b: [112, 102], tip: { mode: 'open' } },
      farArm: { a: [83, 74], m: [95, 94], b: [115, 102], tip: { mode: 'open' } },
      nearLeg: { a: [82, 114], m: [114, 106], b: [118, 152], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [85, 114], m: [118, 106], b: [122, 152], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
  },

  // ── Core · L-Sit Progression (Static Isometrics) & Dynamic Core ──
  lsit_tuck: {
    app: { floor: FLOOR_Y, parallettes: [{ x: 96, y: 150, w: 18 }], shadow: [96, 26] },
    peak: {
      view: 'side', facing: 1,
      head: [92, 74], sh: [90, 92], hip: [94, 134],
      nearArm: straightLimb([90, 92], [96, 150], { mode: 'grip' }),
      farArm: straightLimb([94, 92], [100, 150], { mode: 'grip' }),
      nearLeg: { a: [94, 134], m: [116, 118], b: [110, 142], tip: { mode: 'pointed' } },
      farLeg: { a: [97, 133], m: [120, 117], b: [114, 141], tip: { mode: 'pointed' } },
    },
  },
  lsit_full: {
    app: { floor: FLOOR_Y, parallettes: [{ x: 92, y: 150, w: 18 }], shadow: [106, 40] },
    peak: {
      view: 'side', facing: 1,
      head: [84, 74], sh: [84, 92], hip: [90, 134],
      nearArm: straightLimb([84, 92], [92, 150], { mode: 'grip' }),
      farArm: straightLimb([88, 92], [96, 150], { mode: 'grip' }),
      nearLeg: { a: [90, 134], m: [120, 134], b: [150, 134], tip: { mode: 'pointed' } },
      farLeg: { a: [93, 133], m: [123, 133], b: [153, 133], tip: { mode: 'pointed' } },
    },
  },
  lsit_vsit: {
    app: { floor: FLOOR_Y, parallettes: [{ x: 92, y: 150, w: 18 }], shadow: [96, 30] },
    peak: {
      view: 'side', facing: 1,
      head: [78, 76], sh: [80, 94], hip: [98, 134],
      nearArm: straightLimb([80, 94], [92, 150], { mode: 'grip' }),
      farArm: straightLimb([84, 94], [96, 150], { mode: 'grip' }),
      nearLeg: { a: [98, 134], m: [118, 108], b: [138, 82], tip: { mode: 'pointed' } },
      farLeg: { a: [101, 133], m: [121, 107], b: [141, 81], tip: { mode: 'pointed' } },
    },
  },
  hollow: {
    app: { floor: FLOOR_Y, shadow: [100, 52] },
    peak: {
      view: 'side', facing: 1,
      head: [58, 146], sh: [74, 152], hip: [114, 158], spineMid: [94, 160],
      nearArm: { a: [74, 152], m: [52, 142], b: [30, 136], tip: { mode: 'open' } },
      farArm: { a: [76, 150], m: [54, 140], b: [32, 134], tip: { mode: 'open' } },
      nearLeg: { a: [114, 158], m: [142, 152], b: [170, 144], tip: { mode: 'pointed' } },
      farLeg: { a: [116, 157], m: [144, 150], b: [172, 142], tip: { mode: 'pointed' } },
    },
  },
  hollow_rock: {
    app: { floor: FLOOR_Y, shadow: [100, 52] },
    start: {
      view: 'side', facing: 1,
      head: [56, 138], sh: [74, 146], hip: [114, 158], spineMid: [94, 158],
      nearArm: { a: [74, 146], m: [52, 132], b: [32, 122], tip: { mode: 'open' } },
      farArm: { a: [76, 144], m: [54, 130], b: [34, 120], tip: { mode: 'open' } },
      nearLeg: { a: [114, 158], m: [142, 158], b: [170, 156], tip: { mode: 'pointed' } },
      farLeg: { a: [116, 157], m: [144, 157], b: [172, 155], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [60, 154], sh: [76, 158], hip: [114, 154], spineMid: [95, 160],
      nearArm: { a: [76, 158], m: [54, 154], b: [32, 150], tip: { mode: 'open' } },
      farArm: { a: [78, 156], m: [56, 152], b: [34, 148], tip: { mode: 'open' } },
      nearLeg: { a: [114, 154], m: [140, 142], b: [164, 126], tip: { mode: 'pointed' } },
      farLeg: { a: [116, 153], m: [142, 140], b: [166, 124], tip: { mode: 'pointed' } },
    },
  },
  high_plank: {
    app: { floor: FLOOR_Y, shadow: [94, 56] },
    peak: makePushupRig().start,
  },
  scap_pushup: {
    app: { floor: FLOOR_Y, shadow: [94, 56] },
    start: {
      ...makePushupRig({ startDeg: 22 }).start,
      spineMid: [110, 137],
    },
    peak: {
      ...makePushupRig({ startDeg: 27 }).start,
      spineMid: [110, 121],
    },
  },
  hanging_knee: {
    app: { barDot: { x: 98, y: 32, mount: 'top' } },
    start: {
      view: 'side', facing: 1,
      head: [98, 60], sh: [98, 76], hip: [98, 120],
      nearArm: straightLimb([98, 76], [98, 32], { mode: 'grip' }),
      farArm: straightLimb([101, 76], [100, 32], { mode: 'grip' }),
      nearLeg: { a: [98, 120], m: [98, 148], b: [96, 174], tip: { mode: 'pointed' } },
      farLeg: { a: [101, 120], m: [101, 148], b: [99, 174], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [98, 60], sh: [98, 76], hip: [104, 118], spineMid: [96, 98],
      nearArm: straightLimb([98, 76], [98, 32], { mode: 'grip' }),
      farArm: straightLimb([101, 76], [100, 32], { mode: 'grip' }),
      nearLeg: { a: [104, 118], m: [128, 98], b: [116, 124], tip: { mode: 'pointed' } },
      farLeg: { a: [107, 118], m: [131, 98], b: [119, 124], tip: { mode: 'pointed' } },
    },
  },
  legraise: {
    app: { barDot: { x: 90, y: 32, mount: 'top' } },
    start: {
      view: 'side', facing: 1,
      head: [90, 60], sh: [90, 76], hip: [90, 120],
      nearArm: straightLimb([90, 76], [90, 32], { mode: 'grip' }),
      farArm: straightLimb([93, 76], [92, 32], { mode: 'grip' }),
      nearLeg: { a: [90, 120], m: [90, 148], b: [88, 174], tip: { mode: 'pointed' } },
      farLeg: { a: [93, 120], m: [93, 148], b: [91, 174], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [86, 60], sh: [88, 76], hip: [96, 118], spineMid: [88, 98],
      nearArm: straightLimb([88, 76], [90, 32], { mode: 'grip' }),
      farArm: straightLimb([91, 76], [92, 32], { mode: 'grip' }),
      nearLeg: { a: [96, 118], m: [122, 106], b: [148, 92], tip: { mode: 'pointed' } },
      farLeg: { a: [99, 117], m: [125, 105], b: [151, 91], tip: { mode: 'pointed' } },
    },
  },
  reverse_crunch: {
    app: { floor: FLOOR_Y, shadow: [96, 52] },
    start: {
      view: 'side', facing: 1,
      head: [54, 156], sh: [72, 158], hip: [114, 158],
      nearArm: { a: [72, 158], m: [96, 162], b: [120, 164], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [75, 157], m: [99, 161], b: [123, 164], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: { a: [114, 158], m: [140, 144], b: [164, 156], tip: { mode: 'pointed' } },
      farLeg: { a: [116, 157], m: [142, 143], b: [166, 155], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [54, 156], sh: [72, 158], hip: [106, 134], spineMid: [94, 154],
      nearArm: { a: [72, 158], m: [96, 162], b: [120, 164], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farArm: { a: [75, 157], m: [99, 161], b: [123, 164], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: { a: [106, 134], m: [90, 114], b: [114, 112], tip: { mode: 'pointed' } },
      farLeg: { a: [109, 133], m: [93, 113], b: [117, 111], tip: { mode: 'pointed' } },
    },
  },
  dead_bug: {
    app: { floor: FLOOR_Y, shadow: [98, 52] },
    start: {
      view: 'side', facing: 1,
      head: [56, 156], sh: [74, 158], hip: [116, 158],
      nearArm: { a: [74, 158], m: [74, 136], b: [76, 116], tip: { mode: 'open' } },
      farArm: { a: [78, 157], m: [78, 136], b: [80, 116], tip: { mode: 'open' } },
      nearLeg: { a: [116, 158], m: [116, 130], b: [142, 130], tip: { mode: 'pointed' } },
      farLeg: { a: [119, 157], m: [119, 130], b: [145, 130], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [56, 156], sh: [74, 158], hip: [116, 158],
      nearArm: { a: [74, 158], m: [52, 152], b: [30, 148], tip: { mode: 'open' } },
      farArm: { a: [78, 157], m: [78, 136], b: [80, 116], tip: { mode: 'open' } },
      nearLeg: { a: [116, 158], m: [116, 130], b: [142, 130], tip: { mode: 'pointed' } },
      farLeg: { a: [119, 157], m: [146, 154], b: [174, 150], tip: { mode: 'pointed' } },
    },
  },
  dragon_flag_tuck: {
    app: { floor: FLOOR_Y, anchorBar: [42, 156], shadow: [80, 44] },
    start: {
      view: 'side', facing: 1,
      head: [58, 152], sh: [74, 156], hip: [96, 116],
      nearArm: { a: [74, 156], b: [42, 156], L1: 20, L2: 19, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [77, 155], b: [44, 156], L1: 20, L2: 19, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [96, 116], m: [110, 96], b: [122, 114], tip: { mode: 'pointed' } },
      farLeg: { a: [99, 116], m: [113, 96], b: [125, 114], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [58, 152], sh: [74, 156], hip: [116, 142],
      nearArm: { a: [74, 156], b: [42, 156], L1: 20, L2: 19, bend: 1, tip: { mode: 'grip' } },
      farArm: { a: [77, 155], b: [44, 156], L1: 20, L2: 19, bend: 1, tip: { mode: 'grip' } },
      nearLeg: { a: [116, 142], m: [138, 126], b: [126, 148], tip: { mode: 'pointed' } },
      farLeg: { a: [119, 141], m: [141, 125], b: [129, 147], tip: { mode: 'pointed' } },
    },
  },

  // ── Prehab & Mobility ──
  wrist_prep: {
    app: { floor: FLOOR_Y, shadow: [98, 44] },
    start: {
      view: 'side', facing: 1,
      head: [132, 102], sh: [116, 114], hip: [76, 120],
      nearArm: straightLimb([116, 114], [118, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      farArm: straightLimb([119, 113], [122, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      nearLeg: { a: [76, 120], m: [74, 160], b: [44, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [79, 120], m: [78, 160], b: [48, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [152, 106], sh: [134, 116], hip: [92, 120],
      nearArm: straightLimb([134, 116], [118, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      farArm: straightLimb([137, 115], [122, 164], { mode: 'flat', dir: 1, floorY: FLOOR_Y }),
      nearLeg: { a: [92, 120], m: [74, 160], b: [44, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [95, 120], m: [78, 160], b: [48, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
  },
  wall_slide: {
    app: { floor: FLOOR_Y, wall: 124, wallSide: 'right', shadow: [106, 20] },
    start: {
      view: 'side', facing: -1,
      head: [112, 42], sh: [114, 58], hip: [112, 102],
      nearArm: { a: [114, 58], m: [114, 78], b: [116, 56], tip: { mode: 'open' } },
      farArm: { a: [116, 58], m: [116, 78], b: [118, 56], tip: { mode: 'open' } },
      nearLeg: { a: [112, 102], b: [104, 162], L1: 31, L2: 30, bend: 1, tip: { mode: 'flat', dir: -1, floorY: FLOOR_Y } },
      farLeg: { a: [110, 102], b: [100, 162], L1: 31, L2: 30, bend: 1, tip: { mode: 'flat', dir: -1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: -1,
      head: [112, 42], sh: [114, 58], hip: [112, 102],
      nearArm: { a: [114, 58], m: [115, 38], b: [117, 18], tip: { mode: 'open' } },
      farArm: { a: [116, 58], m: [117, 38], b: [119, 18], tip: { mode: 'open' } },
      nearLeg: { a: [112, 102], b: [104, 162], L1: 31, L2: 30, bend: 1, tip: { mode: 'flat', dir: -1, floorY: FLOOR_Y } },
      farLeg: { a: [110, 102], b: [100, 162], L1: 31, L2: 30, bend: 1, tip: { mode: 'flat', dir: -1, floorY: FLOOR_Y } },
    },
  },
  prone_ytw: {
    app: { floor: FLOOR_Y, shadow: [100, 62] },
    start: {
      view: 'side', facing: 1,
      head: [152, 152], sh: [134, 156], hip: [90, 159],
      nearArm: { a: [134, 156], m: [118, 148], b: [128, 146], tip: { mode: 'open' } },
      farArm: { a: [136, 154], m: [120, 146], b: [130, 144], tip: { mode: 'open' } },
      nearLeg: { a: [90, 159], m: [62, 161], b: [34, 162], tip: { mode: 'pointed' } },
      farLeg: { a: [93, 158], m: [65, 160], b: [37, 161], tip: { mode: 'pointed' } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [154, 144], sh: [136, 150], hip: [90, 159], spineMid: [114, 158],
      nearArm: { a: [136, 150], m: [154, 138], b: [172, 128], tip: { mode: 'open' } },
      farArm: { a: [138, 148], m: [156, 136], b: [174, 126], tip: { mode: 'open' } },
      nearLeg: { a: [90, 159], m: [62, 161], b: [34, 162], tip: { mode: 'pointed' } },
      farLeg: { a: [93, 158], m: [65, 160], b: [37, 161], tip: { mode: 'pointed' } },
    },
  },
  shoulder_dislocates: {
    app: { floor: FLOOR_Y, shadow: [100, 24] },
    start: {
      view: 'front',
      head: [100, 44], sh: [100, 60], hip: [100, 104], shW: 15, hipW: 9.5,
      farArm: { a: [86, 62], m: [74, 82], b: [62, 100], tip: { mode: 'grip' } },
      nearArm: { a: [114, 62], m: [126, 82], b: [138, 100], tip: { mode: 'grip' } },
      farLeg: { a: [94, 104], m: [94, 134], b: [94, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      nearLeg: { a: [106, 104], m: [106, 134], b: [106, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      band: [[62, 100], [138, 100]],
    },
    peak: {
      view: 'front',
      head: [100, 44], sh: [100, 60], hip: [100, 104], shW: 15, hipW: 9.5,
      farArm: { a: [86, 60], m: [70, 40], b: [56, 22], tip: { mode: 'grip' } },
      nearArm: { a: [114, 60], m: [130, 40], b: [144, 22], tip: { mode: 'grip' } },
      farLeg: { a: [94, 104], m: [94, 134], b: [94, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      nearLeg: { a: [106, 104], m: [106, 134], b: [106, 162], tip: { mode: 'front', floorY: FLOOR_Y } },
      band: [[56, 22], [144, 22]],
    },
  },
  thoracic_opener: {
    app: { floor: FLOOR_Y, shadow: [96, 46] },
    start: {
      view: 'side', facing: 1,
      head: [132, 114], sh: [116, 120], hip: [76, 120],
      nearArm: { a: [116, 120], m: [118, 144], b: [136, 160], tip: { mode: 'open' } },
      farArm: { a: [118, 120], b: [118, 164], L1: 23, L2: 22, bend: 1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: { a: [76, 120], m: [74, 160], b: [44, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [79, 120], m: [78, 160], b: [48, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
    peak: {
      view: 'side', facing: 1,
      head: [128, 102], sh: [116, 114], hip: [76, 120],
      nearArm: { a: [116, 114], m: [120, 90], b: [124, 68], tip: { mode: 'open' } },
      farArm: { a: [118, 116], b: [118, 164], L1: 25, L2: 24, bend: 1, tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      nearLeg: { a: [76, 120], m: [74, 160], b: [44, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [79, 120], m: [78, 160], b: [48, 162], tip: { mode: 'toepad', dir: 1, floorY: FLOOR_Y } },
    },
  },
  rest: {
    app: { floor: FLOOR_Y, shadow: [100, 26] },
    peak: {
      view: 'side', facing: 1,
      head: [102, 74], sh: [100, 90], hip: [96, 134],
      nearArm: { a: [100, 92], m: [108, 116], b: [122, 132], tip: { mode: 'open' } },
      farArm: { a: [103, 92], m: [111, 116], b: [125, 132], tip: { mode: 'open' } },
      nearLeg: { a: [96, 134], m: [120, 146], b: [112, 162], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
      farLeg: { a: [99, 134], m: [112, 152], b: [92, 162], tip: { mode: 'flat', dir: 1, floorY: FLOOR_Y } },
    },
  },
};

// Explicit per-pose renderers (matches all canonical visualIds).
const POSES = {
  hs_wall_back: (c, t = 1) => renderRig(RIGS.hs_wall_back, c, t),
  hs_wall_chest: (c, t = 1) => renderRig(RIGS.hs_wall_chest, c, t),
  hs_freestanding: (c, t = 1) => renderRig(RIGS.hs_freestanding, c, t),
  pl_lean: (c, t = 1) => renderRig(RIGS.pl_lean, c, t),
  pl_tuck: (c, t = 1) => renderRig(RIGS.pl_tuck, c, t),
  pl_adv_tuck: (c, t = 1) => renderRig(RIGS.pl_adv_tuck, c, t),
  pl_straddle: (c, t = 1) => renderRig(RIGS.pl_straddle, c, t),
  pl_full: (c, t = 1) => renderRig(RIGS.pl_full, c, t),
  pike_pushup_floor: (c, t = 1) => renderRig(RIGS.pike_pushup_floor, c, t),
  hspu_pike: (c, t = 1) => renderRig(RIGS.hspu_pike, c, t),
  hspu_wall_back: (c, t = 1) => renderRig(RIGS.hspu_wall_back, c, t),
  hspu_wall_chest: (c, t = 1) => renderRig(RIGS.hspu_wall_chest, c, t),
  hspu_freestanding: (c, t = 1) => renderRig(RIGS.hspu_freestanding, c, t),
  pushup: (c, t = 1) => renderRig(RIGS.pushup, c, t),
  weighted_pushup: (c, t = 1) => renderRig(RIGS.weighted_pushup, c, t),
  close_grip_pushup: (c, t = 1) => renderRig(RIGS.close_grip_pushup, c, t),
  diamond_pushup: (c, t = 1) => renderRig(RIGS.diamond_pushup, c, t),
  deficitpushup: (c, t = 1) => renderRig(RIGS.deficitpushup, c, t),
  ring_pushup_elev: (c, t = 1) => renderRig(RIGS.ring_pushup_elev, c, t),
  pppu: (c, t = 1) => renderRig(RIGS.pppu, c, t),
  archer_pushup: (c, t = 1) => renderRig(RIGS.archer_pushup, c, t),
  ringdip: (c, t = 1) => renderRig(RIGS.ringdip, c, t),
  dip: (c, t = 1) => renderRig(RIGS.dip, c, t),
  chairdip: (c, t = 1) => renderRig(RIGS.chairdip, c, t),
  ringsupport: (c, t = 1) => renderRig(RIGS.ringsupport, c, t),
  fl_tuck: (c, t = 1) => renderRig(RIGS.fl_tuck, c, t),
  fl_adv_tuck: (c, t = 1) => renderRig(RIGS.fl_adv_tuck, c, t),
  fl_straddle: (c, t = 1) => renderRig(RIGS.fl_straddle, c, t),
  fl_half_lay: (c, t = 1) => renderRig(RIGS.fl_half_lay, c, t),
  fl_full: (c, t = 1) => renderRig(RIGS.fl_full, c, t),
  bl_tuck: (c, t = 1) => renderRig(RIGS.bl_tuck, c, t),
  muscleup: (c, t = 1) => renderRig(RIGS.muscleup, c, t),
  explosive_pullup: (c, t = 1) => renderRig(RIGS.explosive_pullup, c, t),
  weighted_pullup: (c, t = 1) => renderRig(RIGS.weighted_pullup, c, t),
  pullup: (c, t = 1) => renderRig(RIGS.pullup, c, t),
  chinup: (c, t = 1) => renderRig(RIGS.chinup, c, t),
  door_pullup: (c, t = 1) => renderRig(RIGS.door_pullup, c, t),
  towel_pullup: (c, t = 1) => renderRig(RIGS.towel_pullup, c, t),
  scap_pullup: (c, t = 1) => renderRig(RIGS.scap_pullup, c, t),
  skin_the_cat: (c, t = 1) => renderRig(RIGS.skin_the_cat, c, t),
  flrow: (c, t = 1) => renderRig(RIGS.flrow, c, t),
  ringrow: (c, t = 1) => renderRig(RIGS.ringrow, c, t),
  feet_elev_row: (c, t = 1) => renderRig(RIGS.feet_elev_row, c, t),
  rear_delt_row: (c, t = 1) => renderRig(RIGS.rear_delt_row, c, t),
  door_row: (c, t = 1) => renderRig(RIGS.door_row, c, t),
  reardeltfly: (c, t = 1) => renderRig(RIGS.reardeltfly, c, t),
  backpack_row: (c, t = 1) => renderRig(RIGS.backpack_row, c, t),
  ring_curl: (c, t = 1) => renderRig(RIGS.ring_curl, c, t),
  curl: (c, t = 1) => renderRig(RIGS.curl, c, t),
  iso_curl: (c, t = 1) => renderRig(RIGS.iso_curl, c, t),
  facepull: (c, t = 1) => renderRig(RIGS.facepull, c, t),
  prone_lat_hold: (c, t = 1) => renderRig(RIGS.prone_lat_hold, c, t),
  prone_w_raise: (c, t = 1) => renderRig(RIGS.prone_w_raise, c, t),
  pistol: (c, t = 1) => renderRig(RIGS.pistol, c, t),
  cossack_squat: (c, t = 1) => renderRig(RIGS.cossack_squat, c, t),
  splitsquat: (c, t = 1) => renderRig(RIGS.splitsquat, c, t),
  floor_split_squat: (c, t = 1) => renderRig(RIGS.floor_split_squat, c, t),
  backpack_squat: (c, t = 1) => renderRig(RIGS.backpack_squat, c, t),
  squat: (c, t = 1) => renderRig(RIGS.squat, c, t),
  stepup: (c, t = 1) => renderRig(RIGS.stepup, c, t),
  rdl: (c, t = 1) => renderRig(RIGS.rdl, c, t),
  single_leg_hinge: (c, t = 1) => renderRig(RIGS.single_leg_hinge, c, t),
  nordic_curl: (c, t = 1) => renderRig(RIGS.nordic_curl, c, t),
  glute_bridge: (c, t = 1) => renderRig(RIGS.glute_bridge, c, t),
  calf: (c, t = 1) => renderRig(RIGS.calf, c, t),
  bent_knee_calf: (c, t = 1) => renderRig(RIGS.bent_knee_calf, c, t),
  lsit_tuck: (c, t = 1) => renderRig(RIGS.lsit_tuck, c, t),
  lsit_full: (c, t = 1) => renderRig(RIGS.lsit_full, c, t),
  lsit_vsit: (c, t = 1) => renderRig(RIGS.lsit_vsit, c, t),
  scap_pushup: (c, t = 1) => renderRig(RIGS.scap_pushup, c, t),
  hollow: (c, t = 1) => renderRig(RIGS.hollow, c, t),
  hollow_rock: (c, t = 1) => renderRig(RIGS.hollow_rock, c, t),
  hanging_knee: (c, t = 1) => renderRig(RIGS.hanging_knee, c, t),
  legraise: (c, t = 1) => renderRig(RIGS.legraise, c, t),
  reverse_crunch: (c, t = 1) => renderRig(RIGS.reverse_crunch, c, t),
  dead_bug: (c, t = 1) => renderRig(RIGS.dead_bug, c, t),
  dragon_flag_tuck: (c, t = 1) => renderRig(RIGS.dragon_flag_tuck, c, t),
  high_plank: (c, t = 1) => renderRig(RIGS.high_plank, c, t),
  wrist_prep: (c, t = 1) => renderRig(RIGS.wrist_prep, c, t),
  wall_slide: (c, t = 1) => renderRig(RIGS.wall_slide, c, t),
  prone_ytw: (c, t = 1) => renderRig(RIGS.prone_ytw, c, t),
  shoulder_dislocates: (c, t = 1) => renderRig(RIGS.shoulder_dislocates, c, t),
  thoracic_opener: (c, t = 1) => renderRig(RIGS.thoracic_opener, c, t),
  rest: (c, t = 1) => renderRig(RIGS.rest, c, t),
};

// Dynamic exercises with full start-to-bottom/peak continuous rep motion.
// Pure isometric holds are intentionally omitted so they remain static.
export const POSE_START_FRAMES = {
  pike_pushup_floor: (c) => renderRig(RIGS.pike_pushup_floor, c, 0),
  hspu_pike: (c) => renderRig(RIGS.hspu_pike, c, 0),
  hspu_wall_back: (c) => renderRig(RIGS.hspu_wall_back, c, 0),
  hspu_wall_chest: (c) => renderRig(RIGS.hspu_wall_chest, c, 0),
  hspu_freestanding: (c) => renderRig(RIGS.hspu_freestanding, c, 0),
  pushup: (c) => renderRig(RIGS.pushup, c, 0),
  weighted_pushup: (c) => renderRig(RIGS.weighted_pushup, c, 0),
  close_grip_pushup: (c) => renderRig(RIGS.close_grip_pushup, c, 0),
  diamond_pushup: (c) => renderRig(RIGS.diamond_pushup, c, 0),
  deficitpushup: (c) => renderRig(RIGS.deficitpushup, c, 0),
  ring_pushup_elev: (c) => renderRig(RIGS.ring_pushup_elev, c, 0),
  pppu: (c) => renderRig(RIGS.pppu, c, 0),
  archer_pushup: (c) => renderRig(RIGS.archer_pushup, c, 0),
  ringdip: (c) => renderRig(RIGS.ringdip, c, 0),
  dip: (c) => renderRig(RIGS.dip, c, 0),
  chairdip: (c) => renderRig(RIGS.chairdip, c, 0),
  muscleup: (c) => renderRig(RIGS.muscleup, c, 0),
  explosive_pullup: (c) => renderRig(RIGS.explosive_pullup, c, 0),
  weighted_pullup: (c) => renderRig(RIGS.weighted_pullup, c, 0),
  pullup: (c) => renderRig(RIGS.pullup, c, 0),
  chinup: (c) => renderRig(RIGS.chinup, c, 0),
  door_pullup: (c) => renderRig(RIGS.door_pullup, c, 0),
  towel_pullup: (c) => renderRig(RIGS.towel_pullup, c, 0),
  scap_pullup: (c) => renderRig(RIGS.scap_pullup, c, 0),
  skin_the_cat: (c) => renderRig(RIGS.skin_the_cat, c, 0),
  flrow: (c) => renderRig(RIGS.flrow, c, 0),
  ringrow: (c) => renderRig(RIGS.ringrow, c, 0),
  feet_elev_row: (c) => renderRig(RIGS.feet_elev_row, c, 0),
  rear_delt_row: (c) => renderRig(RIGS.rear_delt_row, c, 0),
  door_row: (c) => renderRig(RIGS.door_row, c, 0),
  reardeltfly: (c) => renderRig(RIGS.reardeltfly, c, 0),
  backpack_row: (c) => renderRig(RIGS.backpack_row, c, 0),
  ring_curl: (c) => renderRig(RIGS.ring_curl, c, 0),
  curl: (c) => renderRig(RIGS.curl, c, 0),
  iso_curl: (c) => renderRig(RIGS.iso_curl, c, 0),
  facepull: (c) => renderRig(RIGS.facepull, c, 0),
  prone_w_raise: (c) => renderRig(RIGS.prone_w_raise, c, 0),
  pistol: (c) => renderRig(RIGS.pistol, c, 0),
  cossack_squat: (c) => renderRig(RIGS.cossack_squat, c, 0),
  splitsquat: (c) => renderRig(RIGS.splitsquat, c, 0),
  floor_split_squat: (c) => renderRig(RIGS.floor_split_squat, c, 0),
  backpack_squat: (c) => renderRig(RIGS.backpack_squat, c, 0),
  squat: (c) => renderRig(RIGS.squat, c, 0),
  stepup: (c) => renderRig(RIGS.stepup, c, 0),
  rdl: (c) => renderRig(RIGS.rdl, c, 0),
  single_leg_hinge: (c) => renderRig(RIGS.single_leg_hinge, c, 0),
  nordic_curl: (c) => renderRig(RIGS.nordic_curl, c, 0),
  glute_bridge: (c) => renderRig(RIGS.glute_bridge, c, 0),
  calf: (c) => renderRig(RIGS.calf, c, 0),
  bent_knee_calf: (c) => renderRig(RIGS.bent_knee_calf, c, 0),
  scap_pushup: (c) => renderRig(RIGS.scap_pushup, c, 0),
  hollow_rock: (c) => renderRig(RIGS.hollow_rock, c, 0),
  hanging_knee: (c) => renderRig(RIGS.hanging_knee, c, 0),
  legraise: (c) => renderRig(RIGS.legraise, c, 0),
  reverse_crunch: (c) => renderRig(RIGS.reverse_crunch, c, 0),
  dead_bug: (c) => renderRig(RIGS.dead_bug, c, 0),
  dragon_flag_tuck: (c) => renderRig(RIGS.dragon_flag_tuck, c, 0),
  wrist_prep: (c) => renderRig(RIGS.wrist_prep, c, 0),
  wall_slide: (c) => renderRig(RIGS.wall_slide, c, 0),
  prone_ytw: (c) => renderRig(RIGS.prone_ytw, c, 0),
  shoulder_dislocates: (c) => renderRig(RIGS.shoulder_dislocates, c, 0),
  thoracic_opener: (c) => renderRig(RIGS.thoracic_opener, c, 0),
};

const VISUAL_ALIASES = {
  handstand: 'hs_freestanding',
  planche: 'pl_tuck',
  hspu: 'hspu_wall_chest',
  frontlever: 'fl_straddle',
  lsit: 'lsit_full',
  prehab: 'wrist_prep',
};

// ── Shared Continuous Rep Motion Clock ──────────────────────────────────────
// Drives all visible animated silhouettes smoothly along an eased full-rep
// curve (~2.8s cycle with brief readable pauses at start and full bottom/peak).

const CYCLE_MS = 2800;
const FRAME_STEP_MS = 33; // ~30 fps for silky motion at minimal CPU cost
let clockRaf = null;
let clockStartMs = 0;
let lastEmitMs = 0;
let currentProgress = 1;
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

// Smooth cubic-eased rep wave: pause at start -> full descent/pull -> pause at peak -> return.
function repCurve(phase01) {
  const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  if (phase01 < 0.14) return 0;
  if (phase01 < 0.50) return ease((phase01 - 0.14) / 0.36);
  if (phase01 < 0.66) return 1;
  return 1 - ease((phase01 - 0.66) / 0.34);
}

function notifyClock() {
  clockListeners.forEach((fn) => fn(currentProgress));
}

function tickClock(ts) {
  if (!clockStartMs) clockStartMs = ts;
  if (ts - lastEmitMs >= FRAME_STEP_MS) {
    lastEmitMs = ts;
    const phase01 = ((ts - clockStartMs) % CYCLE_MS) / CYCLE_MS;
    currentProgress = repCurve(phase01);
    notifyClock();
  }
  clockRaf = window.requestAnimationFrame(tickClock);
}

function syncClock() {
  const shouldRun = clockListeners.size > 0 && !isMotionReduced();
  if (shouldRun && !clockRaf && typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    clockStartMs = 0;
    lastEmitMs = 0;
    clockRaf = window.requestAnimationFrame(tickClock);
  } else if (!shouldRun && clockRaf) {
    window.cancelAnimationFrame(clockRaf);
    clockRaf = null;
    if (currentProgress !== 1) {
      currentProgress = 1;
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

function useRepProgress(canAnimate, phaseMode) {
  const [progress, setProgress] = useState(() => (isMotionReduced() ? 1 : currentProgress));

  useEffect(() => {
    if (phaseMode === 'start' || phaseMode === 'peak') return undefined;
    if (!canAnimate) return undefined;
    attachClockGlobalHooks();
    const listener = (next) => setProgress(next);
    clockListeners.add(listener);
    setProgress(isMotionReduced() ? 1 : currentProgress);
    syncClock();
    return () => {
      clockListeners.delete(listener);
      syncClock();
    };
  }, [canAnimate, phaseMode]);

  if (phaseMode === 'start') return 0;
  if (phaseMode === 'peak') return 1;
  if (!canAnimate) return 1;
  return progress;
}

export function hasPoseMotion(visualId) {
  const resolvedId = VISUAL_ALIASES[visualId] || visualId;
  return Boolean(POSE_START_FRAMES[resolvedId]);
}

// ── Per-Exercise Watermark Framing & Stage Layout Profiles ──────────────────

const WM_PRESETS = {
  tallRight: {
    top: '-10px', right: '-14px', size: 'clamp(168px, 43vw, 210px)',
    opacity: 0.58, titleMax: '68%', mask: 'none', compactLadder: false,
  },
  tallNarrow: {
    top: '-12px', right: '-20px', size: 'clamp(170px, 45vw, 216px)',
    opacity: 0.60, titleMax: '72%', mask: 'none', compactLadder: false,
  },
  wideLow: {
    top: '-26px', right: '-8px', size: 'clamp(180px, 46vw, 226px)',
    opacity: 0.55, titleMax: '74%', mask: 'left', compactLadder: true,
  },
  wideSuspended: {
    top: '-2px', right: '-8px', size: 'clamp(178px, 46vw, 222px)',
    opacity: 0.56, titleMax: '72%', mask: 'left', compactLadder: true,
  },
  compactRight: {
    top: '-10px', right: '-10px', size: 'clamp(170px, 44vw, 216px)',
    opacity: 0.57, titleMax: '70%', mask: 'left-soft', compactLadder: false,
  },
};

export const WATERMARK_LAYOUTS = {
  hs_wall_back:        { ...WM_PRESETS.tallNarrow, right: '-16px', top: '-4px' },
  hs_wall_chest:       { ...WM_PRESETS.tallNarrow, right: '-10px', top: '-4px' },
  hs_freestanding:     { ...WM_PRESETS.tallNarrow, right: '-22px', top: '-6px' },
  pl_lean:             { ...WM_PRESETS.wideLow, top: '-22px', right: '-6px' },
  pl_tuck:             { ...WM_PRESETS.compactRight, top: '-12px', right: '-12px' },
  pl_adv_tuck:         { ...WM_PRESETS.compactRight, top: '-12px', right: '-8px' },
  pl_straddle:         { ...WM_PRESETS.wideLow, top: '-14px', right: '-6px' },
  pl_full:             { ...WM_PRESETS.wideLow, top: '-14px', right: '-4px' },
  pike_pushup_floor:   { ...WM_PRESETS.compactRight, top: '-10px', right: '-8px' },
  hspu_pike:           { ...WM_PRESETS.compactRight, top: '-10px', right: '-8px' },
  hspu_wall_back:      { ...WM_PRESETS.tallNarrow, right: '-14px', top: '-4px' },
  hspu_wall_chest:     { ...WM_PRESETS.tallNarrow, right: '-10px', top: '-4px' },
  hspu_freestanding:   { ...WM_PRESETS.tallRight, right: '-16px', top: '-4px' },
  pushup:              { ...WM_PRESETS.wideLow, top: '-22px' },
  weighted_pushup:     { ...WM_PRESETS.wideLow, top: '-22px' },
  close_grip_pushup:   { ...WM_PRESETS.wideLow, top: '-24px' },
  diamond_pushup:      { ...WM_PRESETS.wideLow, top: '-22px' },
  deficitpushup:       { ...WM_PRESETS.wideLow, top: '-22px' },
  ring_pushup_elev:    { ...WM_PRESETS.wideSuspended, top: '-8px', right: '-6px' },
  pppu:                { ...WM_PRESETS.wideLow, top: '-22px' },
  archer_pushup:       { ...WM_PRESETS.wideLow, top: '-20px', right: '-6px' },
  ringdip:             { ...WM_PRESETS.tallRight, top: '-4px', right: '-14px' },
  dip:                 { ...WM_PRESETS.tallRight, top: '-4px', right: '-14px' },
  chairdip:            { ...WM_PRESETS.compactRight, top: '-8px', right: '-8px' },
  ringsupport:         { ...WM_PRESETS.tallRight, top: '-6px', right: '-16px' },
  fl_tuck:             { ...WM_PRESETS.wideSuspended, top: '4px', right: '-10px' },
  fl_adv_tuck:         { ...WM_PRESETS.wideSuspended, top: '4px', right: '-8px' },
  fl_straddle:         { ...WM_PRESETS.wideSuspended, top: '4px', right: '-6px' },
  fl_half_lay:         { ...WM_PRESETS.wideSuspended, top: '4px', right: '-6px' },
  fl_full:             { ...WM_PRESETS.wideSuspended, top: '4px', right: '-4px' },
  bl_tuck:             { ...WM_PRESETS.wideSuspended, top: '4px', right: '-10px' },
  muscleup:            { ...WM_PRESETS.tallRight, top: '-4px', right: '-14px' },
  explosive_pullup:    { ...WM_PRESETS.tallRight, top: '-4px', right: '-14px' },
  weighted_pullup:     { ...WM_PRESETS.tallRight, top: '-4px', right: '-16px' },
  pullup:              { ...WM_PRESETS.tallRight, top: '-4px', right: '-16px' },
  chinup:              { ...WM_PRESETS.tallNarrow, top: '-4px', right: '-18px' },
  door_pullup:         { ...WM_PRESETS.tallRight, top: '-4px', right: '-12px' },
  towel_pullup:        { ...WM_PRESETS.tallNarrow, top: '-4px', right: '-16px' },
  scap_pullup:         { ...WM_PRESETS.tallNarrow, top: '-4px', right: '-16px' },
  skin_the_cat:        { ...WM_PRESETS.tallRight, top: '0px', right: '-12px' },
  flrow:               { ...WM_PRESETS.wideSuspended, top: '6px', right: '-8px' },
  ringrow:             { ...WM_PRESETS.wideSuspended, top: '-4px', right: '-6px' },
  feet_elev_row:       { ...WM_PRESETS.wideSuspended, top: '-4px', right: '-6px' },
  rear_delt_row:       { ...WM_PRESETS.compactRight, top: '-4px', right: '-8px' },
  door_row:            { ...WM_PRESETS.compactRight, top: '-6px', right: '-8px' },
  reardeltfly:         { ...WM_PRESETS.tallRight, top: '-4px', right: '-10px', titleMax: '68%' },
  backpack_row:        { ...WM_PRESETS.compactRight, top: '-8px', right: '-12px' },
  ring_curl:           { ...WM_PRESETS.compactRight, top: '-4px', right: '-8px' },
  curl:                { ...WM_PRESETS.tallNarrow, top: '-6px', right: '-16px' },
  iso_curl:            { ...WM_PRESETS.tallNarrow, top: '-6px', right: '-18px' },
  facepull:            { ...WM_PRESETS.compactRight, top: '-6px', right: '-10px' },
  prone_lat_hold:      { ...WM_PRESETS.wideLow, top: '-28px', right: '-6px' },
  prone_w_raise:       { ...WM_PRESETS.wideLow, top: '-26px', right: '-6px' },
  pistol:              { ...WM_PRESETS.compactRight, top: '-8px', right: '-8px' },
  cossack_squat:       { ...WM_PRESETS.compactRight, top: '-8px', right: '-6px' },
  splitsquat:          { ...WM_PRESETS.compactRight, top: '-6px', right: '-6px' },
  floor_split_squat:   { ...WM_PRESETS.compactRight, top: '-6px', right: '-8px' },
  backpack_squat:      { ...WM_PRESETS.compactRight, top: '-8px', right: '-10px' },
  squat:               { ...WM_PRESETS.compactRight, top: '-8px', right: '-10px' },
  stepup:              { ...WM_PRESETS.tallRight, top: '-4px', right: '-10px' },
  rdl:                 { ...WM_PRESETS.compactRight, top: '-8px', right: '-12px' },
  single_leg_hinge:    { ...WM_PRESETS.wideLow, top: '-12px', right: '-4px' },
  nordic_curl:         { ...WM_PRESETS.compactRight, top: '-8px', right: '-8px' },
  glute_bridge:        { ...WM_PRESETS.wideLow, top: '-22px', right: '-6px' },
  calf:                { ...WM_PRESETS.tallNarrow, top: '-4px', right: '-16px' },
  bent_knee_calf:      { ...WM_PRESETS.compactRight, top: '-6px', right: '-8px' },
  lsit_tuck:           { ...WM_PRESETS.compactRight, top: '-8px', right: '-12px' },
  lsit_full:           { ...WM_PRESETS.compactRight, top: '-10px', right: '-8px' },
  lsit_vsit:           { ...WM_PRESETS.compactRight, top: '-6px', right: '-10px' },
  scap_pushup:         { ...WM_PRESETS.wideLow, top: '-22px' },
  hollow:              { ...WM_PRESETS.wideLow, top: '-28px', right: '-6px' },
  hollow_rock:         { ...WM_PRESETS.wideLow, top: '-26px', right: '-6px' },
  hanging_knee:        { ...WM_PRESETS.tallNarrow, top: '0px', right: '-14px' },
  legraise:            { ...WM_PRESETS.wideSuspended, top: '2px', right: '-6px' },
  reverse_crunch:      { ...WM_PRESETS.wideLow, top: '-24px', right: '-8px' },
  dead_bug:            { ...WM_PRESETS.wideLow, top: '-28px', right: '-6px' },
  dragon_flag_tuck:    { ...WM_PRESETS.wideLow, top: '-18px', right: '-6px' },
  high_plank:          { ...WM_PRESETS.wideLow, top: '-22px' },
  wrist_prep:          { ...WM_PRESETS.wideLow, top: '-22px', right: '-8px' },
  wall_slide:          { ...WM_PRESETS.tallNarrow, top: '-4px', right: '-14px' },
  prone_ytw:           { ...WM_PRESETS.wideLow, top: '-24px', right: '-6px' },
  shoulder_dislocates: { ...WM_PRESETS.tallRight, top: '-4px', right: '-12px' },
  thoracic_opener:     { ...WM_PRESETS.compactRight, top: '-10px', right: '-8px' },
  rest:                { ...WM_PRESETS.compactRight, top: '-6px', right: '-12px' },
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
  const accentColor = color || CATEGORY_COLORS[category] || CATEGORY_COLORS.skill;
  const resolvedId = VISUAL_ALIASES[visualId] || visualId;
  const pose = POSES[resolvedId] || POSES.rest;
  const isDynamic = Boolean(POSE_START_FRAMES[resolvedId]);
  const repProgress = useRepProgress(isDynamic && animate, phaseMode);
  const canBreathe = !isDynamic && animate && phaseMode === 'auto';
  const breatheOrigin = resolvedId.startsWith('fl_') || resolvedId === 'ringsupport' || resolvedId === 'bl_tuck'
    ? '100px 34px'
    : '100px 166px';

  // Clean solid athletic silhouette tone: adapts seamlessly across dark console
  // and light surfaces without gaudy pastel limbs or overlapping outline seams.
  const silhouetteColor = color || 'hsl(var(--foreground) / 0.9)';

  const svgContent = (
    <svg
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-full w-full select-none"
      style={{ color: silhouetteColor }}
    >
      {canBreathe ? (
        <g className="cf-pose-breathe" style={{ transformOrigin: breatheOrigin }}>
          {pose(accentColor, 1)}
        </g>
      ) : (
        pose(accentColor, isDynamic ? repProgress : 1)
      )}
    </svg>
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