import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { ArrowDownRight, ArrowRight, ArrowUpRight, PauseCircle, Sparkles, Trophy } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Locale, T } from "@/i18n/dictionaries";
import type { CoachAnalytics, ExerciseDynamics, PlanCheck, WeekStat } from "@/lib/coach-analytics";
import { sessionScore } from "@/lib/coach-analytics";
import { formatDate } from "@/lib/format";
import { formatTonnage, formatWeight, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { MuscleBadge } from "@/components/muscle-badges";

// Theme tokens: one series colour per chart, recessive grid and axes. Checked
// with the dataviz validator on both themes' card surfaces (contrast >= 3:1).
const SERIES = "var(--chart-1)";
const GRID = "var(--border)";
const AXIS_TEXT = "var(--muted-foreground)";

type Filter = "all" | "up" | "stalled" | "down" | "below";

function weekLabel(start: string, locale: Locale) {
  const [y, m, d] = start.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale === "uk" ? "uk-UA" : "en-GB", {
    day: "numeric",
    month: "short",
  });
}

function pct(change: number) {
  const v = Math.round(Math.abs(change) * 100);
  return `${change < 0 ? "−" : "+"}${v}%`;
}

export function CoachAnalyticsView({
  analytics,
  t,
  unit,
  locale,
}: {
  analytics: CoachAnalytics;
  t: T;
  unit: Unit;
  locale: Locale;
}) {
  const a = analytics;
  if (a.totalWorkouts === 0) {
    return <p className="rounded-xl border px-4 py-6 text-center text-muted-foreground">{t("ca.empty")}</p>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Tile
          label={t("ca.regularity")}
          value={a.adherence ? `${Math.round((a.adherence.done / Math.max(1, a.adherence.planned)) * 100)}%` : "—"}
          sub={
            a.adherence
              ? t("ca.regularityHint", { done: a.adherence.done, planned: a.adherence.planned })
              : t("ca.noPlan")
          }
        />
        <Tile label={t("ca.streak")} value={String(a.streakWeeks)} />
        <Tile
          label={t("ca.sinceLast")}
          value={
            a.daysSinceLast == null ? "—" : a.daysSinceLast === 0 ? t("ca.today") : t("ca.daysShort", { n: a.daysSinceLast })
          }
        />
        <Tile
          label={t("ca.avgSession")}
          value={a.avgMinutes == null ? "—" : t("ca.minutesShort", { n: a.avgMinutes })}
        />
      </div>

      <div className="space-y-6 md:grid md:grid-cols-2 md:gap-6 md:space-y-0">
        <WeeksChart
          title={t("ca.weeklyWorkouts")}
          weeks={a.weeks}
          locale={locale}
          value={(w) => w.done}
          format={(v) => t("ca.workoutsN", { n: v })}
          t={t}
          reference={a.plannedPerWeek}
        />
        <WeeksChart
          title={t("ca.weeklyVolume")}
          weeks={a.weeks}
          locale={locale}
          value={(w) => w.volume}
          format={(v) => formatTonnage(v, unit, locale)}
          tick={(v) => formatTonnage(v, unit, locale)}
          t={t}
        />
      </div>

      <Balance analytics={a} t={t} />

      <Dynamics exercises={a.exercises} t={t} unit={unit} locale={locale} />

      <Records analytics={a} t={t} unit={unit} locale={locale} />
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border px-3 py-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

/** One measure per calendar week; a dashed line marks the plan where there is one. */
function WeeksChart({
  title,
  weeks,
  locale,
  value,
  format,
  tick,
  reference,
  t,
}: {
  title: string;
  weeks: WeekStat[];
  locale: Locale;
  value: (w: WeekStat) => number;
  format: (v: number) => string;
  tick?: (v: number) => string;
  reference?: number | null;
  t: T;
}) {
  const data = weeks.map((w) => ({ label: weekLabel(w.start, locale), start: w.start, value: value(w) }));
  const axis = { tick: { fontSize: 11, fill: AXIS_TEXT }, tickLine: false, axisLine: false } as const;
  return (
    <section className="space-y-1">
      <h2 className="text-sm font-medium">{title}</h2>
      <div className="h-44">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" interval="preserveStartEnd" minTickGap={16} {...axis} />
            <YAxis width={44} allowDecimals={false} tickFormatter={tick} {...axis} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.4 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as { start: string; value: number } | undefined;
                if (!active || !p) return null;
                return (
                  <div className="rounded-lg border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">
                    <div className="text-muted-foreground">{t("ca.week", { date: weekLabel(p.start, locale) })}</div>
                    <div className="font-medium tabular-nums">{format(p.value)}</div>
                  </div>
                );
              }}
            />
            {reference != null && (
              <ReferenceLine
                y={reference}
                stroke={AXIS_TEXT}
                strokeDasharray="4 4"
                label={{ value: t("ca.planLine", { n: reference }), position: "insideTopRight", fill: AXIS_TEXT, fontSize: 11 }}
              />
            )}
            <Bar dataKey="value" fill={SERIES} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

/** Working sets per group: one hue, longest bar first, the count written out. */
function Balance({ analytics, t }: { analytics: CoachAnalytics; t: T }) {
  const max = Math.max(1, ...analytics.balance.map((b) => b.sets));
  if (analytics.balance.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">{t("ca.balance")}</h2>
      <ul className="space-y-1.5">
        {analytics.balance.map((b) => (
          <li key={b.group} className="grid grid-cols-[6.5rem_1fr_2rem] items-center gap-2">
            <span className="truncate text-sm">{t(`muscle.${b.group}`)}</span>
            <span className="h-2.5 overflow-hidden rounded-full bg-muted">
              <span
                className="block h-full rounded-full"
                style={{ width: `${(b.sets / max) * 100}%`, background: SERIES }}
              />
            </span>
            <span className={cn("text-right text-sm tabular-nums", b.sets === 0 && "text-muted-foreground")}>
              {b.sets}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t("ca.balanceHint")}</p>
    </section>
  );
}

/** Problems first, so the list reads as a to-do: decline, stall, short of the plan. */
function priority(e: ExerciseDynamics): number {
  if (e.trend === "down") return 0;
  if (e.stalled) return 1;
  if (e.plan?.status === "below") return 2;
  return 3;
}

function Dynamics({
  exercises,
  t,
  unit,
  locale,
}: {
  exercises: ExerciseDynamics[];
  t: T;
  unit: Unit;
  locale: Locale;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const sorted = useMemo(
    () => [...exercises].sort((a, b) => priority(a) - priority(b) || b.lastDate.localeCompare(a.lastDate)),
    [exercises],
  );
  const shown = sorted.filter((e) => {
    if (filter === "up") return e.trend === "up";
    if (filter === "down") return e.trend === "down";
    if (filter === "stalled") return e.stalled;
    if (filter === "below") return e.plan?.status === "below";
    return true;
  });
  const counts: Record<Filter, number> = {
    all: exercises.length,
    up: exercises.filter((e) => e.trend === "up").length,
    stalled: exercises.filter((e) => e.stalled).length,
    down: exercises.filter((e) => e.trend === "down").length,
    below: exercises.filter((e) => e.plan?.status === "below").length,
  };
  const filters: [Filter, string][] = [
    ["all", t("ca.filterAll")],
    ["down", t("ca.filterDown")],
    ["stalled", t("ca.filterStalled")],
    ["below", t("ca.filterBelow")],
    ["up", t("ca.filterUp")],
  ];

  return (
    <section className="space-y-2">
      <h2 className="text-lg font-medium">{t("ca.dynamics")}</h2>
      <p className="text-xs text-muted-foreground">{t("ca.dynamicsHint")}</p>
      <div className="-mx-4 overflow-x-auto px-4">
        <div className="flex w-max gap-2 pb-1">
          {filters.map(([f, label]) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              aria-pressed={filter === f}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors",
                filter === f
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-background text-muted-foreground",
              )}
            >
              {label} <span className="tabular-nums opacity-70">{counts[f]}</span>
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("ca.noneMatch")}</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {shown.map((e) => (
            <li key={e.exerciseId} className="space-y-1.5 px-4 py-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Link to={`/exercises/${e.exerciseId}`} className="font-medium underline-offset-4 hover:underline">
                    {e.name}
                  </Link>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <MuscleBadge group={e.muscleGroup} t={t} />
                    <TrendChip e={e} t={t} />
                  </div>
                </div>
                <Sparkline values={e.sessions.map(sessionScore)} />
              </div>
              {e.plan && <PlanLine plan={e.plan} t={t} unit={unit} />}
              <div className="text-xs text-muted-foreground">
                {t("ca.sessions", { n: e.sessions.length })} · {formatDate(e.lastDate, locale)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Status never by colour alone: an icon and a word, the icon tinted. */
function TrendChip({ e, t }: { e: ExerciseDynamics; t: T }) {
  const parts: ReactNode[] = [];
  if (e.trend === "up" && e.change != null) {
    parts.push(
      <span key="t" className="inline-flex items-center gap-1 text-sm">
        <ArrowUpRight className="size-4 text-plate-green" aria-hidden />
        {t("ca.trendUp", { pct: pct(e.change) })}
      </span>,
    );
  } else if (e.trend === "down" && e.change != null) {
    parts.push(
      <span key="t" className="inline-flex items-center gap-1 text-sm">
        <ArrowDownRight className="size-4 text-plate-red" aria-hidden />
        {t("ca.trendDown", { pct: pct(e.change) })}
      </span>,
    );
  } else if (e.trend === "new") {
    parts.push(
      <span key="t" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
        <Sparkles className="size-4" aria-hidden />
        {t("ca.trendNew")}
      </span>,
    );
  } else {
    parts.push(
      <span key="t" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
        <ArrowRight className="size-4" aria-hidden />
        {t("ca.trendFlat")}
      </span>,
    );
  }
  if (e.stalled) {
    parts.push(
      <span key="s" className="inline-flex items-center gap-1 text-sm">
        <PauseCircle className="size-4 text-plate-yellow" aria-hidden />
        {t("ca.stalled", { n: e.sinceBest })}
      </span>,
    );
  }
  return <>{parts}</>;
}

function describe(x: { sets: number | null; reps: number | null; weight: number | null; timeSec: number | null }, unit: Unit) {
  const work = x.reps != null ? String(x.reps) : x.timeSec != null ? `${x.timeSec}s` : null;
  const head = x.sets != null && work ? `${x.sets}×${work}` : x.sets != null ? `${x.sets}×` : (work ?? "");
  return x.weight != null ? `${head} @ ${formatWeight(x.weight, unit)} ${unit}` : head;
}

/** Target against what was done last time, and the verdict in words. */
function PlanLine({ plan, t, unit }: { plan: PlanCheck; t: T; unit: Unit }) {
  // Sets as they were: "10, 10, 9" rather than a "3×9" that never happened.
  const reps = plan.actual.reps;
  const sameReps = reps.length > 0 && reps.every((r) => r === reps[0]);
  const actual =
    plan.target.timeSec != null || reps.length === 0 || sameReps
      ? describe(
          {
            sets: plan.actual.sets,
            reps: reps[0] ?? null,
            weight: plan.actual.topWeight,
            timeSec: plan.target.timeSec != null ? plan.actual.maxTime : null,
          },
          unit,
        )
      : `${reps.join(", ")}${plan.actual.topWeight != null ? ` @ ${formatWeight(plan.actual.topWeight, unit)} ${unit}` : ""}`;
  const verdict = {
    above: t("ca.statusAbove"),
    met: t("ca.statusMet"),
    almost: t("ca.statusAlmost"),
    below: t("ca.statusBelow"),
  }[plan.status];
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
      <span className="text-muted-foreground">{t("ca.plan")}</span>
      <span className="tabular-nums">{describe(plan.target, unit)}</span>
      <span className="text-muted-foreground">→ {t("ca.actual")}</span>
      <span className="tabular-nums">{actual}</span>
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-xs",
          plan.status === "below" ? "bg-destructive/15" : "bg-muted",
        )}
      >
        {verdict}
      </span>
    </div>
  );
}

/** The shape of the last sessions at a glance; no axes, the list carries the numbers. */
function Sparkline({ values }: { values: (number | null)[] }) {
  const points = values.slice(-10).filter((v): v is number => v != null);
  if (points.length < 2) return null;
  const w = 72;
  const h = 28;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((v, i) => [(i / (points.length - 1)) * (w - 4) + 2, h - 3 - ((v - min) / span) * (h - 6)]);
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0" aria-hidden>
      <polyline
        points={xy.map(([x, y]) => `${x},${y}`).join(" ")}
        fill="none"
        stroke={SERIES}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={lx} cy={ly} r={3} fill={SERIES} />
    </svg>
  );
}

function Records({ analytics, t, unit, locale }: { analytics: CoachAnalytics; t: T; unit: Unit; locale: Locale }) {
  const records = analytics.records.slice(0, 8);
  return (
    <section className="space-y-2">
      <h2 className="text-lg font-medium">{t("ca.records")}</h2>
      {records.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("ca.noRecords")}</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {records.map((r) => (
            <li key={`${r.workoutId}-${r.exerciseId}`}>
              <Link to={`/history/${r.workoutId}`} className="flex items-center gap-3 px-4 py-2.5">
                <Trophy className="size-4 shrink-0 text-plate-yellow" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{r.name}</div>
                  <div className="text-xs text-muted-foreground">{formatDate(r.date, locale)}</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold tabular-nums">
                    {formatWeight(r.value, unit)} {unit}
                  </div>
                  <div className="text-xs tabular-nums text-muted-foreground">
                    {t("ca.recordWas", { v: `${formatWeight(r.previous, unit)} ${unit}` })}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
