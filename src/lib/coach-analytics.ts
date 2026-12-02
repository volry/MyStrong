import type { Exercise, Program, ProgramItem, Workout } from "@/data/types";
import type { MuscleGroup } from "@/i18n/dictionaries";
import { isMuscleGroup } from "@/lib/muscles";
import { isoWeekKey, weekStreak } from "@/lib/week";

/**
 * What a coach needs to read a client at a glance: how regularly they train
 * against the plan, how much work they do and where it goes, which lifts move,
 * stall or slide, how the last session compared with its target, and what was
 * beaten recently. Pure functions over the data the store already holds, so the
 * screens stay offline-first and these can be tested without Firebase.
 */

const DAY = 86_400_000;

/** Epley estimate; only meaningful for 1–12 reps. */
function epley(weight: number, reps: number): number {
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

/** One exercise as it was done in one workout. */
export type Session = {
  workoutId: string;
  date: string;
  /** The program item the sets were logged against: links back to the target. */
  itemId: string;
  sets: number;
  topWeight: number | null;
  e1rm: number | null;
  minReps: number | null;
  maxReps: number | null;
  maxTime: number | null;
  volume: number;
  /** Reps of each set, in order; what the coach compares with the target. */
  reps: number[];
};

export type Trend = "up" | "flat" | "down" | "new";

export type PlanCheck = {
  target: { sets: number | null; reps: number | null; weight: number | null; timeSec: number | null };
  actual: { sets: number; reps: number[]; minReps: number | null; topWeight: number | null; maxTime: number | null };
  /**
   * "above": heavier than planned with every rep done; "met": the plan, in full;
   * "almost": the weight and sets, a rep or two short in all; "below": short of it.
   */
  status: "above" | "met" | "almost" | "below";
};

export type ExerciseDynamics = {
  exerciseId: string;
  name: string;
  muscleGroup: string | null;
  /** Oldest first. */
  sessions: Session[];
  lastDate: string;
  /** Change of the session score over about four weeks, as a fraction: 0.05 is +5 %. */
  change: number | null;
  trend: Trend;
  /** Sessions since the score last reached a new high; 0 when the last session was one. */
  sinceBest: number;
  /** Three sessions or more without a new high while short of the plan (or without one). */
  stalled: boolean;
  /** The last session against the target it was logged under. */
  plan: PlanCheck | null;
};

export type WeekStat = {
  key: string;
  /** Monday of the week, local, YYYY-MM-DD. */
  start: string;
  done: number;
  skipped: number;
  sets: number;
  /** Σ weight × reps, kg. */
  volume: number;
};

export type RecordEvent = {
  date: string;
  workoutId: string;
  exerciseId: string;
  name: string;
  /** New heaviest set, kg, and the one it beat. */
  value: number;
  previous: number;
};

export type CoachAnalytics = {
  /** The last `weeks` calendar weeks, oldest first, empty ones included. */
  weeks: WeekStat[];
  /** Sessions a week the active program asks for; null without one. */
  plannedPerWeek: number | null;
  /** The four full weeks before this one, against the plan. */
  adherence: { done: number; planned: number } | null;
  streakWeeks: number;
  daysSinceLast: number | null;
  /** Average length of the timed sessions of the last four weeks. */
  avgMinutes: number | null;
  totalWorkouts: number;
  /** Working sets per muscle group over the last four weeks, largest first. */
  balance: { group: MuscleGroup; sets: number }[];
  /** Most recently trained first. */
  exercises: ExerciseDynamics[];
  /** Newest first. */
  records: RecordEvent[];
};

/** The number a session is judged by: estimated 1RM, else top weight, else reps, else time. */
export function sessionScore(s: Session): number | null {
  return s.e1rm ?? s.topWeight ?? s.maxReps ?? s.maxTime;
}

function localDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function mondayOf(d: Date): Date {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - ((m.getDay() || 7) - 1));
  return m;
}

/** Every item of every program, by id: the targets a set was logged against. */
export function itemIndex(programs: Program[]): Map<string, ProgramItem> {
  const items = new Map<string, ProgramItem>();
  for (const p of programs) for (const d of p.days) for (const i of d.items) items.set(i.id, i);
  return items;
}

