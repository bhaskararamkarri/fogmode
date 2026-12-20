"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudFog,
  RefreshCw,
  Share2,
  SlidersHorizontal,
  WifiOff,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  FreshnessBadge,
  ProvenanceBadge,
  RiskBadge,
} from "@/components/Badges";
import { MobileBottomSheet } from "@/components/MobileBottomSheet";
import { RouteMark } from "@/components/RouteMark";
import {
  formatIstDateTime,
  formatIstTime,
  getJourney,
  refreshJourney,
} from "@/lib/api";
import {
  formatCountdown,
  loadTripSnapshot,
  saveTripSnapshot,
  shareTripSummary,
} from "@/lib/mobile";
import type { JourneyRecord } from "@/lib/types";
import { useJourneyId } from "@/lib/useJourneyId";

function computeRefundClock(journey: JourneyRecord) {
  const schedDep2 = new Date(journey.leg2.sched_dep_ist);
  const eta1 = new Date(journey.risk.eta_1);

  if (journey.linked_pnr) {
    const tdrDeadline = new Date(eta1.getTime() + 3 * 3600 * 1000);
    return {
      title: "Same ticket · 3-hour refund window",
      deadlineLabel: "Ask for refund before",
      deadlineIso: tdrDeadline.toISOString(),
      guidance:
        "Because both trains are on one ticket, you can ask IRCTC for a full refund within 3 hours after Train 1 arrives.",
    };
  }
  const cancelCutoff = new Date(schedDep2.getTime() - 4 * 3600 * 1000);
  return {
    title: "Separate tickets · 4-hour cancel rule",
    deadlineLabel: "Cancel before",
    deadlineIso: cancelCutoff.toISOString(),
    guidance:
      "Cancel at least 4 hours before Train 2 departs to avoid losing 100% of your fare.",
  };
}

function formatFriendlyStatus(status: string): string {
  switch (status) {
    case "ON_TIME":
      return "On time";
    case "DELAYED":
      return "Running late";
    case "CANCELLED":
      return "Cancelled";
    case "SHORT_TERMINATED":
      return "Stops early";
    default:
      return status;
  }
}

