"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Activity, Clock, RefreshCw, Trash2 } from "lucide-react";
import {
  FreshnessBadge,
  ProvenanceBadge,
  RiskBadge,
} from "@/components/Badges";
import {
  deleteJourney,
  formatIstDateTime,
  getMonitorStatus,
  refreshJourney,
} from "@/lib/api";
import type { MonitorStatusResponse } from "@/lib/types";

export default function MonitorDashboardPage() {
  const [status, setStatus] = useState<MonitorStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await getMonitorStatus("demo-user");
      setStatus(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch fleet status");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  async function handleRefresh(journeyId: string) {
    setBusyId(journeyId);
    setError(null);
    try {
      await refreshJourney(journeyId);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(journeyId: string) {
    setBusyId(journeyId);
    try {
      await deleteJourney(journeyId);
      await loadStatus();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Autonomous Fleet Monitor
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Active journeys indexed in sparse DynamoDB{" "}
            <code className="font-mono text-xs">ActivePollingIndex</code> (GSI1)
            for 5-minute EventBridge Scheduler sweeps.
          </p>
        </div>

        <button
          type="button"
          onClick={loadStatus}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Reload Fleet
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1320]">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase text-slate-500">
            <Clock className="h-3.5 w-3.5 text-cyan-500" />
            Last EventBridge Sweep
          </div>
          <div className="mt-1.5 font-mono text-sm font-bold">
            {status?.last_sweep?.last_sweep_at_ist
              ? formatIstDateTime(status.last_sweep.last_sweep_at_ist)
              : "Awaiting 5-min EventBridge sweep"}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1320]">
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase text-slate-500">
            <Activity className="h-3.5 w-3.5 text-emerald-500" />
            Active Polling Count (GSI1)
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
            {status?.active_polling_count ?? 0}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1320]">
          <div className="font-mono text-[11px] uppercase text-slate-500">
            Tracked User Journeys
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold tabular-nums">
            {status?.user_journeys.length ?? 0}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center font-mono text-sm dark:border-slate-800 dark:bg-[#0D1320]">
          Loading fleet telemetry...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D1320]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 font-mono text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/70">
              <tr>
                <th className="px-4 py-3">Corridor</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Provenance</th>
                <th className="px-4 py-3">Freshness</th>
                <th className="px-4 py-3">Net Buffer</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {(status?.user_journeys || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    No journeys tracked yet.{" "}
                    <Link
                      href="/plan"
                      className="text-cyan-600 hover:underline dark:text-cyan-400"
                    >
                      Plan a journey
                    </Link>{" "}
                    or launch the GNT → BZA → SC Fog Demo.
                  </td>
                </tr>
              ) : (
                status!.user_journeys.map((j) => (
                  <tr key={j.journey_id}>
                    <td className="px-4 py-3">
                      <Link
                        href={`/journeys/${j.journey_id}`}
                        className="font-mono font-semibold text-cyan-600 hover:underline dark:text-cyan-400"
                      >
                        {j.leg1.from_station} → {j.junction_code} →{" "}
                        {j.leg2.to_station}
                      </Link>
                      <div className="text-[11px] text-slate-500">
                        {j.leg1.train_no} / {j.leg2.train_no} · {j.travel_date}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <RiskBadge status={j.risk.risk_status} />
                    </td>
                    <td className="px-4 py-3">
                      <ProvenanceBadge provenance={j.telemetry.provenance} />
                    </td>
                    <td className="px-4 py-3">
                      <FreshnessBadge
                        tier={j.risk.freshness_tier}
                        ageMinutes={j.telemetry.data_age_minutes}
                      />
                    </td>
                    <td className="px-4 py-3 font-mono font-bold tabular-nums">
                      {j.risk.net_buffer_minutes >= 0 ? "+" : ""}
                      {j.risk.net_buffer_minutes}m
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === j.journey_id}
                          onClick={() => handleRefresh(j.journey_id)}
                          className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        >
                          Refresh
                        </button>
                        <button
                          type="button"
                          disabled={busyId === j.journey_id}
                          onClick={() => handleDelete(j.journey_id)}
                          aria-label={`Delete ${j.journey_id}`}
                          className="rounded border border-rose-500/40 p-1 text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