/** One client's done workouts, broken down per exercise into sessions. */
export function exerciseSessions(
  clientId: string,
  workouts: Workout[],
  programs: Program[],
): Map<string, Session[]> {
  const items = itemIndex(programs);
  const done = workouts
    .filter((w) => w.client_id === clientId && w.status === "done")
    .sort((a, b) => a.performed_at.localeCompare(b.performed_at));

  const byExercise = new Map<string, Session[]>();
  for (const w of done) {
    const inWorkout = new Map<string, Session>();
    for (const s of w.sets) {
      const exerciseId = s.exercise_id ?? items.get(s.program_exercise_id)?.exercise_id;
      if (!exerciseId) continue;
      const session = inWorkout.get(exerciseId) ?? {
        workoutId: w.id,
        date: w.performed_at,
        itemId: s.program_exercise_id,
        sets: 0,
        topWeight: null,
        e1rm: null,
        minReps: null,
        maxReps: null,
        maxTime: null,
        volume: 0,
        reps: [],
      };
      session.sets += 1;
      if (s.weight != null && (session.topWeight == null || s.weight > session.topWeight)) {
        session.topWeight = s.weight;
      }
      if (s.reps != null) {
        session.reps.push(s.reps);
        session.minReps = session.minReps == null ? s.reps : Math.min(session.minReps, s.reps);
        session.maxReps = session.maxReps == null ? s.reps : Math.max(session.maxReps, s.reps);
        if (s.weight != null && s.reps > 0) {
          session.volume += s.weight * s.reps;
          if (s.reps <= 12) {
            const est = epley(s.weight, s.reps);
            if (session.e1rm == null || est > session.e1rm) session.e1rm = est;
          }
        }
      }
      if (s.time_sec != null && (session.maxTime == null || s.time_sec > session.maxTime)) {
        session.maxTime = s.time_sec;
      }
      inWorkout.set(exerciseId, session);
    }
    for (const [exerciseId, session] of inWorkout) {
      const list = byExercise.get(exerciseId) ?? [];
      list.push(session);
      byExercise.set(exerciseId, list);
    }
  }
  return byExercise;
}

/** The last session of an exercise against the program item it was logged under. */
export function checkPlan(session: Session, item: ProgramItem | undefined): PlanCheck | null {
  if (!item) return null;
  const target = {
    sets: item.target_sets,
    reps: item.target_reps,
    weight: item.target_weight,
    timeSec: item.target_time_sec,
  };
  if (target.sets == null && target.reps == null && target.weight == null && target.timeSec == null) return null;

  const actual = {
    sets: session.sets,
    reps: session.reps,
    minReps: session.minReps,
    topWeight: session.topWeight,
    maxTime: session.maxTime,
  };
  const setsOk = target.sets == null || actual.sets >= target.sets;
  // Reps missing across the planned sets: 8, 8, 7 against 3 × 8 is one short.
  const shortfall =
    target.reps == null
      ? 0
      : Array.from({ length: target.sets ?? actual.reps.length }, (_, i) =>
          Math.max(0, target.reps! - (actual.reps[i] ?? 0)),
        ).reduce((n, x) => n + x, 0);
  const repsOk = shortfall === 0;
  const timeOk = target.timeSec == null || (actual.maxTime != null && actual.maxTime >= target.timeSec);
  // A quarter-kilo tolerance absorbs kg/lb rounding.
  const weight =
    target.weight == null
      ? 0
      : actual.topWeight == null
        ? -1
        : actual.topWeight > target.weight + 0.25
          ? 1
          : actual.topWeight < target.weight - 0.25
            ? -1
            : 0;

  const status: PlanCheck["status"] =
    weight < 0 || !setsOk || !timeOk || shortfall > 2
      ? "below"
      : !repsOk
        ? "almost"
        : weight > 0
          ? "above"
          : "met";
  return { target, actual, status };
}

/** How an exercise has been moving: trend, stalls, and the last session against its plan. */
export function exerciseDynamics(
  exerciseId: string,
  sessions: Session[],
  library: Map<string, Exercise>,
  items: Map<string, ProgramItem>,
): ExerciseDynamics {
  const last = sessions[sessions.length - 1];
  const scores = sessions.map(sessionScore);

  // New highs, the first session counting as one.
  let best: number | null = null;
  let lastHigh = -1;
  scores.forEach((score, i) => {
    if (score != null && (best == null || score > best)) {
      best = score;
      lastHigh = i;
    }
  });
  const sinceBest = lastHigh < 0 ? sessions.length : sessions.length - 1 - lastHigh;

  // Change against the earliest session of the four weeks before the last one,
  // or against the session just before it when that window holds nothing else.
  let change: number | null = null;
  if (sessions.length >= 2) {
    const lastTime = new Date(last.date).getTime();
    let refIndex = sessions.findIndex((s) => lastTime - new Date(s.date).getTime() <= 28 * DAY);
    if (refIndex < 0 || refIndex >= sessions.length - 1) refIndex = sessions.length - 2;
    const from = scores[refIndex];
    const to = scores[scores.length - 1];
    if (from != null && to != null && from > 0) change = (to - from) / from;
  }

  const trend: Trend =
    sessions.length < 2 ? "new" : change == null ? "flat" : change >= 0.025 ? "up" : change <= -0.025 ? "down" : "flat";

  const exercise = library.get(exerciseId);
  const plan = checkPlan(last, items.get(last.itemId));
  // Holding a planned weight and doing every rep is the plan working, not a
  // stall: that is the moment to add weight. A stall is no new high while the
  // plan is missed, or with no plan to measure against.
  const meetsPlan = plan?.status === "met" || plan?.status === "above";
  return {
    exerciseId,
    name: exercise?.name ?? "?",
    muscleGroup: exercise?.muscle_group ?? null,
    sessions,
    lastDate: last.date,
    change,
    trend,
    sinceBest,
    stalled: sessions.length >= 4 && sinceBest >= 3 && !meetsPlan,
    plan,
  };
}

