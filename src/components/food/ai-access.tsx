import { CircleCheck, Sparkles } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { useApp } from "@/app/app-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FieldError, FieldHint, Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { checkCode, saveCode, useAiCode, type EstimateError } from "@/services/estimate";

/** Mehr → KI-Schätzung: Freischaltcode eingeben, sehen, was heute noch frei ist, Code entfernen. */
export function AiAccess() {
  const { t } = useApp();
  const toast = useToast();
  const codeId = useId();
  const code = useAiCode();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<EstimateError>();
  const [status, setStatus] = useState<{ left: number; limit: number }>();

  useEffect(() => {
    if (!code) return;
    let cancelled = false;
    void checkCode(code).then((answer) => {
      if (cancelled) return;
      if ("error" in answer) setError(answer.error === "offline" ? undefined : answer.error);
      else setStatus(answer);
    });
    return () => {
      cancelled = true;
    };
  }, [code]);

  const unlock = async () => {
    const value = draft.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(undefined);
    const answer = await checkCode(value);
    setBusy(false);
    if ("error" in answer) {
      setError(answer.error);
      return;
    }
    setStatus(answer);
    setDraft("");
    saveCode(value);
    toast(t("ai.unlocked"));
  };

  if (code) {
    return (
      <Card className="p-4">
        <p className="flex items-center gap-2 text-sm font-bold" aria-live="polite">
          <CircleCheck size={17} className="shrink-0 text-success" aria-hidden />
          {status ? t("ai.left", status) : t("ai.active")}
        </p>
        <FieldHint>{t("ai.activeHint")}</FieldHint>
        <FieldError>{error && t(`ai.error.${error}`)}</FieldError>
        <Button
          variant="secondary"
          className="mt-3 w-full"
          onClick={() => {
            saveCode(undefined);
            setStatus(undefined);
            setError(undefined);
          }}
        >
          {t("ai.removeCode")}
        </Button>
      </Card>
    );
  }
  return (
    <Card className="p-4">
      <p className="mb-4 text-sm leading-relaxed text-muted">{t("ai.access")}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void unlock();
        }}
      >
        <Label htmlFor={codeId}>{t("ai.code")}</Label>
        <Input
          id={codeId}
          value={draft}
          maxLength={100}
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="done"
          aria-invalid={error === "code"}
          onChange={(e) => setDraft(e.target.value)}
        />
        <FieldError>{error && t(error === "code" ? "ai.wrongCode" : `ai.error.${error}`)}</FieldError>
        <Button type="submit" variant="secondary" className="mt-3 w-full" disabled={busy || !draft.trim()}>
          <Sparkles size={17} aria-hidden /> {t("ai.unlock")}
        </Button>
      </form>
    </Card>
  );
}
