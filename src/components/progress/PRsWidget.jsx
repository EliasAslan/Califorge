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
      className={`rounded-lg border border-border bg-card p-4 cursor-pointer transition-colors hover:border-foreground/25 flex flex-col justify-between gap-4 ${className || ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy size={14} className="text-muted-foreground" />
          <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">Personal Records</p>
        </div>
        <ChevronRight size={15} className="text-muted-foreground" />
      </div>
      <div className="min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-bold tnum leading-none">{count}</span>
          <span className="text-xs text-muted-foreground">logged</span>
        </div>
        {recent[0] && (
          <p className="text-xs text-muted-foreground mt-1.5 truncate">
            <span className="font-semibold text-foreground">{recent[0].record.label}</span> · {recent[0].name}
          </p>
        )}
      </div>
    </div>
  );
}
