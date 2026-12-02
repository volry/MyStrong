import { useState } from "react";
import { CornerDownRight, Send } from "lucide-react";
import type { Workout } from "@/data/types";
import { replyToWorkout } from "@/data/actions/workouts";
import type { Locale, T } from "@/i18n/dictionaries";
import { formatDate } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

/**
 * The client's comment on a workout and the coach's reply under it. The coach
 * can write, change or take back the reply; everyone else only reads it.
 */
export function WorkoutComments({
  workout: w,
  canReply,
  t,
  locale,
}: {
  workout: Workout;
  canReply: boolean;
  t: T;
  locale: Locale;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(w.coach_reply ?? "");
  const reply = w.coach_reply ?? null;
  const showForm = canReply && (editing || !reply);

  function send() {
    replyToWorkout(w, draft);
    setEditing(false);
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{t("history.comment")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="whitespace-pre-wrap">
          {w.client_comment ?? <span className="text-muted-foreground">{t("history.noComment")}</span>}
        </p>

        {reply && !editing && (
          <div className="flex gap-2 rounded-lg bg-muted px-3 py-2">
            <CornerDownRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-xs text-muted-foreground">
                {t("reply.title")}
                {w.coach_reply_at ? ` · ${formatDate(w.coach_reply_at, locale)}` : ""}
              </div>
              <p className="whitespace-pre-wrap">{reply}</p>
              {canReply && (
                <div className="flex gap-4 pt-1">
                  <button
                    type="button"
                    className="text-xs text-primary underline-offset-4 hover:underline"
                    onClick={() => {
                      setDraft(reply);
                      setEditing(true);
                    }}
                  >
                    {t("reply.edit")}
                  </button>
                  <button
                    type="button"
                    className="text-xs text-muted-foreground underline-offset-4 hover:underline"
                    onClick={() => {
                      replyToWorkout(w, "");
                      setDraft("");
                    }}
                  >
                    {t("reply.remove")}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {showForm && (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim()) send();
            }}
          >
            <Textarea
              aria-label={t("reply.title")}
              placeholder={t("reply.placeholder")}
              value={draft}
              maxLength={2000}
              rows={3}
              onChange={(e) => setDraft(e.target.value)}
              className="text-base"
            />
            <div className="flex gap-2">
              <Button type="submit" className="h-11 flex-1" disabled={!draft.trim()}>
                <Send className="size-4" />
                {t("reply.send")}
              </Button>
              {editing && (
                <Button type="button" variant="ghost" className="h-11" onClick={() => setEditing(false)}>
                  {t("common.cancel")}
                </Button>
              )}
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
