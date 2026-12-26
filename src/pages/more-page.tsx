import { format } from "date-fns";
import { ChevronRight, CircleCheck, Download, HardDrive, Upload, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { AiAccess } from "@/components/food/ai-access";
import { AppHeader, PageTitle } from "@/components/layout/app-header";
import { Page } from "@/components/layout/page";
import { UpdateNotice } from "@/components/layout/update-notice";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { ConfirmSheet } from "@/components/ui/confirm-sheet";
import { Input } from "@/components/ui/input";
import { FieldHint, Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { backupService, profileRepository, settingsRepository } from "@/data";
import { parseBackup, type BackupFile, type BackupParseError } from "@/data/backup";
import type { ImportImpact } from "@/data/import-impact";
import type { Language, UnitSystem } from "@/domain/types";
import { asset } from "@/lib/asset";
import { dateLocale } from "@/lib/dates";
import { isIOS } from "@/lib/device";
import { useBackupExport, useBackupStatus } from "@/hooks/use-backup";
import { backupAgeText } from "@/lib/backup-text";
import { countdownBeep, finishSignal, getHapticsSupport, unlockAudio } from "@/services/feedback";

export function MorePage() {
  const { t, profile, settings, language } = useApp();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const location = useLocation();
  const navigate = useNavigate();

  // Tap auf den Profil-Chip oben rechts → direkt ins Namensfeld
  useEffect(() => {
    if (location.hash !== "#profile") return;
    nameInput.current?.focus({ preventScroll: true });
    nameInput.current?.select();
    navigate({ pathname: location.pathname, hash: "" }, { replace: true });
  }, [location.hash, location.pathname, navigate]);
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const name = nameDraft ?? profile.displayName ?? "";
  const [pendingImport, setPendingImport] = useState<{ file: BackupFile; impact: ImportImpact; open: boolean } | null>(null);
  const [importError, setImportError] = useState<{ error: BackupParseError | { kind: "read" } } | null>(null);
  const [busy, setBusy] = useState(false);

  const saveName = async () => {
    setNameDraft(null);
    if ((profile.displayName ?? "") === name.trim()) return;
    await profileRepository.update({ displayName: name });
    toast(t("common.saved"));
  };

  const { exportBackup, busy: exporting } = useBackupExport();
  const backup = useBackupStatus();
  const exportData = () => exportBackup();

  const onFileChosen = async (file: File | undefined) => {
    if (!file) return;
    setImportError(null);
    try {
      const result = parseBackup(await file.text());
      if (result.ok) setPendingImport({ file: result.backup, impact: await backupService.getImportImpact(result.backup), open: true });
      else setImportError({ error: result.error });
    } catch {
      setImportError({ error: { kind: "read" } });
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  // Inhalt bleibt stehen, bis das Fenster zugefahren ist
  const closeImport = () => setPendingImport((prev) => prev && { ...prev, open: false });
  const confirmImport = async () => {
    if (!pendingImport) return;
    setBusy(true);
    try {
      await backupService.importReplacingCurrentProfile(pendingImport.file);
      closeImport();
      toast(t("more.imported"));
    } finally {
      setBusy(false);
    }
  };

  const errorText = (() => {
    if (!importError) return null;
    const { error } = importError;
    switch (error.kind) {
      case "invalid_json":
        return t("more.importError.invalid_json");
      case "wrong_app":
        return t("more.importError.wrong_app");
      case "newer_version":
        return t("more.importError.newer_version", { version: error.version });
      case "read":
        return t("more.importError.read");
      case "invalid_data":
        return t("more.importError.invalid_data");
    }
  })();

  const hapticsSupport = getHapticsSupport();
  const hapticsHint =
    hapticsSupport === "vibrate"
      ? t("more.hapticsHint")
      : hapticsSupport === "ios"
        ? t("more.hapticsHintIos")
        : `${t("more.hapticsHint")} – ${t("more.hapticsUnsupported")}`;
  const soundHint = isIOS() ? `${t("more.soundHint")}. ${t("more.soundHintIos")}` : t("more.soundHint");

  return (
    <Page>
      <AppHeader left={<PageTitle>{t("more.title")}</PageTitle>} />
      <UpdateNotice />

      <div className="space-y-8">
        <Section title={t("more.profile")} id="profile">
          <Card className="p-4">
            <Label htmlFor="display-name">{t("more.displayName")}</Label>
            <Input
              ref={nameInput}
              id="display-name"
              value={name}
              maxLength={40}
              autoComplete="nickname"
              placeholder={t("more.displayNamePlaceholder")}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={() => void saveName()}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
            <FieldHint>{t("more.displayNameHint")}</FieldHint>
          </Card>
        </Section>

        <Section title={t("more.settings")} id="settings">
          <Card className="divide-y divide-line">
            <div className="p-4">
              <p id="language-label" className="mb-3 text-sm font-bold">
                {t("more.language")}
              </p>
              <Segmented<Language>
                role="radio"
                ariaLabel={t("more.language")}
                layoutId="language-switch"
                value={language}
                onChange={(next) => void profileRepository.update({ language: next })}
                options={[
                  { value: "de", label: "Deutsch" },
                  { value: "en", label: "English" },
                ]}
              />
            </div>
            <div className="p-4">
              <p className="mb-3 text-sm font-bold">{t("metrics.unitsTitle")}</p>
              <Segmented<UnitSystem>
                role="radio"
                ariaLabel={t("metrics.unitsTitle")}
                layoutId="units-switch"
                value={settings.unitSystem ?? "metric"}
                onChange={(unitSystem) => void settingsRepository.update({ unitSystem })}
                options={[
                  { value: "metric", label: t("units.metric") },
                  { value: "imperial", label: t("units.imperial") },
                ]}
              />
            </div>
            <SettingRow
              id="sound"
              title={t("more.sound")}
              hint={soundHint}
              control={
                <Switch
                  id="sound"
                  checked={settings.soundEnabled}
                  onCheckedChange={(soundEnabled) => void settingsRepository.update({ soundEnabled })}
                  aria-describedby="sound-hint"
                />
              }
            >
              {settings.soundEnabled && (
                <button
                  type="button"
                  className="mt-2 inline-flex h-9 items-center gap-1.5 rounded-xl px-2 -ml-2 text-xs font-bold text-accent-light hover:bg-white/5"
                  onClick={() => {
                    unlockAudio();
                    countdownBeep();
                    window.setTimeout(countdownBeep, 1000);
                    window.setTimeout(countdownBeep, 2000);
                    window.setTimeout(finishSignal, 3000);
                  }}
                >
                  <Volume2 size={14} aria-hidden /> {t("more.testSound")}
                </button>
              )}
            </SettingRow>
            <SettingRow
              id="haptics"
              title={t("more.haptics")}
              hint={hapticsHint}
              control={
                <Switch
                  id="haptics"
                  checked={settings.hapticsEnabled}
                  onCheckedChange={(hapticsEnabled) => void settingsRepository.update({ hapticsEnabled })}
                  aria-describedby="haptics-hint"
                />
              }
            />
          </Card>
        </Section>

        <Section title={t("ai.result")} id="ai">
          <AiAccess />
        </Section>

        <Section title={t("more.data")} id="data">
          <p className="-mt-1 mb-3 text-sm leading-relaxed text-muted">{t("more.dataHint")}</p>
          <div className="space-y-2">
            <Card className="p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold" aria-live="polite">
                <HardDrive size={15} className="shrink-0 text-subtle" aria-hidden />
                <span>
                  {backup.reminder ? backupAgeText(t, backup.reminder) : "\u00a0"}
                  {backup.info?.lastBackupAt && (
                    <span className="font-normal text-subtle">
                      {" "}
                      ({formatExportDate(backup.info.lastBackupAt, language)})
                    </span>
                  )}
                </span>
              </p>
              <Button className="w-full" onClick={() => void exportData()} disabled={busy || exporting}>
                <Download size={18} aria-hidden /> {t("more.export")}
              </Button>
              <FieldHint>{t("more.exportHint")}</FieldHint>
            </Card>
            <Card className="p-4">
              <input
                ref={fileInput}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                id="import-file"
                onChange={(e) => void onFileChosen(e.target.files?.[0])}
              />
              <Button variant="secondary" className="w-full" onClick={() => fileInput.current?.click()} disabled={busy}>
                <Upload size={18} aria-hidden /> {t("more.import")}
              </Button>
              <FieldHint>{t("more.importHint")}</FieldHint>
              {errorText && (
                <div role="alert" className="mt-3 rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">
                  <p className="font-semibold">{errorText}</p>
                  {importError?.error.kind === "invalid_data" && (
                    <ul className="mt-1 list-inside list-disc text-xs opacity-90">
                      {importError.error.issues.map((issue) => (
                        <li key={issue} className="break-all">
                          {issue}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </Card>
          </div>
        </Section>

        <Section title={t("more.about")} id="about">
          <Card className="p-4">
            <div className="flex items-center gap-3">
              <img src={asset("icons/app-icon-192.png")} alt="" width={56} height={56} className="h-14 w-14 rounded-2xl" />
              <div>
                <p className="text-lg font-black tracking-tight">7MOVEUP</p>
                <p className="text-xs text-subtle">{t("more.version", { version: __APP_VERSION__ })}</p>
              </div>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-muted">{t("more.aboutText")}</p>
            <p className="mt-3 flex items-center gap-2 text-xs text-subtle">
              <HardDrive size={14} aria-hidden /> {t("more.storage")}
            </p>
            <Link to="/welcome" className="mt-4 flex min-h-11 items-center justify-between rounded-xl bg-elevated px-4 text-sm font-bold">
              {t("welcome.more")} <ChevronRight size={16} className="text-subtle" aria-hidden />
            </Link>
          </Card>
        </Section>
      </div>

      <ConfirmSheet
        open={Boolean(pendingImport?.open)}
        onClose={closeImport}
        title={t("more.importConfirmTitle")}
        description={t("more.importConfirmText")}
        confirmLabel={t("more.importReplace")}
        destructive
        onConfirm={() => void confirmImport()}
      >
        {pendingImport && <ImportPreview key={pendingImport.file.exportedAt} file={pendingImport.file} impact={pendingImport.impact} />}
      </ConfirmSheet>
    </Page>
  );
}

/** Vor dem Import: was in der Datei steckt, was danach weg wäre und was stehen bleibt. */
function ImportPreview({ file, impact }: { file: BackupFile; impact: ImportImpact }) {
  const { t, language } = useApp();
  const { exportBackup, busy } = useBackupExport();
  const [saved, setSaved] = useState(false);
  return (
    <div className="space-y-2.5 text-sm">
      <Card className="p-4">
        <p className="font-bold">{t("more.importExportedAt", { date: formatExportDate(file.exportedAt, language) })}</p>
        <p className="mt-1 text-muted">
          {file.profile.displayName || t("profile.fallback")} · {t("more.importSummary", {
            plans: file.plans.length,
            sessions: file.sessions.length,
            exercises: file.customExercises.length,
            notes: file.exerciseNotes.length,
            measurements: file.measurements.length,
            food: file.foods.length + file.foodEntries.length,
          })}
        </p>
      </Card>
      {impact.lost.length > 0 && (
        <div className="rounded-[20px] border border-danger/40 bg-danger/10 p-4">
          <p className="font-bold text-danger">{t("more.importLost")}</p>
          <p className="mt-1 font-semibold">{impact.lost.map(({ area, count }) => t(`more.importArea.${area}`, { count })).join(" · ")}</p>
          {saved ? (
            <p className="mt-3 flex items-center gap-2 font-semibold text-success">
              <CircleCheck size={17} className="shrink-0" aria-hidden /> {t("more.importSaved")}
            </p>
          ) : (
            <Button variant="secondary" className="mt-3 w-full" disabled={busy} onClick={() => void exportBackup().then(setSaved)}>
              <Download size={17} aria-hidden /> {t("more.importSaveFirst")}
            </Button>
          )}
        </div>
      )}
      {impact.kept.length > 0 && (
        <p className="flex gap-2 px-1 leading-relaxed">
          <CircleCheck size={17} className="mt-0.5 shrink-0 text-success" aria-hidden />
          <span>{t("more.importKept", { areas: impact.kept.map((area) => t(`more.importKept.${area}`)).join(", ") })}</span>
        </p>
      )}
    </div>
  );
}

function formatExportDate(value: string, language: Language) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return format(date, language === "de" ? "d. MMMM yyyy, HH:mm" : "MMMM d, yyyy, h:mm a", { locale: dateLocale(language) });
}

function Section({ title, id, children }: { title: string; id: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`}>
      <SectionTitle id={`${id}-title`}>{title}</SectionTitle>
      {children}
    </section>
  );
}

function SettingRow({
  id,
  title,
  hint,
  control,
  children,
}: {
  id: string;
  title: string;
  hint: string;
  control: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <label htmlFor={id} className="text-sm font-bold">
            {title}
          </label>
          <p id={`${id}-hint`} className="mt-0.5 text-xs leading-relaxed text-subtle">
            {hint}
          </p>
        </div>
        {control}
      </div>
      {children}
    </div>
  );
}
