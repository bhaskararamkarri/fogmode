"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { RiskBadge } from "@/components/Badges";
import {
  formatIstDateTime,
  formatIstTime,
  listAlerts,
  listJourneys,
  patchJourneyPreferences,
} from "@/lib/api";
import type { AlertRecord, JourneyRecord } from "@/lib/types";

function formatCalmMessage(al: AlertRecord): string {
  const raw = al.briefing || "";
  if (
    raw.includes("HIGH_RISK") ||
    raw.includes("MISSED") ||
    raw.includes("net transfer buffer") ||
    raw.includes("PNRs are")
  ) {
    const statusLine =
      al.new_risk === "MISSED"
        ? `Your first train is running late into ${al.junction_code} and you may miss Train 2.`
        : al.new_risk === "SAFE"
        ? `Good news — your train at ${al.junction_code} is back on track and you should make Train 2.`
        : `Your first train is delayed into ${al.junction_code}, leaving very little time to switch platforms.`;
    const hint = raw.includes("4 hours")
      ? " Cancel Train 2 at least 4 hours before it leaves to save your ticket money, or check the next trains below."
      : raw.includes("TDR")
      ? " Remember to request a railway refund within 3 hours of arriving, or check next trains below."
      : "";
    return `${statusLine}${hint}`;
  }
  return raw;
}

