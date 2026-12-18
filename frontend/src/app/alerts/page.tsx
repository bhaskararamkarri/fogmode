"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { RiskBadge } from "@/components/Badges";
import {
  formatIstDateTime,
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
      ? " Cancel Train 2 at least 4 hours before it leaves to save your ticket fare, or check next trains below."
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

  const seenAlertKeys = new Set<string>();
  const visibleAlerts = alerts.filter((al) => {
    const key = `${al.journey_id}-${al.new_risk}-${al.junction_code}`;
    if (seenAlertKeys.has(key)) return false;
    seenAlertKeys.add(key);
    return true;
  });

  const journeyRouteById = new Map<string, string>();
  journeys.forEach((j) => {
    journeyRouteById.set(
      j.journey_id,
      `${j.leg1.from_station} → ${j.junction_code} → ${j.leg2.to_station}`
    );
  });

  return (
    <div className="animate-ops-enter space-y-6">
      <div>
        <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] sm:text-[30px]">
          Warnings &amp; Updates
        </h1>
        <p className="mt-1.5 text-[15px] text-[#4b5565] dark:text-[#a3a9b8]">
          Early heads-up messages when a train delay puts your connection at
          risk.
        </p>
      </div>

      {loading ? (
        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center text-[14px] text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
          Loading updates...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {visibleAlerts.length === 0 ? (
              <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center text-[14px] text-[#4b5565] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#a3a9b8]">
                No warnings yet. Launch the 1-Click Demo on the Home page and
                test a fog delay to see how warnings appear here.
              </div>
            ) : (
              visibleAlerts.map((al) => (
                <article
                  key={al.alert_id}
                  className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <RiskBadge status={al.new_risk} />
                      <span className="text-[14px] font-medium">
                        {journeyRouteById.get(al.journey_id) ||
                          `Change at ${al.junction_code}`}
                      </span>
                    </div>
                    <span className="text-[13px] text-[#6b7487] tabular-nums dark:text-[#8b93a7]">
                      {formatIstDateTime(al.created_at)}
                    </span>
                  </div>

                  <p className="mt-3 text-[15px] leading-[24px] text-[#111827] dark:text-[#eef0f5]">
                    {formatCalmMessage(al)}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#111827]/[0.08] pt-3.5 text-[13px] dark:border-[#eef0f5]/[0.08]">
                    <Link
                      href={`/journeys/${al.journey_id}`}
                      className="text-[#6b7487] hover:text-[#111827] hover:underline dark:text-[#8b93a7] dark:hover:text-[#eef0f5]"
                    >
                      View trip details
                    </Link>
                    <Link
                      href={`/journeys/${al.journey_id}/alternatives`}
                      className="inline-flex items-center gap-1.5 font-medium text-[#b45309] hover:underline dark:text-[#e5942d]"
                    >
                      <span>See next trains</span>
                      <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
                    </Link>
                  </div>
                </article>
              ))
            )}
          </div>

          <aside className="h-fit space-y-4 rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-4">
            <div>
              <h2 className="text-[17px] font-medium">Email warnings</h2>
              <p className="mt-1 text-[13px] text-[#6b7487] dark:text-[#8b93a7]">
                Choose which trips send you email alerts.
              </p>
            </div>

            {journeys.length === 0 ? (
              <p className="text-[13px] text-[#6b7487] dark:text-[#7a8296]">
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
                      className="flex items-center justify-between gap-3 rounded-[12px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-3.5 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[14px] font-medium">
                          {j.leg1.from_station} → {j.junction_code} →{" "}
                          {j.leg2.to_station}
                        </div>
                        <div className="mt-0.5 truncate text-[12px] text-[#6b7487] dark:text-[#8b93a7]">
                          {j.preferences.email || "No email added"}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={savingId === j.journey_id}
                        onClick={() => toggleEmailWarnings(j)}
                        className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors duration-150 ease-ops ${
                          isOn
                            ? "border-[#16a34a]/35 bg-[#16a34a]/10 text-[#15803d] dark:border-[#30a46c]/35 dark:bg-[#30a46c]/15 dark:text-[#5ad297]"
                            : "border-[#111827]/[0.12] bg-[#eceff4] text-[#6b7487] dark:border-[#eef0f5]/[0.12] dark:bg-[#0b0d14] dark:text-[#8b93a7]"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isOn ? "bg-[#30a46c]" : "bg-[#7a8296]"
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
