import React from 'react';
import { ChevronRight, Trophy } from 'lucide-react';
import { countPersonalRecords, getAllPersonalRecords } from '@/lib/trainingLogic';

export default function PRsWidget({ sessions, onClick, className }) {
  const count = countPersonalRecords(sessions);
  const recent = getAllPersonalRecords(sessions).slice(0, 1);

  return (
    <div
      onClick={onClick}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick?.(); } }}
      role="button"
      tabIndex={0}
      className={`h-[224px] min-h-[224px] rounded-2xl liquid-glass apex-press overflow-hidden p-3 sm:p-4 cursor-pointer flex flex-col items-start justify-between gap-2 ${className || ''}`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-white/35 via-white/15 to-transparent" />
      <div className="flex w-full items-center justify-between gap-1">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--pastel-butter)] text-[var(--pastel-ink)]">
            <Trophy size={13} />
          </span>
          <p className="text-[11px] text-muted-foreground font-medium">PRs</p>
        </div>
        <ChevronRight size={14} className="text-muted-foreground" />
      </div>
      <div className="min-w-0 w-full flex-1 flex flex-col justify-end">
        <div className="flex items-baseline gap-2">
          <span className="text-[1.85rem] font-extrabold tnum leading-none">{count}</span>
          <span className="text-xs text-muted-foreground">records</span>
        </div>
        {recent[0] && (
          <p className="liquid-glass-subtle rounded-lg px-2 py-1 text-[10px] text-muted-foreground mt-2 truncate">
            <span className="font-semibold text-foreground">{recent[0].record.label}</span> · {recent[0].name}
          </p>
        )}
      </div>
    </div>
  );
}