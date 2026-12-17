"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCircle2, Lock, Mail } from "lucide-react";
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
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Alerts Center & Dedup Ledger
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Deduplicated alert dispatches (upward escalation, &ge;20m jump with 30m
          cooldown, +22m recovery hysteresis) and inline notification controls.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center font-mono text-sm dark:border-slate-800 dark:bg-[#0D1320]">
          Loading alerts...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {alerts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0D1320]">
                No alerts triggered yet. Launch the GNT → BZA → SC Demo and
                simulate a delay escalation to inspect deduplicated alerts.
              </div>
            ) : (
              alerts.map((al) => (
                <article
                  key={al.alert_id}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1320]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Bell className="h-4 w-4 text-cyan-500" />
                      <RiskBadge status={al.new_risk} />
                      <span className="font-mono text-xs text-slate-500">
                        from {al.previous_risk} · {al.junction_code}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">
                      {formatIstDateTime(al.created_at)}
                    </span>
                  </div>

                  <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {al.briefing}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2.5 font-mono text-[11px] text-slate-500 dark:border-slate-800">
                    <span className="inline-flex items-center gap-1">
                      <Lock className="h-3 w-3 text-emerald-500" />
                      Dedup key: {al.dedup_key} ({al.trigger_reason})
                    </span>
                    <Link
                      href={`/journeys/${al.journey_id}`}
                      className="text-cyan-600 hover:underline dark:text-cyan-400"
                    >
                      Open Journey →
                    </Link>
                  </div>
                </article>
              ))
            )}
          </div>

          <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320]">
            <h2 className="flex items-center gap-2 font-display text-base font-semibold">
              <Mail className="h-4 w-4 text-cyan-500" />
              Inline Journey Preferences
            </h2>
            {journeys.length === 0 ? (
              <p className="text-xs text-slate-500">No monitored journeys yet.</p>
            ) : (
              <div className="space-y-3">
                {journeys.map((j) => (
                  <div
                    key={j.journey_id}
                    className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold">
                        {j.leg1.from_station}→{j.junction_code}→
                        {j.leg2.to_station}
                      </span>
                      <button
                        type="button"
                        disabled={savingId === j.journey_id}
                        onClick={() => toggleMonitoring(j)}
                        className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          j.monitoring_active
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {j.monitoring_active ? "POLLING ON" : "PAUSED"}
                      </button>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-slate-500">
                      <CheckCircle2 className="h-3 w-3 text-cyan-500" />
                      <span>
                        {j.preferences.email || "No email"} ·{" "}
                        {j.preferences.channels.join(", ")}
                      </span>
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