/** Everything the coach's analytics screen shows for one client. */
export function getCoachAnalytics(
  clientId: string,
  workouts: Workout[],
  programs: Program[],
  library: Map<string, Exercise>,
  now: Date = new Date(),
  weekCount = 8,
): CoachAnalytics {
  const mine = workouts.filter((w) => w.client_id === clientId);
  const done = mine.filter((w) => w.status === "done");
  const items = itemIndex(programs.filter((p) => p.client_id === clientId));

  // Calendar weeks, oldest first, the current one included.
  const thisMonday = mondayOf(now);
  const weeks: WeekStat[] = [];
  const byKey = new Map<string, WeekStat>();
  for (let i = weekCount - 1; i >= 0; i--) {
    const start = new Date(thisMonday);
    start.setDate(start.getDate() - 7 * i);
    const week: WeekStat = { key: isoWeekKey(start), start: localDate(start), done: 0, skipped: 0, sets: 0, volume: 0 };
    weeks.push(week);
    byKey.set(week.key, week);
  }
  for (const w of mine) {
    const week = byKey.get(isoWeekKey(new Date(w.performed_at)));
    if (!week) continue;
    if (w.status === "skipped") {
      week.skipped += 1;
      continue;
    }
    week.done += 1;
    week.sets += w.sets.length;
    for (const s of w.sets) if (s.weight != null && s.reps != null) week.volume += s.weight * s.reps;
  }

  const active = programs.find((p) => p.client_id === clientId && p.is_active);
  const programWeeks = active ? Math.max(0, ...active.days.map((d) => d.week_no)) : 0;
  const plannedPerWeek = active && programWeeks > 0 ? Math.round(active.days.length / programWeeks) : null;
  const fullWeeks = weeks.slice(-5, -1);
  const adherence =
    plannedPerWeek != null && fullWeeks.length > 0
      ? { done: fullWeeks.reduce((n, w) => n + w.done, 0), planned: plannedPerWeek * fullWeeks.length }
      : null;

  const nowTime = now.getTime();
  const recent = done.filter((w) => nowTime - new Date(w.performed_at).getTime() <= 28 * DAY);
  const timed = recent.filter((w) => w.duration_sec != null && w.duration_sec > 0);
  const avgMinutes =
    timed.length > 0 ? Math.round(timed.reduce((n, w) => n + (w.duration_sec ?? 0), 0) / timed.length / 60) : null;

  const latest = done.reduce<string | null>((m, w) => (m == null || w.performed_at > m ? w.performed_at : m), null);
  const daysSinceLast = latest == null ? null : Math.max(0, Math.floor((nowTime - new Date(latest).getTime()) / DAY));

  // Working sets per muscle group, last four weeks; groups the active program
  // trains stay on the list at zero, so a neglected one shows.
  const balanceMap = new Map<MuscleGroup, number>();
  if (active) {
    for (const d of active.days) {
      for (const i of d.items) {
        const g = library.get(i.exercise_id)?.muscle_group;
        if (isMuscleGroup(g) && g !== "fullbody" && g !== "other") balanceMap.set(g, balanceMap.get(g) ?? 0);
      }
    }
  }
  for (const w of recent) {
    for (const s of w.sets) {
      const exerciseId = s.exercise_id ?? items.get(s.program_exercise_id)?.exercise_id;
      const g = exerciseId ? library.get(exerciseId)?.muscle_group : null;
      if (isMuscleGroup(g)) balanceMap.set(g, (balanceMap.get(g) ?? 0) + 1);
    }
  }
  const balance = [...balanceMap.entries()]
    .map(([group, sets]) => ({ group, sets }))
    .sort((a, b) => b.sets - a.sets);

  const sessions = exerciseSessions(clientId, workouts, programs);
  const exercises = [...sessions.entries()]
    .map(([exerciseId, list]) => exerciseDynamics(exerciseId, list, library, items))
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate) || a.name.localeCompare(b.name));

  // A heavier top set than any before it; the first session sets the bar.
  const records: RecordEvent[] = [];
  for (const [exerciseId, list] of sessions) {
    let best: number | null = null;
    for (const s of list) {
      if (s.topWeight == null) continue;
      if (best != null && s.topWeight > best) {
        records.push({
          date: s.date,
          workoutId: s.workoutId,
          exerciseId,
          name: library.get(exerciseId)?.name ?? "?",
          value: s.topWeight,
          previous: best,
        });
      }
      if (best == null || s.topWeight > best) best = s.topWeight;
    }
  }
  records.sort((a, b) => b.date.localeCompare(a.date));

  return {
    weeks,
    plannedPerWeek,
    adherence,
    streakWeeks: weekStreak(done.map((w) => w.performed_at), now),
    daysSinceLast,
    avgMinutes,
    totalWorkouts: done.length,
    balance,
    exercises,
    records,
  };
}

