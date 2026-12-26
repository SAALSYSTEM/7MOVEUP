import { ArrowRight, ChevronDown, Download, HardDrive, Smartphone } from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { useApp } from "@/app/app-context";
import { Page } from "@/components/layout/page";
import { SubHeader } from "@/components/layout/sub-header";
import { Button } from "@/components/ui/button";
import { Card, SectionTitle } from "@/components/ui/card";
import { useBackupExport } from "@/hooks/use-backup";
import { markWelcomeSeen } from "@/lib/welcome";

const STEPS = ["step1", "step2", "step3", "step4", "step5"] as const;
/** Fragen zum Aufklappen, damit die Seite kurz bleibt */
const FAQ = [
  { title: "welcome.faqTraining", items: ["reopen", "otherDay", "heavier", "pulse", "videos", "own"] },
  { title: "welcome.faqFood", items: ["again", "goal", "water", "ai"] },
  { title: "welcome.faqApp", items: ["move", "offline", "privacy", "update", "sound"] },
] as const;

/** „Neu hier?“ – kurze Erklärung, wichtigster Punkt: Daten liegen nur auf dem Gerät → Backup. */
export function WelcomePage() {
  const { t } = useApp();
  const navigate = useNavigate();
  const { exportBackup, busy } = useBackupExport();

  useEffect(() => markWelcomeSeen(), []);

  return (
    <Page>
      <SubHeader title={t("welcome.title")} fallback="/more" />

      <p className="mb-6 text-[15px] leading-relaxed text-muted">{t("welcome.intro")}</p>

      <section className="mb-6" aria-labelledby="welcome-steps">
        <SectionTitle id="welcome-steps">{t("welcome.stepsTitle")}</SectionTitle>
        <Card className="divide-y divide-line">
          {STEPS.map((step, index) => (
            <div key={step} className="flex gap-3 p-4">
              <span className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent/15 text-sm font-black text-accent-light">
                {index + 1}
              </span>
              <div className="min-w-0">
                <h3 className="font-bold">{t(`welcome.${step}.title`)}</h3>
                <p className="mt-0.5 text-sm leading-relaxed text-muted">{t(`welcome.${step}.text`)}</p>
              </div>
            </div>
          ))}
        </Card>
      </section>

      <section className="mb-6" aria-labelledby="welcome-data">
        <div className="rounded-[20px] border border-accent/40 bg-accent/10 p-4">
          <h2 id="welcome-data" className="flex items-center gap-2 font-black">
            <HardDrive size={18} className="shrink-0 text-accent" aria-hidden /> {t("welcome.dataTitle")}
          </h2>
          <p className="mt-2 text-sm leading-relaxed">{t("welcome.dataText")}</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t("welcome.dataTip")}</p>
          <Button className="mt-4 w-full" onClick={() => void exportBackup()} disabled={busy}>
            <Download size={18} aria-hidden /> {t("backup.create")}
          </Button>
        </div>
      </section>

      <section className="mb-6" aria-labelledby="welcome-install">
        <Card className="p-4">
          <h2 id="welcome-install" className="flex items-center gap-2 font-black">
            <Smartphone size={18} className="shrink-0 text-accent" aria-hidden /> {t("welcome.installTitle")}
          </h2>
          <dl className="mt-3 space-y-3 text-sm leading-relaxed">
            <div>
              <dt className="font-bold">{t("welcome.installIphone")}</dt>
              <dd className="text-muted">{t("welcome.installIos")}</dd>
            </div>
            <div>
              <dt className="font-bold">{t("welcome.installAndroidLabel")}</dt>
              <dd className="text-muted">{t("welcome.installAndroid")}</dd>
            </div>
          </dl>
          <p className="mt-3 text-sm text-muted">{t("welcome.installDone")}</p>
        </Card>
      </section>

      {FAQ.map(({ title, items }) => (
        <section key={title} className="mb-6" aria-labelledby={title}>
          <SectionTitle id={title}>{t(title)}</SectionTitle>
          <Card className="divide-y divide-line">
            {items.map((item) => (
              <details key={item} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-bold [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1">{t(`welcome.faq.${item}.q`)}</span>
                  <ChevronDown size={18} className="shrink-0 text-subtle transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="px-4 pb-4 text-sm leading-relaxed text-muted">{t(`welcome.faq.${item}.a`)}</p>
              </details>
            ))}
          </Card>
        </section>
      ))}

      <Button className="w-full" onClick={() => navigate("/training")}>
        {t("welcome.go")} <ArrowRight size={18} aria-hidden />
      </Button>
    </Page>
  );
}