export function JourneyDashboardClient() {
  const journeyId = useJourneyId();

  const [journey, setJourney] = useState<JourneyRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [simDelay, setSimDelay] = useState(0);
  const [simAge, setSimAge] = useState(4);
  const [simStatus, setSimStatus] = useState("ON_TIME");
  const [simVis, setSimVis] = useState(1200);
  const [simSheetOpen, setSimSheetOpen] = useState(false);
  const [offlineSavedAt, setOfflineSavedAt] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    setMounted(true);
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const loadJourney = useCallback(async () => {
    if (!journeyId) return;
    try {
      const data = await getJourney(journeyId);
      setJourney(data);
      saveTripSnapshot(data);
      setOfflineSavedAt(null);
      if (data.demo_overrides) {
        setSimDelay(data.demo_overrides.delay_1_minutes);
        setSimAge(data.demo_overrides.data_age_minutes);
        setSimStatus(data.demo_overrides.leg1_status);
        setSimVis(data.demo_overrides.visibility_meters ?? 1200);
      }
      setError(null);
    } catch (err) {
      const cached = loadTripSnapshot(journeyId);
      if (cached) {
        setJourney(cached.journey);
        setOfflineSavedAt(cached.savedAtIso);
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : "Could not load this trip");
      }
    } finally {
      setLoading(false);
    }
  }, [journeyId]);

  useEffect(() => {
    loadJourney();
  }, [loadJourney]);

  async function handleShare() {
    if (!journey) return;
    const result = await shareTripSummary(journey);
    if (result === "copied") {
      setShareNote("Copied!");
      setTimeout(() => setShareNote(null), 2000);
    }
  }

  async function handleRefresh(overrides?: {
    delay_1_minutes: number;
    data_age_minutes: number;
    leg1_status: string;
    visibility_meters: number;
  }) {
    if (!journey) return;
    setRefreshing(true);
    setError(null);
    try {
      const updated = await refreshJourney(journey.journey_id, overrides);
      setJourney(updated);
      saveTripSnapshot(updated);
      setOfflineSavedAt(null);
      if (overrides) {
        setSimDelay(overrides.delay_1_minutes);
        setSimAge(overrides.data_age_minutes);
        setSimStatus(overrides.leg1_status);
        setSimVis(overrides.visibility_meters);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not check right now"
      );
    } finally {
      setRefreshing(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-[20px] border border-[#111622]/[0.08] bg-white p-8 text-center text-[14px] text-[#64748b] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
        Loading your trip...
      </div>
    );
  }

  if (!journey) {
    return (
      <div className="rounded-[20px] border border-[#dc2626]/30 bg-[#fef2f2] p-6 text-[14px] text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#ff8787]">
        {error || "Trip not found."}
      </div>
    );
  }

  const { risk, telemetry, leg1, leg2, weather } = journey;
  const refundClock = computeRefundClock(journey);
  const countdown = formatCountdown(refundClock.deadlineIso, nowMs);

  const isSafe = risk.risk_status === "SAFE";
  const isMissed = risk.risk_status === "MISSED";

  const netFill = isSafe ? "#15803d" : isMissed ? "#dc2626" : "#b45309";
  const highlightCardStyle = isSafe
    ? "border-[#16a34a]/30 bg-[#f0fdf4] dark:border-[#30a46c]/30 dark:bg-[#30a46c]/10"
    : isMissed
    ? "border-[#dc2626]/30 bg-[#fef2f2] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10"
    : "border-[#d97706]/35 bg-[#fffbeb] dark:border-[#e5942d]/30 dark:bg-[#e5942d]/10";

  const highlightLabelColor = isSafe
    ? "text-[#166534] dark:text-[#86efac]"
    : isMissed
    ? "text-[#991b1b] dark:text-[#fca5a5]"
    : "text-[#92400e] dark:text-[#f5b963]";

  const highlightValueColor = isSafe
    ? "text-[#15803d] dark:text-[#5ad297]"
    : isMissed
    ? "text-[#dc2626] dark:text-[#ff8787]"
    : "text-[#b45309] dark:text-[#f5b963]";

  const neededTotal =
    risk.effective_mtt_minutes + risk.freshness_penalty_minutes;
  const maxGauge = Math.max(45, risk.raw_transfer_minutes, neededTotal, 1);
  const gapPct = Math.max(
    0,
    Math.min(100, Math.round((risk.raw_transfer_minutes / maxGauge) * 100))
  );
  const walkPct = Math.min(
    100,
    Math.round((risk.effective_mtt_minutes / maxGauge) * 100)
  );
  const lagPct = Math.min(
    100 - walkPct,
    Math.round((risk.freshness_penalty_minutes / maxGauge) * 100)
  );

  const chartData = [
    {
      name: "Gap between trains",
      value: risk.raw_transfer_minutes,
      fill: "#334155",
    },
    {
      name: "Station walking",
      value: -risk.effective_mtt_minutes,
      fill: "#d97706",
    },
    {
      name: "Slow-update buffer",
      value: -risk.freshness_penalty_minutes,
      fill: "#f59e0b",
    },
    { name: "Extra time left", value: risk.net_buffer_minutes, fill: netFill },
  ];

  const timeLeftLabel =
    risk.net_buffer_minutes >= 15
      ? `+${risk.net_buffer_minutes} mins`
      : `${risk.net_buffer_minutes} mins`;

  return (
    <div className="animate-ops-enter space-y-5 pb-16 md:space-y-6 md:pb-0">
      {offlineSavedAt && (
        <div className="flex items-center gap-2.5 rounded-[14px] border border-[#d97706]/30 bg-[#fffbeb] px-4 py-2.5 text-[12px] font-medium text-[#92400e] dark:border-[#e5942d]/35 dark:bg-[#e5942d]/10 dark:text-[#fcd34d]">
          <WifiOff className="h-4 w-4 shrink-0" strokeWidth={1.9} />
          <span>
            Offline copy — showing your last saved check from{" "}
            <strong className="whitespace-nowrap">
              {formatIstDateTime(offlineSavedAt)}
            </strong>
            .
          </span>
        </div>
      )}

      {/* Crisp Non-Wrapping Trip Header */}
      <div className="flex flex-col gap-4 rounded-[22px] border border-[#111622]/[0.08] bg-white p-5 shadow-[0_6px_22px_rgba(17,22,34,0.04)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] md:flex-row md:items-center md:justify-between md:p-6">
        <div className="min-w-0 md:flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <RouteMark className="h-3 w-7 shrink-0" />
            <h1 className="whitespace-nowrap text-[22px] font-bold leading-[1.15] tracking-[-0.02em] sm:text-[26px]">
              {leg1.from_station} → {journey.junction_code} → {leg2.to_station}
            </h1>
            <RiskBadge status={risk.risk_status} />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[13px] text-[#64748b] dark:text-[#8b93a7]">
            <span className="whitespace-nowrap">
              Train {leg1.train_no} → Train {leg2.train_no}
            </span>
            <span>·</span>
            <span className="whitespace-nowrap">{journey.travel_date}</span>
            <span>·</span>
            <ProvenanceBadge provenance={telemetry.provenance} />
            <FreshnessBadge
              tier={risk.freshness_tier}
              ageMinutes={telemetry.data_age_minutes}
            />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#111622]/[0.12] bg-white px-3.5 text-[13px] font-semibold transition-colors hover:bg-[#faf9f5] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28] dark:hover:bg-[#232936]"
          >
            <Share2 className="h-4 w-4" strokeWidth={1.8} />
            <span>{shareNote || "Share"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRefresh()}
            disabled={refreshing}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#111622]/[0.12] bg-white px-4 text-[13px] font-semibold transition-colors hover:bg-[#faf9f5] disabled:opacity-60 dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28] dark:hover:bg-[#232936]"
          >
            <RefreshCw
              className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
              strokeWidth={1.8}
            />
            <span>Check now</span>
          </button>

          <Link
            href={`/journeys/${journey.journey_id}/alternatives`}
            className="hidden h-10 items-center gap-2 rounded-full bg-[#b45309] px-5 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-[#92400e] md:inline-flex"
          >
            <span>See next trains</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-[12px] border border-[#dc2626]/30 bg-[#fef2f2] px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#ff8787]">
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.8} />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Key Number Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[18px] border border-[#111622]/[0.08] bg-white p-5 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[13px] font-medium text-[#64748b] dark:text-[#8b93a7]">
            Train 1 reaches {journey.junction_code}
          </div>
          <div className="mt-2 font-mono text-[28px] font-bold leading-none tabular-nums">
            {formatIstTime(risk.eta_1)}
          </div>
          <div className="mt-2 text-[12px] font-medium text-[#475569] tabular-nums dark:text-[#a3a9b8]">
            {telemetry.delay_1_minutes > 0
              ? `${telemetry.delay_1_minutes} mins late · `
              : "On schedule · "}
            {formatFriendlyStatus(telemetry.leg1_status)}
          </div>
        </div>

        <div className="rounded-[18px] border border-[#111622]/[0.08] bg-white p-5 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[13px] font-medium text-[#64748b] dark:text-[#8b93a7]">
            Gap between trains
          </div>
          <div className="mt-2 font-mono text-[28px] font-bold leading-none tabular-nums">
            {risk.raw_transfer_minutes >= 0 ? "+" : ""}
            {risk.raw_transfer_minutes} mins
          </div>
          <div className="mt-2 text-[12px] text-[#475569] tabular-nums dark:text-[#a3a9b8]">
            Train 2 leaves at {formatIstTime(risk.effective_dep_2)}
          </div>
        </div>

        <div className="rounded-[18px] border border-[#111622]/[0.08] bg-white p-5 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[13px] font-medium text-[#64748b] dark:text-[#8b93a7]">
            Station walking time
          </div>
          <div className="mt-2 font-mono text-[28px] font-bold leading-none tabular-nums">
            {risk.effective_mtt_minutes} mins
          </div>
          <div className="mt-2 text-[12px] text-[#475569] tabular-nums dark:text-[#a3a9b8]">
            {risk.base_mtt_minutes}m station + {risk.platform_penalty_minutes}m
            walk + {risk.crowd_penalty_minutes}m crowd
          </div>
        </div>

        <div className={`rounded-[18px] border p-5 ${highlightCardStyle}`}>
          <div className={`text-[13px] font-semibold ${highlightLabelColor}`}>
            Extra time left
          </div>
          <div
            data-testid="net-buffer-value"
            className={`mt-2 font-mono text-[28px] font-bold leading-none tabular-nums ${highlightValueColor}`}
          >
            {timeLeftLabel}
          </div>
          <div className={`mt-2 text-[12px] font-medium ${highlightLabelColor}`}>
            {risk.freshness_penalty_minutes > 0
              ? `Includes -${risk.freshness_penalty_minutes}m slow-update buffer`
              : "15+ mins extra means you're safe"}
          </div>
        </div>
      </div>

      {/* Main 2/3 Comparison & Timeline | 1/3 Weather & Refund Clock */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* Visual Connection Gauge */}
          <div className="rounded-[22px] border border-[#111622]/[0.08] bg-white p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
            <h2 className="text-[18px] font-bold">Do you have enough time?</h2>
            <div className="mt-4 space-y-4">
              <div>
                <div className="flex justify-between text-[13px] font-semibold">
                  <span>Time between Train 1 and Train 2</span>
                  <span className="font-mono tabular-nums">
                    {risk.raw_transfer_minutes} mins
                  </span>
                </div>
                <div className="mt-2 h-3.5 w-full overflow-hidden rounded-full bg-[#f1f5f9] dark:bg-[#1a1e28]">
                  <div
                    className="h-full rounded-full bg-[#334155] dark:bg-[#64748b]"
                    style={{ width: `${gapPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[13px] font-semibold">
                  <span>
                    Time needed ({risk.effective_mtt_minutes}m walking
                    {risk.freshness_penalty_minutes > 0
                      ? ` + ${risk.freshness_penalty_minutes}m update buffer`
                      : ""}
                    )
                  </span>
                  <span className={`font-mono tabular-nums ${highlightValueColor}`}>
                    {neededTotal} mins
                  </span>
                </div>
                <div className="mt-2 flex h-3.5 w-full overflow-hidden rounded-full bg-[#f1f5f9] dark:bg-[#1a1e28]">
                  <div
                    className="h-full bg-[#d97706]"
                    style={{ width: `${walkPct}%` }}
                  />
                  {lagPct > 0 && (
                    <div
                      className="h-full bg-[#f59e0b]"
                      style={{ width: `${lagPct}%` }}
                    />
                  )}
                </div>
              </div>
            </div>

            <div className={`mt-5 rounded-[14px] border px-4 py-3 text-[13px] font-medium ${highlightCardStyle} ${highlightLabelColor}`}>
              {isSafe
                ? `You have +${risk.net_buffer_minutes} mins extra — plenty of time to change platforms safely.`
                : isMissed
                ? `You are ${Math.abs(risk.net_buffer_minutes)} mins short — check the next available trains or cancel Train 2 before the deadline.`
                : `Connection is very tight (${risk.net_buffer_minutes} mins) — keep backup trains ready in case Train 1 slows down more.`}
            </div>
          </div>

          {/* Step-by-step + Breakdown Chart */}
          <div className="rounded-[22px] border border-[#111622]/[0.08] bg-white p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
            <h2 className="text-[18px] font-bold">Your trip step-by-step</h2>
            <div className="mt-4 space-y-4 border-l-2 border-[#b45309]/35 pl-5">
              <div>
                <div className="text-[12px] font-semibold text-[#64748b] dark:text-[#8b93a7]">
                  Train 1 · {leg1.train_no} {leg1.train_name}
                </div>
                <div className="mt-1 text-[15px] tabular-nums">
                  Leaves {leg1.from_station} at{" "}
                  <strong>{formatIstTime(leg1.sched_dep_ist)}</strong> → Reaches{" "}
                  {journey.junction_code} at{" "}
                  <strong>{formatIstTime(risk.eta_1)}</strong>{" "}
                  <span className="text-[#64748b] dark:text-[#8b93a7]">
                    (planned {formatIstTime(leg1.sched_arr_ist)})
                  </span>
                </div>
              </div>

              <div className="rounded-[12px] border border-[#111622]/[0.08] bg-[#faf9f5] p-3.5 text-[13px] tabular-nums dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
                {risk.raw_transfer_minutes}m gap − {risk.effective_mtt_minutes}m
                walking time
                {risk.freshness_penalty_minutes > 0
                  ? ` − ${risk.freshness_penalty_minutes}m slow update`
                  : ""}{" "}
                ={" "}
                <strong className={highlightValueColor}>
                  {risk.net_buffer_minutes >= 0 ? "+" : ""}
                  {risk.net_buffer_minutes} mins extra
                </strong>
              </div>

              <div>
                <div className="text-[12px] font-semibold text-[#64748b] dark:text-[#8b93a7]">
                  Train 2 · {leg2.train_no} {leg2.train_name}
                </div>
                <div className="mt-1 text-[15px] tabular-nums">
                  Leaves {journey.junction_code} at{" "}
                  <strong>{formatIstTime(leg2.sched_dep_ist)}</strong> → Reaches{" "}
                  {leg2.to_station} at{" "}
                  <strong>{formatIstTime(leg2.sched_arr_ist)}</strong>
                </div>
              </div>
            </div>

            <div className="mt-6 h-[220px] w-full border-t border-[#111622]/[0.08] pt-4 dark:border-[#eef0f5]/[0.08]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid
                    stroke="rgba(100, 116, 139, 0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(100, 116, 139, 0.08)" }}
                    contentStyle={{
                      backgroundColor: "#111622",
                      borderColor: "rgba(238,240,245,0.12)",
                      borderRadius: 10,
                      color: "#eef0f5",
                      fontSize: 12,
                    }}
                  />
                  <ReferenceLine
                    y={0}
                    stroke="#64748b"
                    strokeDasharray="3 3"
                  />
                  <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <div
            data-testid="open-meteo-card"
            className="rounded-[22px] border border-[#111622]/[0.08] bg-white p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 whitespace-nowrap text-[17px] font-bold">
                <CloudFog
                  className="h-4 w-4 shrink-0 text-[#64748b]"
                  strokeWidth={1.8}
                />
                <span>Weather at {journey.junction_code}</span>
              </h2>
              <span className="shrink-0 rounded-full bg-[#f1f5f9] px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] dark:bg-[#1a1e28] dark:text-[#a3a9b8]">
                Open-Meteo
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-[12px] bg-[#faf9f5] p-3.5 dark:bg-[#161a24]">
                <div className="text-[12px] text-[#64748b] dark:text-[#8b93a7]">
                  Visibility
                </div>
                <div className="mt-1 font-mono text-[19px] font-bold">
                  {weather?.visibility_meters !== null &&
                  weather?.visibility_meters !== undefined
                    ? `${weather.visibility_meters} m`
                    : "N/A"}
                </div>
              </div>
              <div className="rounded-[12px] bg-[#faf9f5] p-3.5 dark:bg-[#161a24]">
                <div className="text-[12px] text-[#64748b] dark:text-[#8b93a7]">
                  Sky
                </div>
                <div className="mt-1 text-[14px] font-bold">
                  {weather?.weather_label || "Unavailable"}
                </div>
              </div>
            </div>

            <p className="mt-3.5 text-[12px] leading-[18px] text-[#64748b] dark:text-[#8b93a7]">
              Weather observation is shown separately and does not claim fog
              caused a specific train delay.
            </p>
          </div>

          <div className="rounded-[22px] border border-[#111622]/[0.08] bg-white p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
            <h2 className="text-[17px] font-bold">Ticket refund deadline</h2>
            <div className="mt-1.5 text-[13px] font-semibold text-[#b45309] dark:text-[#f59e0b]">
              {refundClock.title}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#111622]/[0.08] bg-[#faf9f5] px-3.5 py-3 text-[13px] tabular-nums dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
              <div className="flex items-center gap-2">
                <Clock
                  className="h-4 w-4 shrink-0 text-[#64748b]"
                  strokeWidth={1.8}
                />
                <span>
                  {refundClock.deadlineLabel}:{" "}
                  <strong className="whitespace-nowrap">
                    {formatIstDateTime(refundClock.deadlineIso)}
                  </strong>
                </span>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
                  countdown.urgent
                    ? "bg-[#fee2e2] text-[#dc2626] dark:bg-[#e5484d]/20 dark:text-[#fca5a5]"
                    : "bg-[#fef3c7] text-[#b45309] dark:bg-[#e5942d]/20 dark:text-[#fcd34d]"
                }`}
              >
                {countdown.text}
              </span>
            </div>
            <p className="mt-3 text-[12px] leading-[18px] text-[#475569] dark:text-[#a3a9b8]">
              {refundClock.guidance}
            </p>
          </div>
        </div>
      </div>

      {/* Demo Simulator Drawer: desktop inline, mobile inside bottom sheet */}
      {journey.mode === "DEMO" && (
        <section
          data-testid="demo-simulator-drawer"
          className="hidden rounded-[22px] border border-[#111622]/[0.08] bg-[#faf9f5] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24] md:block"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[17px] font-bold">
                Try fog delays (Demo test)
              </h2>
              <p className="mt-1 text-[13px] text-[#475569] dark:text-[#a3a9b8]">
                Tap a button to pretend Train 1 gets delayed by winter fog and
                see how Fog Mode reacts.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="sim-preset-safe"
                onClick={() =>
                  handleRefresh({
                    delay_1_minutes: 0,
                    data_age_minutes: 4,
                    leg1_status: "ON_TIME",
                    visibility_meters: 1200,
                  })
                }
                className="h-9 rounded-full border border-[#16a34a]/30 bg-white px-4 text-[12px] font-semibold text-[#15803d] transition-colors hover:bg-[#f0fdf4] dark:border-[#30a46c]/30 dark:bg-[#11141c] dark:text-[#5ad297]"
              >
                On time (0m)
              </button>
              <button
                type="button"
                data-testid="sim-preset-high-risk"
                onClick={() =>
                  handleRefresh({
                    delay_1_minutes: 25,
                    data_age_minutes: 25,
                    leg1_status: "DELAYED",
                    visibility_meters: 350,
                  })
                }
                className="h-9 rounded-full border border-[#d97706] bg-[#fffbeb] px-4 text-[12px] font-semibold text-[#b45309] transition-colors hover:bg-[#fef3c7] dark:border-[#e5942d]/40 dark:bg-[#11141c] dark:text-[#f5b963]"
              >
                +25m delay (Tight)
              </button>
              <button
                type="button"
                data-testid="sim-preset-missed"
                onClick={() =>
                  handleRefresh({
                    delay_1_minutes: 35,
                    data_age_minutes: 25,
                    leg1_status: "DELAYED",
                    visibility_meters: 120,
                  })
                }
                className="h-9 rounded-full border border-[#dc2626]/30 bg-white px-4 text-[12px] font-semibold text-[#dc2626] transition-colors hover:bg-[#fef2f2] dark:border-[#e5484d]/30 dark:bg-[#11141c] dark:text-[#ff8787]"
              >
                +35m fog delay (Missed)
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block text-[12px] font-medium text-[#475569] tabular-nums dark:text-[#a3a9b8]">
                Train 1 delay: +{simDelay} mins
              </label>
              <input
                type="range"
                min={0}
                max={180}
                value={simDelay}
                onChange={(e) => setSimDelay(Number(e.target.value))}
                className="mt-2 w-full accent-[#b45309]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#475569] tabular-nums dark:text-[#a3a9b8]">
                Last update age: {simAge} mins ago
              </label>
              <input
                type="range"
                min={0}
                max={60}
                value={simAge}
                onChange={(e) => setSimAge(Number(e.target.value))}
                className="mt-2 w-full accent-[#b45309]"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-[#475569] tabular-nums dark:text-[#a3a9b8]">
                Fog visibility: {simVis} m
              </label>
              <input
                type="range"
                min={50}
                max={2000}
                step={50}
                value={simVis}
                onChange={(e) => setSimVis(Number(e.target.value))}
                className="mt-2 w-full accent-[#b45309]"
              />
            </div>

            <div className="flex items-end gap-2">
              <select
                value={simStatus}
                onChange={(e) => setSimStatus(e.target.value)}
                className="h-9 w-full rounded-full border border-[#111622]/[0.12] bg-white px-3 text-[12px] font-medium dark:border-[#eef0f5]/[0.12] dark:bg-[#11141c]"
              >
                <option value="ON_TIME">On time</option>
                <option value="DELAYED">Running late</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="SHORT_TERMINATED">Stops early</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  handleRefresh({
                    delay_1_minutes: simDelay,
                    data_age_minutes: simAge,
                    leg1_status: simStatus,
                    visibility_meters: simVis,
                  })
                }
                disabled={refreshing}
                className="h-9 shrink-0 rounded-full bg-[#111622] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#1e293b] dark:bg-[#eef0f5] dark:text-[#0b0d14]"
              >
                Apply
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Mobile Sticky Action Bar (portaled out of animate-ops-enter transform context) */}
      {mounted &&
        createPortal(
          <div className="fixed bottom-[calc(max(12px,env(safe-area-inset-bottom))+72px)] left-3 right-3 z-30 flex gap-2.5 md:hidden">
            {journey.mode === "DEMO" ? (
              <button
                type="button"
                onClick={() => setSimSheetOpen(true)}
                className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[16px] border border-[#111622]/[0.14] bg-white/95 text-[13px] font-bold text-[#111622] shadow-lg backdrop-blur-md dark:border-[#eef0f5]/[0.16] dark:bg-[#1a1f2e]/95 dark:text-[#eef0f5]"
              >
                <SlidersHorizontal className="h-4 w-4 text-[#b45309] dark:text-[#f59e0b]" />
                <span>Delay Sim</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleRefresh()}
                disabled={refreshing}
                className="inline-flex h-12 flex-1 items-center justify-center gap-1.5 rounded-[16px] border border-[#111622]/[0.14] bg-white/95 text-[13px] font-bold text-[#111622] shadow-lg backdrop-blur-md dark:border-[#eef0f5]/[0.16] dark:bg-[#1a1f2e]/95 dark:text-[#eef0f5]"
              >
                <RefreshCw
                  className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`}
                />
                <span>Check now</span>
              </button>
            )}
            <Link
              href={`/journeys/${journey.journey_id}/alternatives`}
              className="inline-flex h-12 flex-[1.5] items-center justify-center gap-1.5 rounded-[16px] bg-gradient-to-br from-[#c2410c] to-[#d97706] text-[14px] font-bold text-white shadow-[0_8px_20px_rgba(194,65,12,0.32)]"
            >
              <span>See next trains</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2.2} />
            </Link>
          </div>,
          document.body
        )}

      {/* Mobile Bottom Sheet for Demo Fog Delay Simulator */}
      {journey.mode === "DEMO" && (
        <MobileBottomSheet
          open={simSheetOpen}
          title="Try fog delays (Demo test)"
          onClose={() => setSimSheetOpen(false)}
        >
          <div className="space-y-4 pb-5">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  handleRefresh({
                    delay_1_minutes: 0,
                    data_age_minutes: 4,
                    leg1_status: "ON_TIME",
                    visibility_meters: 1200,
                  });
                  setSimSheetOpen(false);
                }}
                className="rounded-[12px] border border-[#16a34a]/30 bg-[#f0fdf4] py-2.5 text-[12px] font-bold text-[#15803d] dark:bg-[#30a46c]/15 dark:text-[#5ad297]"
              >
                On time
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRefresh({
                    delay_1_minutes: 25,
                    data_age_minutes: 25,
                    leg1_status: "DELAYED",
                    visibility_meters: 350,
                  });
                  setSimSheetOpen(false);
                }}
                className="rounded-[12px] border border-[#d97706]/40 bg-[#fffbeb] py-2.5 text-[12px] font-bold text-[#b45309] dark:bg-[#e5942d]/15 dark:text-[#f5b963]"
              >
                +25m Tight
              </button>
              <button
                type="button"
                onClick={() => {
                  handleRefresh({
                    delay_1_minutes: 35,
                    data_age_minutes: 25,
                    leg1_status: "DELAYED",
                    visibility_meters: 120,
                  });
                  setSimSheetOpen(false);
                }}
                className="rounded-[12px] border border-[#dc2626]/30 bg-[#fef2f2] py-2.5 text-[12px] font-bold text-[#dc2626] dark:bg-[#e5484d]/15 dark:text-[#ff8787]"
              >
                +35m Missed
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[12px] font-semibold text-[#475569] tabular-nums dark:text-[#a3a9b8]">
                  Train 1 delay: +{simDelay} mins
                </label>
                <input
                  type="range"
                  min={0}
                  max={180}
                  value={simDelay}
                  onChange={(e) => setSimDelay(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#b45309]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#475569] tabular-nums dark:text-[#a3a9b8]">
                  Last update age: {simAge} mins ago
                </label>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={simAge}
                  onChange={(e) => setSimAge(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#b45309]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-[#475569] tabular-nums dark:text-[#a3a9b8]">
                  Fog visibility: {simVis} m
                </label>
                <input
                  type="range"
                  min={50}
                  max={2000}
                  step={50}
                  value={simVis}
                  onChange={(e) => setSimVis(Number(e.target.value))}
                  className="mt-1.5 w-full accent-[#b45309]"
                />
              </div>
              <select
                value={simStatus}
                onChange={(e) => setSimStatus(e.target.value)}
                className="h-11 w-full rounded-[12px] border border-[#111622]/[0.12] bg-[#faf9f5] px-3 text-[13px] font-semibold dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28]"
              >
                <option value="ON_TIME">On time</option>
                <option value="DELAYED">Running late</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="SHORT_TERMINATED">Stops early</option>
              </select>
            </div>

            <button
              type="button"
              disabled={refreshing}
              onClick={() => {
                handleRefresh({
                  delay_1_minutes: simDelay,
                  data_age_minutes: simAge,
                  leg1_status: simStatus,
                  visibility_meters: simVis,
                });
                setSimSheetOpen(false);
              }}
              className="h-12 w-full rounded-[16px] bg-[#111622] text-[14px] font-bold text-white dark:bg-[#eef0f5] dark:text-[#0b0d14]"
            >
              Apply fog simulation
            </button>
          </div>
        </MobileBottomSheet>
      )}
    </div>
  );
}
