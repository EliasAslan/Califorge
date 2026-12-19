import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCustomWorkout,
  createSession,
  deleteAllCustomWorkouts,
  deleteAllSessions,
  deleteCustomWorkout,
  deleteSession,
  listCustomWorkouts,
  listSessions,
  listBodyweightEntries,
  createBodyweightEntry,
  deleteBodyweightEntry,
} from '@/lib/localDatabase';
import { toast } from '@/components/ui/use-toast';

const reportMutationError = (action) => (error) => {
  toast({
    title: `Could not ${action}`,
    description: error?.message || 'Please try again.',
    variant: 'destructive',
  });
};

// Local-first records are stored in IndexedDB and remain available offline.
export function useSessions() {
  return useQuery({
    queryKey: ['sessions'],
    queryFn: listSessions,
  });
}

export function useCreateSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createSession,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
    onError: reportMutationError('save workout'),
  });
}

export function useDeleteSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteSession,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
    onError: reportMutationError('delete workout'),
  });
}

export function useDeleteAllSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAllSessions,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });
}

export function useCustomWorkouts() {
  return useQuery({
    queryKey: ['customWorkouts'],
    queryFn: listCustomWorkouts,
  });
}

export function useCreateCustomWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createCustomWorkout,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customWorkouts'] }),
    onError: reportMutationError('save routine'),
  });
}

export function useDeleteCustomWorkout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteCustomWorkout,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customWorkouts'] }),
    onError: reportMutationError('delete routine'),
  });
}

export function useDeleteAllCustomWorkouts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteAllCustomWorkouts,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['customWorkouts'] }),
  });
}


export function useBodyweightEntries() {
  return useQuery({
    queryKey: ['bodyweightEntries'],
    queryFn: listBodyweightEntries,
  });
}

export function useCreateBodyweightEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createBodyweightEntry,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bodyweightEntries'] }),
    onError: reportMutationError('save weight'),
  });
}

export function useDeleteBodyweightEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteBodyweightEntry,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['bodyweightEntries'] }),
    onError: reportMutationError('delete weight'),
  });
}