/** Something about a client worth the coach's time, most pressing first. */
export type AttentionSignal =
  | { kind: "inactive"; days: number | null }
  | { kind: "decline"; exercise: string; more: number }
  | { kind: "programDone" }
  | { kind: "unread"; n: number }
  | { kind: "programEnding"; left: number }
  | { kind: "stalled"; n: number }
  | { kind: "noProgram" }
  | { kind: "progression"; exercise: string; more: number }
  | { kind: "record"; exercise: string; value: number };

const SIGNAL_WEIGHT: Record<AttentionSignal["kind"], number> = {
  inactive: 5,
  decline: 4,
  programDone: 4,
  unread: 3,
  programEnding: 3,
  stalled: 2,
  noProgram: 2,
  progression: 2,
  record: 1,
};

export type ClientOverview = {
  clientId: string;
  /** Most pressing first. A record is good news, and still worth a word. */
  signals: AttentionSignal[];
  /** The heaviest signal's weight; 0 when there is nothing to say. */
  score: number;
  /** This calendar week so far, against the plan. */
  week: { done: number; planned: number | null };
  daysSinceLast: number | null;
};

/** What the coach's home needs about one client: the week so far, and what to look at. */
export function getClientOverview(
  clientId: string,
  workouts: Workout[],
  programs: Program[],
  library: Map<string, Exercise>,
  now: Date = new Date(),
  /** Exercises ready for more weight (see `progressionHints`), not dismissed. */
  readyToProgress: string[] = [],
): ClientOverview {
  const a = getCoachAnalytics(clientId, workouts, programs, library, now, 1);
  const signals: AttentionSignal[] = [];
  const active = programs.find((p) => p.client_id === clientId && p.is_active);

  if (a.daysSinceLast == null) {
    if (active) signals.push({ kind: "inactive", days: null });
  } else if (a.daysSinceLast >= 7) {
    signals.push({ kind: "inactive", days: a.daysSinceLast });
  }

  const declining = a.exercises.filter((e) => e.trend === "down");
  if (declining.length > 0) {
    signals.push({ kind: "decline", exercise: declining[0].name, more: declining.length - 1 });
  }

  if (!active) {
    signals.push({ kind: "noProgram" });
  } else {
    // Days not yet done or skipped, counted from the next one to the end.
    const passed = new Set(
      workouts.filter((w) => w.client_id === clientId).map((w) => w.program_day_id),
    );
    const left = active.days.filter((d) => !passed.has(d.id)).length;
    if (active.days.length > 0 && left === 0) signals.push({ kind: "programDone" });
    else if (left > 0 && left <= 3) signals.push({ kind: "programEnding", left });
  }

  const unread = workouts.filter(
    (w) => w.client_id === clientId && w.client_comment && w.coach_seen_at == null,
  ).length;
  if (unread > 0) signals.push({ kind: "unread", n: unread });

  const stalled = a.exercises.filter((e) => e.stalled).length;
  if (stalled > 0) signals.push({ kind: "stalled", n: stalled });

  if (readyToProgress.length > 0) {
    signals.push({ kind: "progression", exercise: readyToProgress[0], more: readyToProgress.length - 1 });
  }

  const fresh = a.records.find((r) => now.getTime() - new Date(r.date).getTime() <= 7 * DAY);
  if (fresh) signals.push({ kind: "record", exercise: fresh.name, value: fresh.value });

  signals.sort((x, y) => SIGNAL_WEIGHT[y.kind] - SIGNAL_WEIGHT[x.kind]);
  const thisWeek = a.weeks[a.weeks.length - 1];
  return {
    clientId,
    signals,
    score: signals.length > 0 ? SIGNAL_WEIGHT[signals[0].kind] : 0,
    week: { done: thisWeek?.done ?? 0, planned: a.plannedPerWeek },
    daysSinceLast: a.daysSinceLast,
  };
}
