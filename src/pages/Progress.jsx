import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessions, useBodyweightEntries } from '@/hooks/useTrainingData';
import { loadCurrentWeek, loadSettings } from '@/lib/storage';
import { getActiveProgramId } from '@/lib/programData';
import { getPhaseForWeek, getWeeklyFocus } from '@/lib/trainingLogic';
import OverviewWidget from '@/components/progress/OverviewWidget';
import PhaseHistoryWidget from '@/components/progress/PhaseHistoryWidget';
import SkillsWidget from '@/components/progress/SkillsWidget';
import MuscleBalanceWidget from '@/components/progress/MuscleBalanceWidget';
import PRsWidget from '@/components/progress/PRsWidget';
import WeightWidget from '@/components/progress/WeightWidget';
import TimeTrendWidget from '@/components/progress/TimeTrendWidget';
import AttendanceWidget from '@/components/progress/AttendanceWidget';

export default function Progress() {
  const navigate = useNavigate();
  const { data: sessions = [] } = useSessions();
  const { data: bodyweightEntries = [] } = useBodyweightEntries();
  const units = loadSettings().units || 'kg';
  const programId = getActiveProgramId();
  const currentWeek = loadCurrentWeek(programId);
  const phase = getPhaseForWeek(currentWeek, programId);
  const focus = getWeeklyFocus(currentWeek, programId);

  return (
    <main className="px-4 sm:px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-8">
      <header className="mb-5 border-b border-border pb-4">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Progress</h1>
          <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
            Week {currentWeek}/8 · {phase.label}
          </span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">{focus.focus}</p>
      </header>

      <div className="space-y-3">
        <OverviewWidget
          sessions={sessions}
          currentWeek={currentWeek}
          programId={programId}
          phase={phase}
          onClick={() => navigate('/progress/week')}
        />

        <PhaseHistoryWidget
          sessions={sessions}
          currentWeek={currentWeek}
          programId={programId}
          onWeekClick={(week) => navigate(`/progress/phase?week=${week}`)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {programId === 'hypertrophy' ? (
            <MuscleBalanceWidget
              sessions={sessions}
              currentWeek={currentWeek}
              programId={programId}
              onClick={() => navigate('/progress/muscle-balance')}
            />
          ) : (
            <SkillsWidget
              sessions={sessions}
              onClick={() => navigate('/progress/skills')}
            />
          )}
          <PRsWidget
            sessions={sessions}
            onClick={() => navigate('/progress/records')}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <AttendanceWidget sessions={sessions} programId={programId} currentWeek={currentWeek} />
          <WeightWidget
            entries={bodyweightEntries}
            unit={units}
            onClick={() => navigate('/progress/weight')}
          />
        </div>

        <TimeTrendWidget
          sessions={sessions}
          programId={programId}
          currentWeek={currentWeek}
        />
      </div>
    </main>
  );
}
