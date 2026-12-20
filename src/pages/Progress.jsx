import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessions, useBodyweightEntries } from '@/hooks/useTrainingData';
import { loadCurrentWeek, loadSettings } from '@/lib/storage';
import { getActiveProgramId } from '@/lib/programData';
import { getPhaseForWeek, getWeeklyFocus } from '@/lib/trainingLogic';
import { DataErrorBanner, DataLoadingCard } from '@/components/DataState';
import OverviewWidget from '@/components/progress/OverviewWidget';
import TrainingLoadChart from '@/components/progress/TrainingLoadChart';
import BalanceHealthWidget from '@/components/progress/BalanceHealthWidget';
import SkillsWidget from '@/components/progress/SkillsWidget';
import PRsWidget from '@/components/progress/PRsWidget';
import AttendanceWidget from '@/components/progress/AttendanceWidget';
import WeightWidget from '@/components/progress/WeightWidget';
import EpistemicInsightsCard from '@/components/progress/EpistemicInsightsCard';

// Calm, spacious single-column Progress hub:
// - Full-width modules for rich visuals (hero cycle, 8-week load, interactive body map,
//   horizontal skill pose cards, 14-week activity heatmap)
// - Compact 2-up row only for lightweight scannable cards (PRs + Bodyweight)
export default function Progress() {
  const navigate = useNavigate();
  const [, setSettingsTick] = useState(0);
  const {
    data: sessions = [],
    isLoading: sessionsLoading,
    isError: sessionsError,
    error: sessionsErrObj,
    refetch: refetchSessions,
  } = useSessions();
  const {
    data: bodyweightEntries = [],
    isError: weightError,
    error: weightErrObj,
    refetch: refetchWeight,
  } = useBodyweightEntries();

  useEffect(() => {
    const onSettings = () => setSettingsTick((t) => t + 1);
    window.addEventListener('califorge:settings-changed', onSettings);
    return () => window.removeEventListener('califorge:settings-changed', onSettings);
  }, []);

  const units = loadSettings().units || 'kg';
  const programId = getActiveProgramId();
  const currentWeek = loadCurrentWeek(programId);
  const phase = getPhaseForWeek(currentWeek, programId);
  const focus = getWeeklyFocus(currentWeek, programId);

  return (
    <div className="cf-page pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="pb-5">
        <h1 className="text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em]">Progress</h1>
        <p className="mt-1 text-sm text-muted-foreground">{focus.focus}</p>
      </header>

      {(sessionsError || weightError) && (
        <DataErrorBanner
          error={sessionsErrObj || weightErrObj}
          onRetry={() => {
            if (sessionsError) refetchSessions();
            if (weightError) refetchWeight();
          }}
          className="mb-4"
        />
      )}

      {sessionsLoading && sessions.length === 0 ? (
        <DataLoadingCard label="Loading training progress…" />
      ) : (
      <div className="space-y-6 animate-stagger">
        {/* Chapter 1: This Week & 8-Week Load */}
        <div className="space-y-3.5">
          <OverviewWidget
            sessions={sessions}
            currentWeek={currentWeek}
            programId={programId}
            phase={phase}
            onClick={() => navigate('/progress/week')}
          />

          <TrainingLoadChart
            sessions={sessions}
            currentWeek={currentWeek}
            programId={programId}
            onWeekClick={(week) => navigate(`/progress/phase?week=${week}`)}
            onOpenDetail={() => navigate('/progress/phase')}
            showPhaseBands
          />
        </div>

        {/* Chapter 2: Body & Strength */}
        <section aria-label="Body and strength" className="space-y-3.5">
          <h2 className="cf-label px-0.5">Body &amp; strength</h2>

          <BalanceHealthWidget
            sessions={sessions}
            onOpenDetail={() => navigate('/progress/muscle-balance')}
          />

          <SkillsWidget
            sessions={sessions}
            onOpenAll={() => navigate('/progress/skills')}
            onSelectExercise={(exerciseId) => navigate(`/progress/exercise/${exerciseId}`)}
          />
        </section>

        {/* Chapter 3: Consistency & Body */}
        <section aria-label="Consistency and records" className="space-y-3.5">
          <h2 className="cf-label px-0.5">Consistency &amp; records</h2>

          <AttendanceWidget
            sessions={sessions}
            programId={programId}
            onClick={() => navigate('/progress/habits')}
          />

          <div className="grid grid-cols-2 gap-3">
            <PRsWidget
              sessions={sessions}
              onClick={() => navigate('/progress/records')}
            />
            <WeightWidget
              entries={bodyweightEntries}
              unit={units}
              onClick={() => navigate('/progress/weight')}
            />
          </div>
        </section>

        {/* Chapter 4: Evidence-Gated Training Insights */}
        <EpistemicInsightsCard
          sessions={sessions}
          bodyweightEntries={bodyweightEntries}
          onSelectExercise={(exerciseId) => navigate(`/progress/exercise/${exerciseId}`)}
        />
      </div>
      )}
    </div>
  );
}
