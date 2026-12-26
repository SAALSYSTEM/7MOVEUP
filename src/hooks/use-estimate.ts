import { useState } from "react";

import { useApp } from "@/app/app-context";
import { useToast } from "@/components/ui/toast";

type Estimate = typeof import("@/components/food/estimate-sheet");

/** Lädt „Mit KI schätzen“ erst beim ersten Antippen, wie den Scanner. */
export function useEstimate() {
  const { t } = useApp();
  const toast = useToast();
  const [Estimate, setEstimate] = useState<Estimate>();
  const [open, setOpen] = useState(false);

  const start = async () => {
    try {
      setEstimate(await import("@/components/food/estimate-sheet"));
      setOpen(true);
    } catch {
      toast(t("scan.loadError"));
    }
  };
  return { Estimate, open, start, stop: () => setOpen(false) };
}
