import { useRef } from "react";
import { useNavigate } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { useToast } from "@/components/ui/toast";
import { workoutRepository } from "@/data";

/**
 * Beendetes Training wieder öffnen und dorthin springen – ein gemeinsamer Weg für „Rückgängig“ nach dem Abschließen,
 * Heute und Kalender. Läuft gerade ein anderes Training, geht es mit Hinweis zu diesem (wie in `useStartPlan`).
 */
export function useReopenSession() {
  const { t } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  const locked = useRef(false);

  return async (id: string) => {
    if (locked.current) return;
    locked.current = true;
    try {
      const result = await workoutRepository.reopenSession(id);
      if (!result) return;
      if (!result.reopened) toast(t("training.activeExists"));
      navigate(`/training/session/${result.session.id}`);
    } finally {
      locked.current = false;
    }
  };
}
