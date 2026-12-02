import type { Workout } from "@/data/types";
import { formatWeight, type Unit } from "@/lib/units";

/** How the client last did an exercise, in any program. */
export type LastPerformance = {
  workoutId: string;
  date: string;
  sets: { set_no: number; reps: number | null; weight: number | null; time_sec: number | null }[];
  /** Total reps across the sets; null when none were counted (timed work). */
  reps: number | null;
};

/** Exercise id → its most recent done session for this client. */
export function lastPerformances(clientId: string, workouts: Workout[]): Map<string, LastPerformance> {
  const out = new Map<string, LastPerformance>();
  const done = workouts
    .filter((w) => w.client_id === clientId && w.status === "done")
    .sort((a, b) => b.performed_at.localeCompare(a.performed_at));
  for (const w of done) {
    const inWorkout = new Map<string, LastPerformance>();
    for (const s of w.sets) {
      if (!s.exercise_id || out.has(s.exercise_id)) continue;
      const p = inWorkout.get(s.exercise_id) ?? { workoutId: w.id, date: w.performed_at, sets: [], reps: null };
      p.sets.push({ set_no: s.set_no, reps: s.reps, weight: s.weight, time_sec: s.time_sec });
      if (s.reps != null) p.reps = (p.reps ?? 0) + s.reps;
      inWorkout.set(s.exercise_id, p);
    }
    for (const [id, p] of inWorkout) {
      p.sets.sort((a, b) => a.set_no - b.set_no);
      out.set(id, p);
    }
  }
  return out;
}

/**
 * The sets in one line, a run of equal weights written once:
 * "42.5 kg × 10, 10, 9", "40 kg × 10 · 42.5 kg × 8, 7", "12, 10, 8", "45s, 40s".
 */
export function describeSets(sets: LastPerformance["sets"], unit: Unit): string {
  const work = (s: LastPerformance["sets"][number]) =>
    [s.reps != null ? String(s.reps) : null, s.time_sec != null ? `${s.time_sec}s` : null]
      .filter(Boolean)
      .join(" ") || "—";
  const runs: { weight: number | null; work: string[] }[] = [];
  for (const s of sets) {
    const last = runs[runs.length - 1];
    if (last && last.weight === s.weight) last.work.push(work(s));
    else runs.push({ weight: s.weight, work: [work(s)] });
  }
  return runs
    .map((r) => (r.weight != null ? `${formatWeight(r.weight, unit)} ${unit} × ${r.work.join(", ")}` : r.work.join(", ")))
    .join(" · ");
}
