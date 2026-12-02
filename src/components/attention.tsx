import { Link } from "react-router";
import {
  ArrowDownRight,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  ChevronRight,
  Clock,
  Dumbbell,
  MessageSquare,
  PauseCircle,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { T } from "@/i18n/dictionaries";
import type { AttentionSignal, ClientOverview } from "@/lib/coach-analytics";
import { formatWeight, type Unit } from "@/lib/units";
import { cn } from "@/lib/utils";

/** Icon and tint per signal; the words beside it carry the meaning. */
const LOOK: Record<AttentionSignal["kind"], { icon: LucideIcon; tint: string }> = {
  inactive: { icon: Clock, tint: "text-plate-red" },
  decline: { icon: ArrowDownRight, tint: "text-plate-red" },
  programDone: { icon: CalendarCheck, tint: "text-plate-yellow" },
  unread: { icon: MessageSquare, tint: "text-primary" },
  programEnding: { icon: CalendarClock, tint: "text-plate-yellow" },
  stalled: { icon: PauseCircle, tint: "text-plate-yellow" },
  noProgram: { icon: CalendarX, tint: "text-muted-foreground" },
  progression: { icon: Dumbbell, tint: "text-plate-green" },
  record: { icon: Trophy, tint: "text-plate-yellow" },
};

export function signalText(s: AttentionSignal, t: T, unit: Unit): string {
  switch (s.kind) {
    case "inactive":
      return s.days == null ? t("att.never") : t("att.inactive", { n: s.days });
    case "decline":
      return s.more > 0 ? t("att.declineMore", { name: s.exercise, more: s.more }) : t("att.decline", { name: s.exercise });
    case "programDone":
      return t("att.programDone");
    case "unread":
      return t("att.unread", { n: s.n });
    case "programEnding":
      return t("att.programEnding", { n: s.left });
    case "stalled":
      return t("att.stalled", { n: s.n });
    case "noProgram":
      return t("att.noProgram");
    case "progression":
      return s.more > 0
        ? t("att.progressionMore", { name: s.exercise, more: s.more })
        : t("att.progression", { name: s.exercise });
    case "record":
      return t("att.record", { name: s.exercise, value: `${formatWeight(s.value, unit)} ${unit}` });
  }
}

export function Signal({ s, t, unit }: { s: AttentionSignal; t: T; unit: Unit }) {
  const { icon: Icon, tint } = LOOK[s.kind];
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <Icon className={cn("size-4 shrink-0", tint)} aria-hidden />
      {signalText(s, t, unit)}
    </span>
  );
}

/**
 * The coach's to-do across clients: one row per client with something to look
 * at, the most pressing client first. Inactivity and declines lead; a fresh
 * record comes last — good news, still worth a word to the client.
 */
export function AttentionList({
  overviews,
  names,
  t,
  unit,
}: {
  overviews: ClientOverview[];
  names: Map<string, string>;
  t: T;
  unit: Unit;
}) {
  const rows = overviews.filter((o) => o.signals.length > 0).sort((a, b) => b.score - a.score);
  if (rows.length === 0) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium text-muted-foreground">{t("att.title")}</h2>
      <ul className="divide-y rounded-xl border">
        {rows.map((o) => (
          <li key={o.clientId}>
            <Link to={`/clients/${o.clientId}/progress`} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="truncate font-medium">{names.get(o.clientId)}</div>
                <div className="flex flex-col gap-1">
                  {o.signals.slice(0, 3).map((s) => (
                    <Signal key={s.kind} s={s} t={t} unit={unit} />
                  ))}
                </div>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
