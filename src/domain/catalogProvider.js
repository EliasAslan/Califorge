// @ts-check
// Thin CatalogProvider boundary over the built-in exercise catalog.
// Pure domain and engine modules should read exercise metadata through this
// interface so future stores (e.g. custom exercises) can plug in cleanly.
import {
  LIBRARY_EXERCISES,
  getExercise as getBuiltinExercise,
  normalizeExerciseId,
} from '../lib/programData';
import {
  getExerciseAlternativeIds,
  isExerciseEquipmentAvailable,
} from '../lib/exerciseAdaptations';

/**
 * @typedef {Object} ExerciseRecord
 * @property {string} id
 * @property {string} name
 * @property {string} [variation]
 * @property {string} [visualId]
 * @property {string} category
 * @property {string} type
 * @property {number} [sets]
 * @property {[number, number]} [targetReps]
 * @property {[number, number]} [targetSec]
 * @property {number} [restSec]
 * @property {string} [rpe]
 * @property {string} [rir]
 * @property {string} [progressionGroup]
 * @property {number} [progressionOrder]
 * @property {string[]} [equipment]
 * @property {string[]} [muscles]
 * @property {string} [difficulty]
 * @property {string} [progression]
 * @property {string} [notes]
 */

/**
 * @typedef {Object} CatalogFilter
 * @property {string} [category]
 * @property {string[]} [equipment]
 * @property {string} [progressionGroup]
 */

/**
 * @typedef {Object} CatalogProvider
 * @property {(id: string) => ExerciseRecord | null} getExercise
 * @property {(filter?: CatalogFilter) => ExerciseRecord[]} listExercises
 * @property {(id: string) => string} resolveAlias
 * @property {(id: string, equipment?: string[]) => boolean} isEquipmentAvailable
 * @property {(id: string) => string[]} getAlternativeIds
 */

/**
 * Create a catalog provider from explicit lookup callbacks.
 *
 * @param {Object} impl
 * @param {(id: string) => ExerciseRecord | null} impl.getExercise
 * @param {() => ExerciseRecord[]} impl.listExercises
 * @param {(id: string) => string} impl.resolveAlias
 * @param {(id: string, equipment?: string[]) => boolean} [impl.isEquipmentAvailable]
 * @param {(id: string) => string[]} [impl.getAlternativeIds]
 * @returns {CatalogProvider}
 */
export function createCatalogProvider({
  getExercise,
  listExercises,
  resolveAlias,
  isEquipmentAvailable = () => true,
  getAlternativeIds = () => [],
}) {
  return {
    getExercise(id) {
      if (!id) return null;
      return getExercise(resolveAlias(id)) || null;
    },
    listExercises(filter) {
      const f = filter || {};
      const all = listExercises() || [];
      return all.filter((ex) => {
        if (f.category && f.category !== 'all' && ex.category !== f.category) return false;
        if (f.progressionGroup && ex.progressionGroup !== f.progressionGroup) return false;
        if (Array.isArray(f.equipment) && !isEquipmentAvailable(ex.id, f.equipment)) return false;
        return true;
      });
    },
    resolveAlias(id) {
      return id ? resolveAlias(id) : id;
    },
    isEquipmentAvailable(id, equipment = []) {
      if (!id) return false;
      return Boolean(isEquipmentAvailable(resolveAlias(id), equipment));
    },
    getAlternativeIds(id) {
      if (!id) return [];
      return [...(getAlternativeIds(resolveAlias(id)) || [])];
    },
  };
}

/** @type {CatalogProvider} */
export const defaultCatalogProvider = createCatalogProvider({
  getExercise: (id) => /** @type {ExerciseRecord | null} */ (getBuiltinExercise(id) || null),
  listExercises: () => /** @type {ExerciseRecord[]} */ (LIBRARY_EXERCISES),
  resolveAlias: (id) => normalizeExerciseId(id),
  isEquipmentAvailable: (id, equipment) => isExerciseEquipmentAvailable(id, equipment),
  getAlternativeIds: (id) => getExerciseAlternativeIds(id),
});
