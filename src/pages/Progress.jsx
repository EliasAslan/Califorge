import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessions, useBodyweightEntries } from '@/hooks/useTrainingData';
import { loadCurrentWeek, loadSettings } from '@/lib/storage';
import { getActiveProgramId } from '@/lib/programData';
import { getPhaseForWeek } from '@/lib/trainingLogic';
import { DataErrorBanner, DataLoadingCard } from '@/components/DataState';
import SettingsButton from '@/components/SettingsButton';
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
    window.addEventListener('califorge:migrations-complete', onSettings);
    return () => {
      window.removeEventListener('califorge:settings-changed', onSettings);
      window.removeEventListener('califorge:migrations-complete', onSettings);
    };
  }, []);

  const units = loadSettings().units || 'kg';
  const programId = getActiveProgramId();
  const currentWeek = loadCurrentWeek(programId);
  const phase = getPhaseForWeek(currentWeek, programId);

  return (
    <div className="cf-page-wide pb-8 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between gap-3 pb-5">
        <h1 className="text-[1.875rem] font-semibold leading-[1.12] tracking-[-0.025em]">Progress</h1>
        <SettingsButton />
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
      <div className="space-y-6 animate-stagger lg:grid lg:grid-cols-2 lg:items-start lg:gap-7 lg:space-y-0">
        {/* Column 1: This Week, Load & Consistency */}
        <div className="space-y-6">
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

          <section aria-label="Consistency and records" className="space-y-3.5">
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
        </div>

        {/* Column 2: Body, Skills & Insights */}
        <div className="space-y-6">
          <section aria-label="Body and strength" className="space-y-3.5">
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

          <EpistemicInsightsCard
            sessions={sessions}
            bodyweightEntries={bodyweightEntries}
            onSelectExercise={(exerciseId) => navigate(`/progress/exercise/${exerciseId}`)}
          />
        </div>
      </div>
      )}
    </div>
  );
}
