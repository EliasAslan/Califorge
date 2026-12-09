import React, { useId } from 'react';

// Smooth SVG cubic-bezier path helper for natural trendlines.
function buildSmoothPath(coords) {
  if (!coords.length) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

// Smooth bodyweight area + moving-average SVG chart.
export default function BodyweightAreaChart({
  points = [],
  unit = 'kg',
  compact = false,
  className = '',
}) {
  const gradId = useId();
  if (points.length < 2) return null;

  const width = compact ? 180 : 320;
  const height = compact ? 58 : 144;
  const padL = compact ? 4 : 34;
  const padR = compact ? 6 : 12;
  const padT = compact ? 8 : 14;
  const padB = compact ? 6 : 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = points.flatMap((p) => [p.value, p.avg]);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const padSpan = Math.max(0.4, (rawMax - rawMin) * 0.16);
  const min = rawMin - padSpan;
  const max = rawMax + padSpan;
  const range = Math.max(0.5, max - min);

  const toX = (i) => padL + (i / (points.length - 1)) * plotW;
  const toY = (v) => padT + (1 - (v - min) / range) * plotH;

  const rawCoords = points.map((p, i) => ({ x: toX(i), y: toY(p.value), point: p }));
  const avgCoords = points.map((p, i) => ({ x: toX(i), y: toY(p.avg), point: p }));

  const avgLine = buildSmoothPath(avgCoords);
  const last = avgCoords[avgCoords.length - 1];
  const first = avgCoords[0];
  const baseY = padT + plotH;
  const areaPath = `${avgLine} L ${last.x.toFixed(2)} ${baseY.toFixed(2)} L ${first.x.toFixed(2)} ${baseY.toFixed(2)} Z`;

  const mid = (rawMin + rawMax) / 2;
  const ticks = [rawMax, mid, rawMin];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={`block w-full overflow-visible ${className}`}
      role="img"
      aria-label={`Bodyweight trend in ${unit} across ${points.length} entries`}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.26" />
          <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {!compact && ticks.map((val, idx) => {
        const y = toY(val);
        return (
          <g key={idx}>
            <line
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="hsl(var(--border))"
              strokeDasharray="3 3"
              strokeWidth="1"
            />
            <text
              x={padL - 6}
              y={y + 3}
              textAnchor="end"
              fill="hsl(var(--muted-foreground))"
              fontSize="9.5"
              fontWeight="600"
              style={{ fontVariantNumeric: 'tabular-nums' }}
            >
              {val.toFixed(1)}
            </text>
          </g>
        );
      })}

      {/* Soft gradient area under smoothed trend */}
      <path d={areaPath} fill={`url(#${gradId})`} />

      {/* Raw actual points (subtle dots so daily fluctuations stay transparent) */}
      {!compact && rawCoords.map((c, idx) => (
        <circle
          key={c.point.id || idx}
          cx={c.x}
          cy={c.y}
          r={idx === rawCoords.length - 1 ? 3.2 : 2.3}
          fill={idx === rawCoords.length - 1 ? 'hsl(var(--foreground))' : 'hsl(var(--foreground) / 0.35)'}
        />
      ))}

      {/* Smoothed moving-average curve */}
      <path
        d={avgLine}
        fill="none"
        stroke="var(--brand)"
        strokeWidth={compact ? '2' : '2.25'}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Latest point marker */}
      <circle cx={last.x} cy={last.y} r={compact ? 3 : 4} fill="var(--brand)" />
      <circle cx={last.x} cy={last.y} r={compact ? 5.5 : 7} fill="var(--brand)" fillOpacity="0.18" />

      {/* X-axis start / middle / end dates */}
      {!compact && [0, Math.floor((points.length - 1) / 2), points.length - 1]
        .filter((v, i, arr) => arr.indexOf(v) === i)
        .map((idx) => (
          <text
            key={idx}
            x={toX(idx)}
            y={height - 4}
            textAnchor={idx === 0 ? 'start' : idx === points.length - 1 ? 'end' : 'middle'}
            fill="hsl(var(--muted-foreground))"
            fontSize="9.5"
            fontWeight="600"
          >
            {new Date(points[idx].date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
          </text>
        ))}
    </svg>
  );
}
