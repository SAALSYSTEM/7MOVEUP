import { useState } from "react";

import { useApp } from "@/app/app-context";
import { useToast } from "@/components/ui/toast";

type Scanner = typeof import("@/components/food/scanner");

/** Lädt Kamera, Erkennung und Produktabfrage erst beim ersten Antippen – der Start der App bleibt so schnell wie vorher. */
export function useScanner() {
  const { t } = useApp();
  const toast = useToast();
  const [Scanner, setScanner] = useState<Scanner>();
  const [open, setOpen] = useState(false);

  const start = async () => {
    try {
      setScanner(await import("@/components/food/scanner"));
      setOpen(true);
    } catch {
      toast(t("scan.loadError"));
    }
  };
  return { Scanner, open, start, stop: () => setOpen(false) };
}
