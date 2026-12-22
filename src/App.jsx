import { useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from '@/components/ui/toaster';
import { toast } from '@/components/ui/use-toast';
import Layout from '@/components/Layout';
import ScrollToTop from '@/components/ScrollToTop';
import PageNotFound from '@/lib/PageNotFound';
import { queryClientInstance } from '@/lib/query-client';
import { loadSettings } from '@/lib/storage';
import { maybeFireSessionReminder } from '@/lib/sessionReminders';
import { runV3Migrations } from '@/storage/migrations';
import { listPrograms } from '@/lib/localDatabase';
import { registerUserPrograms } from '@/lib/programData';
import ErrorBoundary from '@/components/ErrorBoundary';
import Home from '@/pages/Home';
import Progress from '@/pages/Progress';
import WeightProgress from '@/pages/WeightProgress';
import WeekDetail from '@/pages/WeekDetail';
import PhaseDetail from '@/pages/PhaseDetail';
import SkillTree from '@/pages/SkillTree';
import HabitsDetail from '@/pages/HabitsDetail';
import MuscleBalanceDetail from '@/pages/MuscleBalanceDetail';
import PersonalRecords from '@/pages/PersonalRecords';
import Plan from '@/pages/Plan';
import Build from '@/pages/Build';
import Profile from '@/pages/Profile';
import VersionHistory from '@/pages/VersionHistory';
import ExerciseDetail from '@/pages/ExerciseDetail';
import WorkoutSession from '@/pages/WorkoutSession';
import WorkoutSummary from '@/pages/WorkoutSummary';
import PhaseComplete from '@/pages/PhaseComplete';
import History from '@/pages/History';
import SessionDetail from '@/pages/SessionDetail';
import Onboarding from '@/pages/Onboarding';
import ProgramCreate from '@/pages/ProgramCreate';

function MotionPreferenceSync() {
  useEffect(() => {
    const sync = () => {
      document.documentElement.dataset.reduceMotion = String(!!loadSettings().reduceMotion);
    };
    sync();
    window.addEventListener('califorge:settings-changed', sync);
    return () => window.removeEventListener('califorge:settings-changed', sync);
  }, []);
  return null;
}

// Fires the daily planned-session reminder (notification sound + OS
// notification) while the app is open. Checks on load, every 30s, and when
// settings change; the reminder itself is capped at once per calendar day.
function SessionReminderSync() {
  useEffect(() => {
    const check = () => {
      maybeFireSessionReminder().catch((error) => {
        console.warn('Califorge reminder check failed.', error);
      });
    };
    check();
    const id = setInterval(check, 30_000);
    const handleVisibility = () => { if (document.visibilityState === 'visible') check(); };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('califorge:settings-changed', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('califorge:settings-changed', check);
    };
  }, []);
  return null;
}

function MigrationSync() {
  useEffect(() => {
    runV3Migrations()
      .then(() => listPrograms())
      .then((savedPrograms) => {
        registerUserPrograms(savedPrograms);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('califorge:migrations-complete'));
          window.dispatchEvent(new Event('califorge:settings-changed'));
        }
      })
      .catch((error) => {
        console.warn('Califorge v3 migration failed.', error);
      });
  }, []);
  return null;
}

function StorageWarningSync() {
  useEffect(() => {
    const handleStorageError = (event) => {
      toast({
        title: 'Could not save locally',
        description: event?.detail?.message || 'Browser storage may be full or restricted. Export a backup in Settings.',
        variant: 'destructive',
      });
    };
    window.addEventListener('califorge:storage-error', handleStorageError);
    return () => window.removeEventListener('califorge:storage-error', handleStorageError);
  }, []);
  return null;
}

function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/progress/week" element={<WeekDetail />} />
        <Route path="/progress/phase" element={<PhaseDetail />} />
        <Route path="/progress/skills" element={<SkillTree />} />
        <Route path="/progress/habits" element={<HabitsDetail />} />
        <Route path="/progress/muscle-balance" element={<MuscleBalanceDetail />} />
        <Route path="/progress/records" element={<PersonalRecords />} />
        <Route path="/progress/weight" element={<WeightProgress />} />
        <Route path="/progress/exercise/:id" element={<ExerciseDetail />} />
        <Route path="/history" element={<History />} />
        <Route path="/history/:id" element={<SessionDetail />} />
        <Route path="/plan" element={<Plan />} />
        <Route path="/programs/create" element={<ProgramCreate />} />
        <Route path="/onboarding" element={<Onboarding />} />
        <Route path="/build" element={<Build />} />
        <Route path="/build/exercise/:id" element={<ExerciseDetail />} />
        <Route path="/exercise/:id" element={<ExerciseDetail />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/profile/updates" element={<VersionHistory />} />
        <Route path="/workout" element={<WorkoutSession />} />
        <Route path="/summary" element={<WorkoutSummary />} />
        <Route path="/phase-complete" element={<PhaseComplete />} />
      </Route>
      {/* Redirect old account routes to the standalone app. */}
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route path="/register" element={<Navigate to="/" replace />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClientInstance}>
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <MigrationSync />
          <MotionPreferenceSync />
          <SessionReminderSync />
          <StorageWarningSync />
          <ScrollToTop />
          <AppRoutes />
        </BrowserRouter>
        <Toaster />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
