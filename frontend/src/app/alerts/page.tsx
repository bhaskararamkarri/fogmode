"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Lock } from "lucide-react";
import { RiskBadge } from "@/components/Badges";
import {
  formatIstDateTime,
  listAlerts,
  listJourneys,
  patchJourneyPreferences,
} from "@/lib/api";
import type { AlertRecord, JourneyRecord } from "@/lib/types";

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

  async function toggleMonitoring(j: JourneyRecord) {
    setSavingId(j.journey_id);
    try {
      const updated = await patchJourneyPreferences(j.journey_id, {
        monitoring_active: !j.monitoring_active,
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

  return (
    <div className="animate-ops-enter space-y-6">
      <div>
        <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">
          Alerts center
        </h1>
        <p className="mt-2 text-[14px] text-[#4b5565] dark:text-[#a3a9b8]">
          Deduplicated alert ledger (upward escalation, 20m delay jump with 30m
          cooldown, +22m recovery hysteresis)
        </p>
      </div>

      {loading ? (
        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center font-mono text-[13px] text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
          Loading alerts
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {alerts.length === 0 ? (
              <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center text-[14px] text-[#4b5565] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#a3a9b8]">
                No alerts dispatched yet. Launch the GNT → BZA → SC demo and
                simulate a delay escalation to inspect deduplicated alerts.
              </div>
            ) : (
              alerts.map((al) => (
                <article
                  key={al.alert_id}
                  className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <RiskBadge status={al.new_risk} />
                      <span className="font-mono text-[12px] text-[#6b7487] dark:text-[#7a8296]">
                        from {al.previous_risk} · {al.junction_code}
                      </span>
                    </div>
                    <span className="font-mono text-[12px] text-[#6b7487] tabular-nums dark:text-[#7a8296]">
                      {formatIstDateTime(al.created_at)}
                    </span>
                  </div>

                  <p className="mt-3 text-[14px] leading-[22px] text-[#111827] dark:text-[#eef0f5]">
                    {al.briefing}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#111827]/[0.08] pt-3 font-mono text-[12px] text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:text-[#7a8296]">
                    <span className="inline-flex items-center gap-2">
                      <Lock className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>
                        Dedup key: {al.dedup_key} ({al.trigger_reason})
                      </span>
                    </span>
                    <Link
                      href={`/journeys/${al.journey_id}`}
                      className="inline-flex items-center gap-1.5 text-[#b45309] hover:underline dark:text-[#e5942d]"
                    >
                      <span>Open journey</span>
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </Link>
                  </div>
                </article>
              ))
            )}
          </div>

          <aside className="space-y-4 rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-4">
            <h2 className="text-[18px] font-medium">Journey preferences</h2>
            {journeys.length === 0 ? (
              <p className="text-[13px] text-[#6b7487] dark:text-[#7a8296]">
                No monitored journeys yet
              </p>
            ) : (
              <div className="space-y-3">
                {journeys.map((j) => (
                  <div
                    key={j.journey_id}
                    className="rounded-[10px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-3 text-[13px] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-medium">
                        {j.leg1.from_station} → {j.junction_code} →{" "}
                        {j.leg2.to_station}
                      </span>
                      <button
                        type="button"
                        disabled={savingId === j.journey_id}
                        onClick={() => toggleMonitoring(j)}
                        className={`h-7 rounded-[6px] border px-2.5 font-mono text-[12px] font-medium transition-colors duration-150 ease-ops ${
                          j.monitoring_active
                            ? "border-[#16a34a]/30 bg-[#16a34a]/10 text-[#15803d] dark:border-[#4cc38a]/30 dark:bg-[#4cc38a]/10 dark:text-[#4cc38a]"
                            : "border-[#111827]/[0.10] text-[#6b7487] dark:border-[#eef0f5]/[0.10] dark:text-[#7a8296]"
                        }`}
                      >
                        {j.monitoring_active ? "Polling on" : "Paused"}
                      </button>
                    </div>
                    <div className="mt-2 font-mono text-[12px] text-[#6b7487] dark:text-[#7a8296]">
                      {j.preferences.email || "No email"} ·{" "}
                      {j.preferences.channels.join(", ")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
