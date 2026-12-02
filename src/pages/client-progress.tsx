import { useMemo } from "react";
import { Link, Navigate, useParams } from "react-router";
import { ChevronLeft } from "lucide-react";
import { useData } from "@/data/store";
import { useLocale } from "@/i18n/client";
import { makeT } from "@/i18n/dictionaries";
import { getProgress } from "@/lib/progress";
import { getAchievements } from "@/lib/achievements";
import { getCoachAnalytics } from "@/lib/coach-analytics";
import { progressionHints } from "@/lib/progression";
import { useDismissedHints } from "@/lib/dismissed-hints";
import { ProgressionHints } from "@/components/progression-hints";
import { CoachAnalyticsView } from "@/components/coach-analytics-view";
import { ProgressView } from "@/components/progress-view";
import { AchievementStrip } from "@/components/achievements";

/**
 * The coach's reading of one client: regularity against the plan, volume and
 * where it goes, which lifts move or stall, and recent records — then the same
 * per-exercise charts the client sees, for the detail.
 */
export default function ClientProgressPage() {
  const { me: coach, users, programs, workouts, exercises } = useData();
  const locale = useLocale();
  const t = makeT(locale);
  const { id = "" } = useParams();

  const analytics = useMemo(
    () => getCoachAnalytics(id, workouts, programs, exercises),
    [id, workouts, programs, exercises],
  );
  const { dismissed, dismiss } = useDismissedHints();
  const hints = useMemo(
    () => progressionHints(id, workouts, programs, exercises, coach.unit).filter((h) => !dismissed.has(h.key)),
    [id, workouts, programs, exercises, coach.unit, dismissed],
  );
  const summary = useMemo(() => getProgress(id, workouts, exercises), [id, workouts, exercises]);
  const achievements = useMemo(
    () => getAchievements(id, workouts, programs, exercises),
    [id, workouts, programs, exercises],
  );

  const client = users.get(id);
  if (coach.role !== "coach" || !client || (client.role !== "client" && client.id !== coach.id)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to={`/clients/${client.id}`} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground">
          <ChevronLeft className="size-4" />
          {client.full_name ?? client.email}
        </Link>
        <h1 className="text-[2rem] leading-tight font-bold">{t("ca.title")}</h1>
      </div>

      <ProgressionHints hints={hints} coach={coach} t={t} unit={coach.unit} onDismiss={dismiss} />

      <CoachAnalyticsView analytics={analytics} t={t} unit={coach.unit} locale={locale} />

      {analytics.totalWorkouts > 0 && (
        <section className="space-y-4 border-t pt-6">
          <h2 className="text-lg font-medium">{t("ca.charts")}</h2>
          <AchievementStrip achievements={achievements} t={t} unit={coach.unit} locale={locale} />
          <ProgressView summary={summary} unit={coach.unit} locale={locale} />
        </section>
      )}
    </div>
  );
}
