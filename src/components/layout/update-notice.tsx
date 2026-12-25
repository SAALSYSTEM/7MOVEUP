import { RefreshCw } from "lucide-react";
import { useState } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { useAppUpdate } from "@/services/app-update";

/** „Neue Version verfügbar“ – nur auf Heute und Mehr: Dort geht beim Neuladen nichts Ungespeichertes verloren. */
export function UpdateNotice() {
  const { t } = useApp();
  const reload = useAppUpdate();
  const [busy, setBusy] = useState(false);
  if (!reload) return null;
  return (
    <div role="status" className="mb-5 flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 py-2 pl-4 pr-2">
      <RefreshCw size={16} className="shrink-0 text-accent" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-semibold leading-snug">{t("update.ready")}</p>
      <Button
        size="sm"
        className="h-11 shrink-0"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          reload();
        }}
      >
        {t("update.reload")}
      </Button>
    </div>
  );
}
