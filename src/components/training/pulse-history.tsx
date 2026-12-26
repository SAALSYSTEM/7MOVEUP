import { format } from "date-fns";
import { useState } from "react";

import { useApp } from "@/app/app-context";
import { LineChart } from "@/components/body/line-chart";
import { Card, SectionTitle } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { workoutRepository } from "@/data";
import { PULSE_TREND_FROM, pulseGroups, pulseTrend, type PulseGroup, type PulsePoint } from "@/domain/cardio";
import { useData } from "@/hooks/use-data";
import { dateLocale, parseDateKey } from "@/lib/dates";
import { durationText } from "@/lib/performance-format";

/** so viele Einheiten stehen als Liste unter der Linie */
const LISTED = 8;

/** Tage seit Epoche für die Zeitachse */
const dayOf = (point: PulsePoint) => Date.parse(`${point.date}T12:00:00Z`) / 864e5;

/** Cardio-Übung: Puls am Ende je Einheit. Verschiedene Leistungen stehen getrennt, sonst wäre der Vergleich falsch. */
export function PulseHistory({ exerciseId }: { exerciseId: string }) {
  const { t } = useApp();
  const { data } = useData(() => workoutRepository.getRecentPerformances(exerciseId, Number.POSITIVE_INFINITY), [exerciseId]);
  const [picked, setPicked] = useState<{ watts?: number }>();
  if (!data) return null;

  const groups = pulseGroups(data);
  const group = (picked && groups.find((g) => g.watts === picked.watts)) ?? groups.at(0);

  return (
    <section className="mt-7" aria-labelledby="pulse-title">
      <SectionTitle id="pulse-title">{t("session.heartRateEnd")}</SectionTitle>
      {groups.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          {groups.map((g) => (
            <Chip key={g.watts ?? 0} active={g === group} onClick={() => setPicked({ watts: g.watts })}>
              {g.watts ? `${g.watts} W` : t("pulse.noWatts")}
            </Chip>
          ))}
        </div>
      )}
      {group ? <PulseCard group={group} /> : <Card className="p-4 text-sm leading-relaxed text-muted">{t("pulse.empty")}</Card>}
    </section>
  );
}

function PulseCard({ group }: { group: PulseGroup }) {
  const { t, language } = useApp();
  const { points } = group;
  const shortDate = (p: PulsePoint) => format(parseDateKey(p.date), language === "de" ? "d. MMM" : "MMM d", { locale: dateLocale(language) });
  const load = (p: PulsePoint) => [durationText(p.durationSec, t), p.watts && `${p.watts} W`, p.rpm && `${p.rpm} RPM`].filter(Boolean).join(" · ");
  const first = points[0];
  const last = points[points.length - 1];

  return (
    <Card className="p-4">
      <p className="flex items-baseline gap-1.5">
        <span className="tabular text-[34px] font-black leading-none tracking-tight">{last.heartRate}</span>
        <span className="text-sm font-bold text-muted">bpm</span>
        <span className="ml-auto text-xs font-semibold text-subtle">
          {t("pulse.last")} · {shortDate(last)}
        </span>
      </p>
      {points.length > 1 && (
        <div className="mt-4">
          <LineChart
            points={points.map((p) => ({ t: dayOf(p), value: p.heartRate, dateLabel: `${shortDate(p)} · ${load(p)}`, valueLabel: `${p.heartRate} bpm` }))}
            domain={[dayOf(first), dayOf(last)]}
            formatTick={(value) => String(Math.round(value))}
            startLabel={shortDate(first)}
            endLabel={shortDate(last)}
            ariaLabel={t("pulse.chartLabel", { count: points.length })}
          />
        </div>
      )}
      <p className="mt-3 text-sm leading-relaxed text-muted">{trendText()}</p>
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {[...points]
          .reverse()
          .slice(0, LISTED)
          .map((p) => (
            <li key={p.sessionId} className="tabular flex items-baseline gap-3 py-2.5 text-sm">
              <span className="w-14 shrink-0 text-subtle">{shortDate(p)}</span>
              <span className="min-w-0 flex-1 text-muted">{load(p)}</span>
              <span className="shrink-0 font-bold">{p.heartRate} bpm</span>
            </li>
          ))}
      </ul>
    </Card>
  );

  /** Vergleich in einem Satz, oder was dafür noch fehlt */
  function trendText() {
    if (!group.watts) return t("pulse.needWatts");
    const trend = pulseTrend(group);
    const values = { watts: group.watts, count: points.length, needed: PULSE_TREND_FROM, from: trend?.from ?? 0, to: trend?.to ?? 0, diff: Math.abs(trend?.change ?? 0) };
    if (!trend) return t("pulse.more", values);
    return t(trend.change < 0 ? "pulse.lower" : trend.change > 0 ? "pulse.higher" : "pulse.same", values);
  }
}
