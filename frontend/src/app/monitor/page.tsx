"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw, RotateCw, Trash2 } from "lucide-react";
import { RiskBadge } from "@/components/Badges";
import { deleteJourney, getMonitorStatus, refreshJourney } from "@/lib/api";
import type { MonitorStatusResponse } from "@/lib/types";

function formatTimeLeft(minutes: number) {
  if (minutes >= 15) return `+${minutes} mins extra`;
  if (minutes >= 0) return `${minutes} mins left`;
  return `${Math.abs(minutes)} mins short`;
}

function formatUpdated(ageMinutes: number, provenance: string) {
  const source = provenance.includes("SIMULATED") ? "Demo test" : "Live data";
  const when = ageMinutes <= 1 ? "Just now" : `${ageMinutes} mins ago`;
  return `${when} · ${source}`;
}

export default function MonitorDashboardPage() {
  const [status, setStatus] = useState<MonitorStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clearingDemos, setClearingDemos] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await getMonitorStatus("demo-user");
      setStatus(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load your saved trips"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  async function handleCheckNow(journeyId: string) {
    setBusyId(journeyId);
    setError(null);
    try {
      await refreshJourney(journeyId);
      await loadStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check right now");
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

  async function handleClearExtraDemos() {
    if (!status) return;
    const demoTrips = status.user_journeys.filter((j) => j.mode === "DEMO");
    if (demoTrips.length <= 1) return;
    setClearingDemos(true);
    setError(null);
    try {
      await Promise.all(
        demoTrips.slice(1).map((j) => deleteJourney(j.journey_id))
      );
      await loadStatus();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not remove extra demo trips"
      );
    } finally {
      setClearingDemos(false);
    }
  }

  const demoCount =
    status?.user_journeys.filter((j) => j.mode === "DEMO").length ?? 0;

  return (
    <div className="animate-ops-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] sm:text-[30px]">
            My Saved Trips
          </h1>
          <p className="mt-1.5 text-[15px] text-[#4b5565] dark:text-[#a3a9b8]">
            We check your trains every 5 minutes and show if you will catch
            your next train.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {demoCount > 1 && (
            <button
              type="button"
              onClick={handleClearExtraDemos}
              disabled={clearingDemos}
              className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#111827]/[0.10] bg-[#ffffff] px-3.5 text-[13px] font-medium text-[#dc2626] transition-colors duration-150 ease-ops hover:bg-[#dc2626]/10 disabled:opacity-50 dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c] dark:text-[#ff8787]"
            >
              <span>
                {clearingDemos
                  ? "Removing extra demos..."
                  : `Remove ${demoCount - 1} extra demo trips`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={loadStatus}
            className="inline-flex h-10 items-center gap-2 rounded-[10px] border border-[#111827]/[0.10] bg-[#ffffff] px-3.5 text-[13px] font-medium transition-colors duration-150 ease-ops hover:bg-[#eceff4] dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c] dark:hover:bg-[#1a1e28]"
          >
            <RefreshCw
              className="h-4 w-4 text-[#6b7487] dark:text-[#7a8296]"
              strokeWidth={1.6}
            />
            <span>Reload</span>
          </button>

          <Link
            href="/plan"
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#111827] px-4 text-[14px] font-medium text-[#ffffff] transition-colors hover:bg-[#1f2937] dark:bg-[#eef0f5] dark:text-[#0b0d14] dark:hover:bg-white"
          >
            <span>+ Add another trip</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-[8px] border border-[#dc2626]/30 bg-[#dc2626]/10 px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:text-[#e5484d]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center text-[14px] text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
          Loading your trips...
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-[#111827]/[0.08] bg-[#f5f7fa] text-[12px] font-medium text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24] dark:text-[#8b93a7]">
              <tr>
                <th className="px-6 py-3.5 font-medium">Route</th>
                <th className="px-6 py-3.5 font-medium">Status</th>
                <th className="px-6 py-3.5 font-medium">Time left</th>
                <th className="px-6 py-3.5 font-medium">Updated</th>
                <th className="px-6 py-3.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#111827]/[0.08] dark:divide-[#eef0f5]/[0.08]">
              {(status?.user_journeys || []).length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-10 text-center text-[#4b5565] dark:text-[#a3a9b8]"
                  >
                    You don&apos;t have any saved trips yet.{" "}
                    <Link
                      href="/plan"
                      className="font-medium text-[#b45309] hover:underline dark:text-[#e5942d]"
                    >
                      Plan a trip
                    </Link>{" "}
                    or try the 1-Click Demo on the Home page.
                  </td>
                </tr>
              ) : (
                status!.user_journeys.map((j) => {
                  const timeLeftColor =
                    j.risk.risk_status === "SAFE"
                      ? "text-[#15803d] dark:text-[#5ad297]"
                      : j.risk.risk_status === "MISSED"
                      ? "text-[#dc2626] dark:text-[#ff8787]"
                      : "text-[#b45309] dark:text-[#f5b963]";

                  return (
                    <tr
                      key={j.journey_id}
                      className="transition-colors duration-150 ease-ops hover:bg-[#f5f7fa]/70 dark:hover:bg-[#161a24]"
                    >
                      <td className="px-6 py-4">
                        <Link
                          href={`/journeys/${j.journey_id}`}
                          className="font-medium text-[#111827] hover:text-[#b45309] hover:underline dark:text-[#eef0f5] dark:hover:text-[#e5942d]"
                        >
                          {j.leg1.from_station} → {j.junction_code} →{" "}
                          {j.leg2.to_station}
                        </Link>
                        <div className="mt-0.5 text-[12px] text-[#6b7487] tabular-nums dark:text-[#8b93a7]">
                          Train {j.leg1.train_no} → Train {j.leg2.train_no} ·{" "}
                          {j.travel_date}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <RiskBadge status={j.risk.risk_status} />
                      </td>
                      <td
                        className={`px-6 py-4 font-mono text-[14px] font-medium tabular-nums ${timeLeftColor}`}
                      >
                        {formatTimeLeft(j.risk.net_buffer_minutes)}
                      </td>
                      <td className="px-6 py-4 text-[13px] text-[#4b5565] dark:text-[#a3a9b8]">
                        {formatUpdated(
                          j.telemetry.data_age_minutes,
                          j.telemetry.provenance
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === j.journey_id}
                            onClick={() => handleCheckNow(j.journey_id)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] px-3 text-[13px] font-medium hover:bg-[#eceff4] disabled:opacity-50 dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:hover:bg-[#232936]"
                          >
                            <RotateCw
                              className={`h-3.5 w-3.5 ${
                                busyId === j.journey_id ? "animate-spin" : ""
                              }`}
                              strokeWidth={1.7}
                            />
                            <span>Check now</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === j.journey_id}
                            onClick={() => handleDelete(j.journey_id)}
                            aria-label={`Delete trip ${j.journey_id}`}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#111827]/[0.10] text-[#6b7487] hover:bg-[#dc2626]/10 hover:text-[#dc2626] dark:border-[#eef0f5]/[0.10] dark:text-[#8b93a7] dark:hover:text-[#e5484d]"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.6} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
