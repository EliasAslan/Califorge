// Warm-up / cooldown routines and the session-level time budget.
// The minutes you pick cover the whole session: warm-up, workout and cooldown.
import { getExercise, WARMUPS, COOLDOWNS } from './programData';
import { planWorkoutForTimeBudget } from './trainingLogic';

export function itemMinutes(detail = '') {
  const text = String(detail).toLowerCase();
  const sides = /side|each/.test(text) ? 2 : 1;
  const minutes = text.match(/(\d+(?:\.\d+)?)\s*min/);
  if (minutes) return Number(minutes[1]) * sides;
  const seconds = text.match(/(\d+)\s*s\b/);
  if (seconds) return (Number(seconds[1]) / 60) * sides;
  return 0.5 * sides;
}

export function routineMinutes(items) {
  if (!items?.length) return 0;
  return Math.max(2, Math.ceil(items.reduce((sum, item) => sum + itemMinutes(item.detail), 0)));
}

export function getRoutineForExercises(exercisesOrIds, routines) {
  const categories = [...new Set((exercisesOrIds || [])
    .map((item) => (typeof item === 'string' ? getExercise(item)?.category : item?.category))
    .filter(Boolean))];
  const selected = categories.length ? categories : ['skill'];
  const seen = new Set();
  return selected.flatMap((category) => routines[category] || [])
    .filter((item) => {
      const key = item.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

export const getWarmupItems = (exerciseIds) => getRoutineForExercises(exerciseIds, WARMUPS);
export const getCooldownItems = (exerciseIds) => getRoutineForExercises(exerciseIds, COOLDOWNS).slice(0, 3);

// Plan a workout so warm-up + workout + cooldown fit the minutes you chose.
// The routines are sized from the planned exercises; if trimming the workout
// shrinks them, the freed minutes are given back to the workout once.
export const planSessionForTimeBudget = (workout, week, totalMinutes, context = {}) => {
  const total = Math.max(10, Math.min(120, Number(totalMinutes) || 30));
  const routineFor = (ids) => routineMinutes(getWarmupItems(ids)) + routineMinutes(getCooldownItems(ids));
  let routine = routineFor(workout?.exercises || []);
  let plan = planWorkoutForTimeBudget(workout, week, Math.max(10, total - routine), context);
  const plannedRoutine = routineFor(plan.exerciseIds);
  if (plannedRoutine < routine) {
    const roomier = planWorkoutForTimeBudget(workout, week, Math.max(10, total - plannedRoutine), context);
    // Keep the roomier plan only if it does not pull in a bigger routine again.
    if (routineFor(roomier.exerciseIds) <= plannedRoutine) {
      routine = plannedRoutine;
      plan = roomier;
    } else {
      routine = plannedRoutine;
    }
  }
  return {
    ...plan,
    totalBudgetMin: total,
    workoutBudgetMin: Math.max(10, total - routine),
  };
};
