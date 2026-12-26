import { format } from "date-fns";
import { RotateCcw, Trash2 } from "lucide-react";
import { useState } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { workoutRepository } from "@/data";
import { canReopen } from "@/domain/active-session";
import type { WorkoutSession } from "@/domain/types";
import { useReopenSession } from "@/hooks/use-reopen-session";
import { useToday } from "@/hooks/use-today";
import { dateLocale, parseDateKey } from "@/lib/dates";
import { sessionSummary } from "@/lib/performance-format";

/** Erledigtes Training antippen (Heute, Kalender): am selben Tag wieder öffnen oder löschen. */
export function SessionSheet({ session, onClose }: { session: WorkoutSession | null; onClose: () => void }) {
  const { t, language } = useApp();
  const toast = useToast();
  const today = useToday();
  const reopen = useReopenSession();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const day = session
    ? format(parseDateKey(session.date), language === "de" ? "EEEE, d. MMMM" : "EEEE, MMMM d", { locale: dateLocale(language) })
    : "";

  const close = () => {
    setConfirmDelete(false);
    onClose();
  };

  const remove = async () => {
    if (!session) return;
    await workoutRepository.deleteSession(session.id);
    close();
    toast(t("session.deleted"));
  };

  return (
    <>
      <Sheet
        open={session !== null && !confirmDelete}
        onClose={close}
        title={session?.planName ?? ""}
        description={session ? `${day} · ${sessionSummary(session, t)}` : ""}
      >
        {session && canReopen(session, today) && (
          <div className="mb-3">
            <Button size="lg" className="w-full" onClick={() => void reopen(session.id)}>
              <RotateCcw size={18} aria-hidden /> {t("session.reopen")}
            </Button>
            <p className="mt-2 text-center text-xs text-subtle">{t("session.reopenHint")}</p>
          </div>
        )}
        <Button variant="danger" className="w-full" onClick={() => setConfirmDelete(true)}>
          <Trash2 size={16} aria-hidden /> {t("session.delete")}
        </Button>
      </Sheet>

      <ConfirmSheet
        open={session !== null && confirmDelete}
        onClose={close}
        title={t("session.delete")}
        description={t("session.deleteConfirm", { name: session?.planName ?? "", day })}
        confirmLabel={t("common.delete")}
        destructive
        onConfirm={() => void remove()}
      />
    </>
  );
}
