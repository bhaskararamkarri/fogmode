"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Clock,
  RefreshCw,
  RotateCw,
  TrainFront,
  Trash2,
} from "lucide-react";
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

  const journeys = status?.user_journeys || [];
  const demoCount = journeys.filter((j) => j.mode === "DEMO").length;
  const attentionCount = journeys.filter(
    (j) => j.risk.risk_status !== "SAFE"
  ).length;

  return (
    <div className="animate-ops-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[32px]">
            My Saved Trips
          </h1>
          <p className="mt-1 text-[15px] text-[#475569] dark:text-[#a3a9b8]">
            We watch your trains every 5 minutes and highlight when a connection
            gets tight.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {demoCount > 1 && (
            <button
              type="button"
              onClick={handleClearExtraDemos}
              disabled={clearingDemos}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#dc2626]/25 bg-[#fef2f2] px-4 text-[13px] font-semibold text-[#dc2626] transition-colors hover:bg-[#fee2e2] disabled:opacity-50 dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#ff8787]"
            >
              <span>
                {clearingDemos
                  ? "Removing..."
                  : `Remove ${demoCount - 1} extra demo ${
                      demoCount - 1 === 1 ? "trip" : "trips"
                    }`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={loadStatus}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#111622]/[0.12] bg-white px-4 text-[13px] font-semibold text-[#334155] transition-colors hover:bg-[#faf9f5] dark:border-[#eef0f5]/[0.12] dark:bg-[#11141c] dark:text-[#eef0f5]"
          >
            <RefreshCw className="h-4 w-4" strokeWidth={1.8} />
            <span>Reload</span>
          </button>

          <Link
            href="/plan"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#b45309] px-5 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-[#92400e]"
          >
            <span>+ Add another trip</span>
          </Link>
        </div>
      </div>

      {/* Plain 3-Card Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="flex items-center gap-3.5 rounded-[18px] border border-[#111622]/[0.08] bg-white p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#f1f5f9] text-[#111622] dark:bg-[#1a1e28] dark:text-[#eef0f5]">
            <TrainFront className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div>
            <div className="text-[12px] font-medium text-[#64748b] dark:text-[#8b93a7]">
              Trips watched
            </div>
            <div className="text-[20px] font-bold tabular-nums">
              {journeys.length} {journeys.length === 1 ? "trip" : "trips"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-[18px] border border-[#dc2626]/20 bg-[#fef2f2]/70 p-4 dark:border-[#e5484d]/25 dark:bg-[#e5484d]/10">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#fee2e2] text-[#dc2626] dark:bg-[#e5484d]/20 dark:text-[#ff8787]">
            <AlertCircle className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div>
            <div className="text-[12px] font-medium text-[#991b1b] dark:text-[#fca5a5]">
              Needs action now
            </div>
            <div className="text-[20px] font-bold text-[#dc2626] tabular-nums dark:text-[#ff8787]">
              {attentionCount} {attentionCount === 1 ? "trip" : "trips"}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-[18px] border border-[#16a34a]/20 bg-[#f0fdf4]/70 p-4 dark:border-[#30a46c]/25 dark:bg-[#30a46c]/10">
          <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#dcfce7] text-[#15803d] dark:bg-[#30a46c]/20 dark:text-[#5ad297]">
            <Clock className="h-5 w-5" strokeWidth={1.8} />
          </div>
          <div>
            <div className="text-[12px] font-medium text-[#166534] dark:text-[#86efac]">
              Auto-check speed
            </div>
            <div className="text-[20px] font-bold text-[#15803d] dark:text-[#5ad297]">
              Every 5 mins
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-[12px] border border-[#dc2626]/30 bg-[#fef2f2] px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#ff8787]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[20px] border border-[#111622]/[0.08] bg-white p-8 text-center text-[14px] text-[#64748b] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
          Loading your trips...
        </div>
      ) : journeys.length === 0 ? (
        <div className="rounded-[20px] border border-[#111622]/[0.08] bg-white p-10 text-center text-[14px] text-[#475569] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#a3a9b8]">
          You don&apos;t have any saved trips yet.{" "}
          <Link
            href="/plan"
            className="font-semibold text-[#b45309] hover:underline dark:text-[#f59e0b]"
          >
            Plan a trip
          </Link>{" "}
          or try the 1-Click Demo on the Home page.
        </div>
      ) : (
        <div className="space-y-3.5">
          {journeys.map((j) => {
            const borderAccent =
              j.risk.risk_status === "SAFE"
                ? "border-l-[#16a34a] dark:border-l-[#30a46c]"
                : j.risk.risk_status === "MISSED"
                ? "border-l-[#dc2626] dark:border-l-[#e5484d]"
                : "border-l-[#d97706] dark:border-l-[#e5942d]";

            const timeLeftColor =
              j.risk.risk_status === "SAFE"
                ? "text-[#15803d] dark:text-[#5ad297]"
                : j.risk.risk_status === "MISSED"
                ? "text-[#dc2626] dark:text-[#ff8787]"
                : "text-[#b45309] dark:text-[#f5b963]";

            return (
              <div
                key={j.journey_id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-[#111622]/[0.08] border-l-4 ${borderAccent} bg-white p-5 shadow-[0_2px_12px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]`}
              >
                <div className="min-w-0 w-full flex-1 sm:min-w-[260px] sm:w-auto">
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      href={`/journeys/${j.journey_id}`}
                      className="text-[17px] font-bold text-[#111622] hover:text-[#b45309] hover:underline dark:text-[#eef0f5] dark:hover:text-[#f59e0b]"
                    >
                      {j.leg1.from_station} → {j.junction_code} →{" "}
                      {j.leg2.to_station}
                    </Link>
                    <RiskBadge status={j.risk.risk_status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[13px] text-[#475569] dark:text-[#a3a9b8]">
                    <span className="font-medium">
                      Train {j.leg1.train_no} → Train {j.leg2.train_no}
                    </span>
                    <span>·</span>
                    <span>{j.travel_date}</span>
                    <span>·</span>
                    <span className="text-[#64748b] dark:text-[#8b93a7]">
                      Updated{" "}
                      {formatUpdated(
                        j.telemetry.data_age_minutes,
                        j.telemetry.provenance
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="mr-2 text-right">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#64748b] dark:text-[#8b93a7]">
                      Time left
                    </div>
                    <div
                      className={`font-mono text-[18px] font-bold tabular-nums ${timeLeftColor}`}
                    >
                      {formatTimeLeft(j.risk.net_buffer_minutes)}
                    </div>
                  </div>

                  {j.risk.risk_status !== "SAFE" && (
                    <Link
                      href={`/journeys/${j.journey_id}/alternatives`}
                      className="inline-flex h-10 items-center rounded-full bg-[#fef3c7] px-4 text-[13px] font-semibold text-[#b45309] transition-colors hover:bg-[#fde68a] dark:bg-[#e5942d]/15 dark:text-[#f5b963]"
                    >
                      See next trains
                    </Link>
                  )}

                  <button
                    type="button"
                    disabled={busyId === j.journey_id}
                    onClick={() => handleCheckNow(j.journey_id)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#111622]/[0.12] bg-white px-4 text-[13px] font-semibold transition-colors hover:bg-[#faf9f5] disabled:opacity-50 dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28] dark:hover:bg-[#232936]"
                  >
                    <RotateCw
                      className={`h-3.5 w-3.5 ${
                        busyId === j.journey_id ? "animate-spin" : ""
                      }`}
                      strokeWidth={1.8}
                    />
                    <span>Check now</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === j.journey_id}
                    onClick={() => handleDelete(j.journey_id)}
                    aria-label={`Delete trip ${j.journey_id}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#111622]/[0.12] text-[#64748b] transition-colors hover:border-[#dc2626]/30 hover:bg-[#fef2f2] hover:text-[#dc2626] dark:border-[#eef0f5]/[0.12] dark:text-[#8b93a7] dark:hover:text-[#ff8787]"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.8} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
