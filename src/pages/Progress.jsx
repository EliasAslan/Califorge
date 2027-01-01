import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSessions, useBodyweightEntries } from '@/hooks/useTrainingData';
import { loadCurrentWeek, loadSettings } from '@/lib/storage';
import { getActiveProgramId } from '@/lib/programData';
import { getPhaseForWeek } from '@/lib/trainingLogic';
import { DataErrorBanner, DataLoadingCard } from '@/components/DataState';
import SettingsButton from '@/components/SettingsButton';
import CycleLoadTile from '@/components/progress/CycleLoadTile';
import {
  BodyweightTile,
  RecordsTile,
  StreakTile,
} from '@/components/progress/BentoStatTiles';
import BalanceHealthWidget from '@/components/progress/BalanceHealthWidget';
import EpistemicInsightsCard from '@/components/progress/EpistemicInsightsCard';
import SkillsWidget from '@/components/progress/SkillsWidget';
import {
  ActivitySheet,
  BodyweightSheet,
  CycleWeekSheet,
  RecordsSheet,
} from '@/components/progress/ProgressSheets';

// Low-cognitive-load Bento Progress hub:
// - Row 1: Hero Cycle & Load (8 cols) + Next Focus coaching cues (4 cols)
// - Row 2: 3 quiet single-number KPI tiles (Streak, Records, Weight)
// - Row 3: Muscle Map (6 cols) + Skill Tracks (6 cols)
// All detailed calendars, session logs, PR lists, and weigh-in controls live
// one tap away inside vaul bottom sheets.
export default function Progress() {
  const navigate = useNavigate();
  const [, setSettingsTick] = useState(0);
  const [activeSheet, setActiveSheet] = useState(null);
  const [selectedWeek, setSelectedWeek] = useState(null);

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

  const openWeekSheet = (week) => {
    setSelectedWeek(week || currentWeek);
    setActiveSheet('week');
  };

  return (
    <div className="cf-page-wide pb-10 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex items-center justify-between gap-3 pb-6">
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
          className="mb-5"
        />
      )}

      {sessionsLoading && sessions.length === 0 ? (
        <DataLoadingCard label="Loading training progress…" />
      ) : (
        <div className="grid grid-cols-12 gap-5">
          {/* Row 1: Primary Chart + Actionable Next Focus */}
          <CycleLoadTile
            sessions={sessions}
            currentWeek={currentWeek}
            programId={programId}
            phase={phase}
            onSelectWeek={openWeekSheet}
            className="col-span-12 lg:col-span-8"
          />

          <EpistemicInsightsCard
            sessions={sessions}
            bodyweightEntries={bodyweightEntries}
            onSelectExercise={(exerciseId) => navigate(`/progress/exercise/${exerciseId}`)}
            className="col-span-12 lg:col-span-4"
          />

          {/* Row 2: 3 quiet single-number KPI tiles */}
          <div className="col-span-12 grid grid-cols-3 gap-3 sm:gap-5">
            <StreakTile
              sessions={sessions}
              onClick={() => setActiveSheet('activity')}
            />
            <RecordsTile
              sessions={sessions}
              onClick={() => setActiveSheet('records')}
            />
            <BodyweightTile
              entries={bodyweightEntries}
              unit={units}
              onClick={() => setActiveSheet('weight')}
            />
          </div>

          {/* Row 3: Muscle Map + Skill Tracks */}
          <BalanceHealthWidget
            sessions={sessions}
            onOpenDetail={() => navigate('/progress/muscle-balance')}
            className="col-span-12 lg:col-span-6"
          />

          <SkillsWidget
            sessions={sessions}
            onOpenAll={() => navigate('/progress/skills')}
            onSelectExercise={(exerciseId) => navigate(`/progress/exercise/${exerciseId}`)}
            className="col-span-12 lg:col-span-6"
          />
        </div>
      )}

      {/* Contextual vaul bottom sheets */}
      <CycleWeekSheet
        open={activeSheet === 'week'}
        onOpenChange={(open) => setActiveSheet(open ? 'week' : null)}
        sessions={sessions}
        currentWeek={currentWeek}
        programId={programId}
        initialWeek={selectedWeek}
        onSelectSession={(sessionId) => navigate(`/history/${sessionId}`)}
      />

      <ActivitySheet
        open={activeSheet === 'activity'}
        onOpenChange={(open) => setActiveSheet(open ? 'activity' : null)}
        sessions={sessions}
        currentWeek={currentWeek}
        programId={programId}
      />

      <RecordsSheet
        open={activeSheet === 'records'}
        onOpenChange={(open) => setActiveSheet(open ? 'records' : null)}
        sessions={sessions}
        onSelectExercise={(exerciseId) => navigate(`/progress/exercise/${exerciseId}`)}
      />

      <BodyweightSheet
        open={activeSheet === 'weight'}
        onOpenChange={(open) => setActiveSheet(open ? 'weight' : null)}
        entries={bodyweightEntries}
        unit={units}
      />
    </div>
  );
}
