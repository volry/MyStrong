import { useState } from "react";
import { Check, Dumbbell } from "lucide-react";
import type { Profile } from "@/lib/profile";
import type { T } from "@/i18n/dictionaries";
import type { ProgressionHint } from "@/lib/progression";
import { applyProgression } from "@/data/actions/programs";
import { formatWeight, type Unit } from "@/lib/units";
import { Button } from "@/components/ui/button";

/**
 * "Time to add weight": lifts whose planned load was done in full twice in a
 * row. One tap raises the target in the days ahead; "not now" hides the hint
 * until the next session.
 */
export function ProgressionHints({
  hints,
  coach,
  t,
  unit,
  onDismiss,
}: {
  hints: ProgressionHint[];
  coach: Profile;
  t: T;
  unit: Unit;
  onDismiss: (key: string) => void;
}) {
  // Confirmations of what was just raised; the hint itself disappears once the
  // program carries the new weight.
  const [applied, setApplied] = useState<{ name: string; to: number }[]>([]);
  if (hints.length === 0 && applied.length === 0) return null;
  const w = (kg: number) => formatWeight(kg, unit);

  return (
    <section className="space-y-2" aria-labelledby="hints-title">
      <h2 id="hints-title" className="flex items-center gap-2 text-lg font-medium">
        <Dumbbell className="size-5 text-plate-green" aria-hidden />
        {t("hint.title")}
      </h2>
      {applied.map((a) => (
        <p key={a.name} role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
          <Check className="size-4 shrink-0 text-plate-green" aria-hidden />
          {t("hint.applied", { name: a.name, to: w(a.to), unit })}
        </p>
      ))}
      {hints.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {hints.map((h) => {
            const plan =
              (h.sets != null && h.reps != null ? `${h.sets}×${h.reps} @ ` : "") + `${w(h.current)} ${unit}`;
            return (
              <li key={h.key} className="space-y-3 px-4 py-3">
                <div>
                  <div className="font-medium">{h.name}</div>
                  <div className="text-sm text-muted-foreground">{t("hint.why", { plan })}</div>
                  <div className="text-sm text-muted-foreground">{t("hint.days", { n: h.changes.length })}</div>
                </div>
                <div className="flex gap-2">
                  <Button
                    className="h-11 flex-1"
                    onClick={() => {
                      void applyProgression(coach, h.programId, h.changes);
                      setApplied((prev) => [...prev.filter((a) => a.name !== h.name), { name: h.name, to: h.next }]);
                    }}
                  >
                    {t("hint.apply", { to: w(h.next), unit })}
                  </Button>
                  <Button variant="ghost" className="h-11" onClick={() => onDismiss(h.key)}>
                    {t("hint.later")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
