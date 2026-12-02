import type { Exercise, Program, Workout } from "@/data/types";
import { checkPlan, exerciseSessions, itemIndex } from "@/lib/coach-analytics";
import { sortedDays } from "@/lib/client-data";
import { kgToUnit, unitToKg, type Unit } from "@/lib/units";

/**
 * When to add weight. Two sessions in a row with the planned weight lifted for
 * every planned rep is the classic signal that the load has become easy: the
 * coach is offered the next step, and one tap raises the target in the days of
 * the active program still ahead. The coach decides; nothing changes on its own.
 */

const DAY = 86_400_000;
/** Advice on a lift not trained for three weeks is stale. */
const FRESH_DAYS = 21;

export type ProgressionChange = { dayId: string; itemId: string; from: number; to: number };

export type ProgressionHint = {
  exerciseId: string;
  name: string;
  /** The target both sessions met, kg. */
  current: number;
  /** The suggested target, kg. */
  next: number;
  /** Planned sets × reps of the last session, for the coach to see what was met. */
  sets: number | null;
  reps: number | null;
  programId: string;
  /**
   * Program items ahead whose target goes up: those before the first day the
   * coach already planned at the new weight or heavier. From there on the plan
   * is the coach's own progression (or a deload after it), and stays as is.
   */
  changes: ProgressionChange[];
  /** Identifies this occasion, so "not now" lasts until the next session. */
  key: string;
};

/**
 * The next weight in the coach's unit: small steps for light loads (dumbbells,
 * isolation work), the usual plate jump otherwise.
 */
export function nextWeight(kg: number, unit: Unit): number {
  if (unit === "lb") {
    const lb = Math.round(kgToUnit(kg, "lb") * 2) / 2;
    return unitToKg(lb + (lb < 45 ? 2.5 : 5), "lb");
  }
  return Math.round((kg + (kg < 20 ? 1 : 2.5)) * 100) / 100;
}

export function progressionHints(
  clientId: string,
  workouts: Workout[],
  programs: Program[],
  library: Map<string, Exercise>,
  unit: Unit,
  now: Date = new Date(),
): ProgressionHint[] {
  const program = programs.find((p) => p.client_id === clientId && p.is_active);
  if (!program) return [];

  const passed = new Set(workouts.filter((w) => w.client_id === clientId).map((w) => w.program_day_id));
  const ahead = sortedDays(program.days).filter((d) => !passed.has(d.id));
  if (ahead.length === 0) return [];

  const items = itemIndex(programs);
  const hints: ProgressionHint[] = [];
  for (const [exerciseId, sessions] of exerciseSessions(clientId, workouts, programs)) {
    if (sessions.length < 2) continue;
    const [before, last] = sessions.slice(-2);
    if (now.getTime() - new Date(last.date).getTime() > FRESH_DAYS * DAY) continue;

    const lastItem = items.get(last.itemId);
    const target = lastItem?.target_weight;
    if (!lastItem || target == null || target <= 0) continue;
    const met = [before, last].every((s) => {
      const item = items.get(s.itemId);
      const status = checkPlan(s, item)?.status;
      // The earlier session must have been held to the same (or a heavier) load.
      return (status === "met" || status === "above") && (item?.target_weight ?? 0) >= target - 0.25;
    });
    if (!met) continue;

    // Lifting above the plan already: step from what both sessions actually held.
    const held = Math.min(before.topWeight ?? target, last.topWeight ?? target);
    const next = nextWeight(Math.max(target, held), unit);
    const changes: ProgressionChange[] = [];
    scan: for (const day of ahead) {
      for (const item of day.items) {
        if (item.exercise_id !== exerciseId || item.target_weight == null) continue;
        if (item.target_weight >= next - 0.25) break scan;
        changes.push({ dayId: day.id, itemId: item.id, from: item.target_weight, to: next });
      }
    }
    if (changes.length === 0) continue;

    hints.push({
      exerciseId,
      name: library.get(exerciseId)?.name ?? "?",
      current: target,
      next,
      sets: lastItem.target_sets,
      reps: lastItem.target_reps,
      programId: program.id,
      changes,
      key: `${exerciseId}:${last.workoutId}`,
    });
  }
  return hints.sort((a, b) => a.name.localeCompare(b.name));
}
