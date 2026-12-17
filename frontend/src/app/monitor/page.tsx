"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Trash2 } from "lucide-react";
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
      setError(
        err instanceof Error ? err.message : "Failed to fetch fleet status"
      );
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
    <div className="animate-ops-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">
            Fleet monitor
          </h1>
          <p className="mt-2 text-[14px] text-[#4b5565] dark:text-[#a3a9b8]">
            Active journeys in sparse DynamoDB{" "}
            <code className="font-mono text-[13px]">ActivePollingIndex</code>{" "}
            checked every 5 minutes
          </p>
        </div>

        <button
          type="button"
          onClick={loadStatus}
          className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#111827]/[0.10] bg-[#ffffff] px-3 text-[13px] font-medium transition-colors duration-150 ease-ops hover:bg-[#eceff4] dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c] dark:hover:bg-[#1a1e28]"
        >
          <RefreshCw
            className="h-4 w-4 text-[#6b7487] dark:text-[#7a8296]"
            strokeWidth={1.5}
          />
          <span>Reload fleet</span>
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#ffffff] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
            Last EventBridge sweep
          </div>
          <div className="mt-2 font-mono text-[16px] font-medium tabular-nums">
            {status?.last_sweep?.last_sweep_at_ist
              ? formatIstDateTime(status.last_sweep.last_sweep_at_ist)
              : "Awaiting 5m sweep"}
          </div>
        </div>

        <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#ffffff] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
            Active polling count (GSI1)
          </div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none tabular-nums">
            {status?.active_polling_count ?? 0}
          </div>
        </div>

        <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#ffffff] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
            Tracked user journeys
          </div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none tabular-nums">
            {status?.user_journeys.length ?? 0}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-[8px] border border-[#dc2626]/30 bg-[#dc2626]/10 px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:text-[#e5484d]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center font-mono text-[13px] text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
          Loading fleet telemetry
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-[#111827]/[0.08] bg-[#f5f7fa] text-[12px] font-medium text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] dark:text-[#7a8296]">
              <tr>
                <th className="px-4 py-3 font-medium">Corridor</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Provenance</th>
                <th className="px-4 py-3 font-medium">Freshness</th>
                <th className="px-4 py-3 text-right font-medium">Net buffer</th>
                <th className="px-4 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111827]/[0.08] dark:divide-[#eef0f5]/[0.08]">
              {(status?.user_journeys || []).length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-[#4b5565] dark:text-[#a3a9b8]"
                  >
                    No journeys tracked yet.{" "}
                    <Link
                      href="/plan"
                      className="text-[#b45309] hover:underline dark:text-[#e5942d]"
                    >
                      Plan a journey
                    </Link>{" "}
                    or launch the GNT → BZA → SC demo.
                  </td>
                </tr>
              ) : (
                status!.user_journeys.map((j) => (
                  <tr
                    key={j.journey_id}
                    className="transition-colors duration-150 ease-ops hover:bg-[#f5f7fa] dark:hover:bg-[#1a1e28]/60"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/journeys/${j.journey_id}`}
                        className="font-mono font-medium text-[#b45309] hover:underline dark:text-[#e5942d]"
                      >
                        {j.leg1.from_station} → {j.junction_code} →{" "}
                        {j.leg2.to_station}
                      </Link>
                      <div className="mt-0.5 font-mono text-[12px] text-[#6b7487] tabular-nums dark:text-[#7a8296]">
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
                    <td className="px-4 py-3 text-right font-mono font-medium tabular-nums">
                      {j.risk.net_buffer_minutes >= 0 ? "+" : ""}
                      {j.risk.net_buffer_minutes}m
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === j.journey_id}
                          onClick={() => handleRefresh(j.journey_id)}
                          className="h-8 rounded-[6px] border border-[#111827]/[0.10] px-2.5 text-[12px] font-medium hover:bg-[#eceff4] disabled:opacity-50 dark:border-[#eef0f5]/[0.10] dark:hover:bg-[#1a1e28]"
                        >
                          Refresh
                        </button>
                        <button
                          type="button"
                          disabled={busyId === j.journey_id}
                          onClick={() => handleDelete(j.journey_id)}
                          aria-label={`Delete ${j.journey_id}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#111827]/[0.10] text-[#dc2626] hover:bg-[#dc2626]/10 dark:border-[#eef0f5]/[0.10] dark:text-[#e5484d]"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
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
