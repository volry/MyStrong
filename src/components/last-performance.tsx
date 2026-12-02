import { Link } from "react-router";
import { History } from "lucide-react";
import type { T } from "@/i18n/dictionaries";
import { formatDate } from "@/lib/format";
import { describeSets, type LastPerformance } from "@/lib/last-performance";
import type { Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

/** "Last time · 29 Nov — 3 sets · 29 reps — 42.5 kg × 10, 10, 9", linked to that workout. */
export function LastPerformanceLine({
  perf,
  t,
  unit,
  locale,
  inline = false,
}: {
  perf: LastPerformance | undefined;
  t: T;
  unit: Unit;
  locale: string;
  /** One line, for a wide table row. */
  inline?: boolean;
}) {
  if (!perf) {
    return <p className="text-xs text-muted-foreground">{t("last.never")}</p>;
  }
  return (
    <Link
      to={`/history/${perf.workoutId}`}
      className={cn(
        "flex items-start gap-1.5 rounded-md bg-muted px-2 py-1.5 text-xs leading-snug",
        inline && "w-fit",
      )}
    >
      <History className="mt-px size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className={cn("min-w-0", inline && "flex flex-wrap gap-x-2 [&>span]:inline")}>
        <span className="text-muted-foreground">
          {t("workout.lastTime")} · {formatDate(perf.date, locale)}
        </span>
        <span className="block font-medium tabular-nums">
          {perf.reps != null
            ? t("last.summary", { sets: perf.sets.length, reps: perf.reps })
            : t("last.summarySets", { sets: perf.sets.length })}
        </span>
        <span className="block tabular-nums">{describeSets(perf.sets, unit)}</span>
      </span>
    </Link>
  );
}