export default function AlertsCenterPage() {
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [journeys, setJourneys] = useState<JourneyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [aResp, jResp] = await Promise.all([
        listAlerts("demo-user"),
        listJourneys("demo-user"),
      ]);
      setAlerts(aResp.alerts);
      setJourneys(jResp.journeys);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function toggleEmailWarnings(j: JourneyRecord) {
    setSavingId(j.journey_id);
    try {
      const nextEmailOn = !j.monitoring_active;
      const updated = await patchJourneyPreferences(j.journey_id, {
        monitoring_active: nextEmailOn,
        preferences: {
          ...j.preferences,
          channels: nextEmailOn ? ["EMAIL", "IN_APP"] : ["IN_APP"],
        },
      });
      setJourneys((prev) =>
        prev.map((item) =>
          item.journey_id === updated.journey_id ? updated : item
        )
      );
    } finally {
      setSavingId(null);
    }
  }

  const journeyById = new Map<string, JourneyRecord>();
  journeys.forEach((j) => journeyById.set(j.journey_id, j));

  const seenAlertKeys = new Set<string>();
  const visibleAlerts = alerts.filter((al) => {
    if (journeys.length > 0 && !journeyById.has(al.journey_id)) return false;
    const key = `${al.journey_id}-${al.new_risk}-${al.junction_code}`;
    if (seenAlertKeys.has(key)) return false;
    seenAlertKeys.add(key);
    return true;
  });

  return (
    <div className="animate-ops-enter space-y-6">
      {/* Twilight Platform Header Card */}
      <div className="relative overflow-hidden rounded-[22px] border border-[#111622]/[0.08] bg-white shadow-[0_6px_22px_rgba(17,22,34,0.04)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
        <div className="grid items-center lg:grid-cols-12">
          <div className="px-6 py-6 sm:px-8 lg:col-span-8">
            <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[32px]">
              Warnings &amp; Updates
            </h1>
            <p className="mt-1 text-[15px] text-[#475569] dark:text-[#a3a9b8]">
              Calm early alerts sent before a delay makes you miss Train 2 or
              lose ticket money.
            </p>
          </div>
          <div className="relative hidden h-28 lg:col-span-4 lg:block lg:h-full">
            <Image
              src="/scene-platform.jpg"
              alt="Indian railway platform in winter evening haze"
              fill
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-white via-white/25 to-transparent dark:from-[#11141c] dark:via-[#11141c]/35 lg:w-20"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-[20px] border border-[#111622]/[0.08] bg-white p-8 text-center text-[14px] text-[#64748b] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
          Loading updates...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {visibleAlerts.length === 0 ? (
              <div className="rounded-[20px] border border-[#111622]/[0.08] bg-white p-8 text-center text-[14px] text-[#475569] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#a3a9b8]">
                No warnings yet. Launch the 1-Click Demo on the Home page and
                test a fog delay to see how warnings appear here.
              </div>
            ) : (
              visibleAlerts.map((al) => {
                const j = journeyById.get(al.journey_id);
                const borderLeft =
                  al.new_risk === "SAFE"
                    ? "border-l-[#16a34a] dark:border-l-[#30a46c]"
                    : al.new_risk === "MISSED"
                    ? "border-l-[#dc2626] dark:border-l-[#e5484d]"
                    : "border-l-[#d97706] dark:border-l-[#e5942d]";

                return (
                  <article
                    key={al.alert_id}
                    className={`rounded-[22px] border border-[#111622]/[0.08] border-l-4 ${borderLeft} bg-white p-4 shadow-[0_4px_16px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] sm:p-6`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <RiskBadge status={al.new_risk} />
                        <span className="text-[16px] font-bold">
                          {j
                            ? `${j.leg1.from_station} → ${j.junction_code} → ${j.leg2.to_station}`
                            : `Change at ${al.junction_code}`}
                        </span>
                      </div>
                      <span className="text-[13px] text-[#64748b] tabular-nums dark:text-[#8b93a7]">
                        {formatIstDateTime(al.created_at)}
                      </span>
                    </div>

                    {j && (
                      <div className="mt-4 grid grid-cols-3 gap-3 rounded-[14px] bg-[#faf9f5] p-3.5 text-[13px] dark:bg-[#161a24]">
                        <div>
                          <div className="text-[11px] font-medium text-[#64748b] dark:text-[#8b93a7]">
                            Train 1 reaches {j.junction_code}
                          </div>
                          <div className="mt-0.5 font-mono font-bold tabular-nums">
                            {formatIstTime(j.risk.eta_1)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-[#64748b] dark:text-[#8b93a7]">
                            Train 2 leaves
                          </div>
                          <div className="mt-0.5 font-mono font-bold tabular-nums">
                            {formatIstTime(j.risk.effective_dep_2)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] font-medium text-[#b45309] dark:text-[#f5b963]">
                            Extra time left
                          </div>
                          <div className="mt-0.5 font-mono font-bold text-[#dc2626] tabular-nums dark:text-[#ff8787]">
                            {j.risk.net_buffer_minutes >= 0
                              ? `${j.risk.net_buffer_minutes} mins`
                              : `${Math.abs(j.risk.net_buffer_minutes)}m short`}
                          </div>
                        </div>
                      </div>
                    )}

                    <p className="mt-3.5 text-[14px] leading-[22px] text-[#334155] dark:text-[#eef0f5]">
                      {formatCalmMessage(al)}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#111622]/[0.08] pt-3.5 text-[13px] dark:border-[#eef0f5]/[0.08]">
                      <Link
                        href={`/journeys/${al.journey_id}`}
                        className="font-medium text-[#64748b] hover:text-[#111622] hover:underline dark:text-[#8b93a7] dark:hover:text-[#eef0f5]"
                      >
                        View trip details
                      </Link>
                      <Link
                        href={`/journeys/${al.journey_id}/alternatives`}
                        className={`inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-[13px] font-semibold transition-colors ${
                          al.new_risk === "MISSED"
                            ? "bg-[#b45309] text-white hover:bg-[#92400e]"
                            : "bg-[#fef3c7] text-[#b45309] hover:bg-[#fde68a] dark:bg-[#e5942d]/15 dark:text-[#f5b963]"
                        }`}
                      >
                        <span>See next trains</span>
                        <ArrowRight className="h-4 w-4" strokeWidth={2} />
                      </Link>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          <aside className="h-fit space-y-4 rounded-[22px] border border-[#111622]/[0.08] bg-white p-6 shadow-[0_4px_16px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-4">
            <div>
              <h2 className="text-[18px] font-bold">Email warnings</h2>
              <p className="mt-1 text-[13px] text-[#64748b] dark:text-[#8b93a7]">
                Turn email alerts on or off per trip.
              </p>
            </div>

            {journeys.length === 0 ? (
              <p className="text-[13px] text-[#64748b] dark:text-[#7a8296]">
                No saved trips yet.
              </p>
            ) : (
              <div className="space-y-3">
                {journeys.map((j) => {
                  const isOn =
                    j.monitoring_active &&
                    j.preferences.channels.includes("EMAIL");
                  return (
                    <div
                      key={j.journey_id}
                      className="flex items-center justify-between gap-3 rounded-[14px] border border-[#111622]/[0.08] bg-[#faf9f5] p-3.5 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-bold">
                          {j.leg1.from_station} → {j.junction_code} →{" "}
                          {j.leg2.to_station}
                        </div>
                        <div className="mt-0.5 truncate text-[12px] text-[#64748b] dark:text-[#8b93a7]">
                          {j.preferences.email || "No email added"}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={savingId === j.journey_id}
                        onClick={() => toggleEmailWarnings(j)}
                        className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-bold transition-colors ${
                          isOn
                            ? "border-[#16a34a]/30 bg-[#f0fdf4] text-[#15803d] dark:border-[#30a46c]/35 dark:bg-[#30a46c]/15 dark:text-[#5ad297]"
                            : "border-[#111622]/[0.12] bg-white text-[#64748b] dark:border-[#eef0f5]/[0.12] dark:bg-[#0b0d14] dark:text-[#8b93a7]"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isOn ? "bg-[#16a34a]" : "bg-[#94a3b8]"
                          }`}
                        />
                        <span>
                          {isOn ? "Email warnings: ON" : "Email warnings: OFF"}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
