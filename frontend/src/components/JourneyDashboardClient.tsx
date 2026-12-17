"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudFog,
  RefreshCw,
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
import { RouteMark } from "@/components/RouteMark";
import {
  formatIstDateTime,
  formatIstTime,
  getJourney,
  refreshJourney,
} from "@/lib/api";
import type { JourneyRecord } from "@/lib/types";
import { useJourneyId } from "@/lib/useJourneyId";

function computeRefundClock(journey: JourneyRecord) {
  const schedDep2 = new Date(journey.leg2.sched_dep_ist);
  const eta1 = new Date(journey.risk.eta_1);

  if (journey.linked_pnr) {
    const tdrDeadline = new Date(eta1.getTime() + 3 * 3600 * 1000);
    return {
      title: "Linked PNR · 3-hour post-arrival TDR window",
      deadlineLabel: "File TDR by",
      deadlineIso: tdrDeadline.toISOString(),
      guidance:
        "Linked PNRs are eligible for full fare refund via IRCTC TDR if filed within 3 hours of Leg 1 arrival at the junction.",
    };
  }
  const cancelCutoff = new Date(schedDep2.getTime() - 4 * 3600 * 1000);
  return {
    title: "Unlinked PNRs · 4-hour pre-departure cutoff",
    deadlineLabel: "Cancel Leg 2 before",
    deadlineIso: cancelCutoff.toISOString(),
    guidance:
      "Unlinked PNRs forfeit 100% of Leg 2 fare after the 4-hour pre-departure IRCTC cancellation cutoff.",
  };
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

  const loadJourney = useCallback(async () => {
    if (!journeyId) return;
    try {
      const data = await getJourney(journeyId);
      setJourney(data);
      if (data.demo_overrides) {
        setSimDelay(data.demo_overrides.delay_1_minutes);
        setSimAge(data.demo_overrides.data_age_minutes);
        setSimStatus(data.demo_overrides.leg1_status);
        setSimVis(data.demo_overrides.visibility_meters ?? 1200);
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load journey");
    } finally {
      setLoading(false);
    }
  }, [journeyId]);

  useEffect(() => {
    loadJourney();
  }, [loadJourney]);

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
      if (overrides) {
        setSimDelay(overrides.delay_1_minutes);
        setSimAge(overrides.data_age_minutes);
        setSimStatus(overrides.leg1_status);
        setSimVis(overrides.visibility_meters);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed");
    } finally {
      setRefreshing(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center font-mono text-[13px] text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
        Loading telemetry for {journeyId}
      </div>
    );
  }

  if (!journey) {
    return (
      <div className="rounded-[16px] border border-[#dc2626]/30 bg-[#dc2626]/10 p-6 text-[14px] text-[#dc2626] dark:border-[#e5484d]/30 dark:text-[#e5484d]">
        {error || "Journey not found."}
      </div>
    );
  }

  const { risk, telemetry, leg1, leg2, weather } = journey;
  const refundClock = computeRefundClock(journey);

  const netFill =
    risk.risk_status === "SAFE"
      ? "#4cc38a"
      : risk.risk_status === "MISSED"
      ? "#e5484d"
      : "#e5942d";

  const chartData = [
    { name: "Raw transfer", value: risk.raw_transfer_minutes, fill: "#525b70" },
    { name: "Effective MTT", value: -risk.effective_mtt_minutes, fill: "#3a4152" },
    {
      name: "Freshness lag",
      value: -risk.freshness_penalty_minutes,
      fill: "#2c3240",
    },
    { name: "Net buffer", value: risk.net_buffer_minutes, fill: netFill },
  ];

  return (
    <div className="animate-ops-enter space-y-6">
      {/* Journey header */}
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <RouteMark className="h-3 w-7" />
            <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] tabular-nums">
              {leg1.from_station} → {journey.junction_code} → {leg2.to_station}
            </h1>
            <RiskBadge status={risk.risk_status} />
            <ProvenanceBadge provenance={telemetry.provenance} />
            <FreshnessBadge
              tier={risk.freshness_tier}
              ageMinutes={telemetry.data_age_minutes}
            />
          </div>
          <p className="mt-2 font-mono text-[12px] text-[#6b7487] tabular-nums dark:text-[#7a8296]">
            ID {journey.journey_id} · {journey.travel_date} · {risk.reason}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleRefresh()}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] px-3 text-[13px] font-medium transition-colors duration-150 ease-ops hover:bg-[#eceff4] disabled:opacity-60 dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:hover:bg-[#232936]"
          >
            <RefreshCw
              className={`h-4 w-4 text-[#6b7487] dark:text-[#7a8296] ${
                refreshing ? "animate-spin" : ""
              }`}
              strokeWidth={1.5}
            />
            <span>Refresh telemetry</span>
          </button>

          <Link
            href={`/journeys/${journey.journey_id}/alternatives`}
            className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#111827] px-4 text-[13px] font-medium text-[#ffffff] transition-colors duration-150 ease-ops hover:bg-[#1f2937] dark:bg-[#eef0f5] dark:text-[#0b0d14] dark:hover:bg-white"
          >
            <span>View onward alternatives</span>
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-[8px] border border-[#dc2626]/30 bg-[#dc2626]/10 px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:text-[#e5484d]">
          <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
          <span>{error}</span>
        </div>
      )}

      {/* 4 uniform stat cards: label, figure, comparison */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#ffffff] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
            Leg 1 ETA at {journey.junction_code}
          </div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none tabular-nums">
            {formatIstTime(risk.eta_1)} IST
          </div>
          <div className="mt-2 font-mono text-[12px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
            +{telemetry.delay_1_minutes}m vs sched ({telemetry.leg1_status})
          </div>
        </div>

        <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#ffffff] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
            Raw transfer window
          </div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none tabular-nums">
            {risk.raw_transfer_minutes >= 0 ? "+" : ""}
            {risk.raw_transfer_minutes}m
          </div>
          <div className="mt-2 font-mono text-[12px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
            Leg 2 dep {formatIstTime(risk.effective_dep_2)} IST
          </div>
        </div>

        <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#ffffff] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
            Effective junction MTT
          </div>
          <div className="mt-2 font-mono text-[28px] font-medium leading-none tabular-nums">
            {risk.effective_mtt_minutes}m
          </div>
          <div className="mt-2 font-mono text-[12px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
            {risk.base_mtt_minutes}m base + {risk.platform_penalty_minutes}m PF +{" "}
            {risk.crowd_penalty_minutes}m crowd
          </div>
        </div>

        <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#ffffff] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
            Net safety buffer
          </div>
          <div
            data-testid="net-buffer-value"
            className="mt-2 font-mono text-[28px] font-medium leading-none tabular-nums"
            style={{ color: netFill }}
          >
            {risk.net_buffer_minutes >= 0 ? "+" : ""}
            {risk.net_buffer_minutes}m
          </div>
          <div className="mt-2 font-mono text-[12px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
            Includes -{risk.freshness_penalty_minutes}m {risk.freshness_tier.toLowerCase()} lag
          </div>
        </div>
      </div>

      {/* Main 2/3 chart + timeline | 1/3 weather + IRCTC clock */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
            <div className="flex items-center justify-between">
              <h2 className="text-[18px] font-medium">
                Buffer deduction breakdown (minutes)
              </h2>
              <span className="font-mono text-[12px] text-[#6b7487] tabular-nums dark:text-[#7a8296]">
                Safe threshold +15m
              </span>
            </div>
            <div className="mt-4 h-[288px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid
                    stroke="rgba(122, 130, 150, 0.16)"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: "#7a8296" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: "#7a8296" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(122, 130, 150, 0.08)" }}
                    contentStyle={{
                      backgroundColor: "#11141c",
                      borderColor: "rgba(238,240,245,0.12)",
                      borderRadius: 8,
                      color: "#eef0f5",
                      fontSize: 12,
                    }}
                  />
                  <ReferenceLine
                    y={0}
                    stroke="#7a8296"
                    strokeDasharray="3 3"
                  />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
            <h2 className="text-[18px] font-medium">
              Connection timeline (IST)
            </h2>
            <div className="mt-4 space-y-4 border-l border-[#111827]/[0.12] pl-4 dark:border-[#eef0f5]/[0.12]">
              <div>
                <div className="font-mono text-[12px] text-[#6b7487] tabular-nums dark:text-[#7a8296]">
                  Leg 1 · {leg1.train_no} {leg1.train_name}
                </div>
                <div className="mt-1 font-mono text-[14px] tabular-nums">
                  {leg1.from_station} ({formatIstTime(leg1.sched_dep_ist)}) →{" "}
                  {journey.junction_code} (Sched{" "}
                  {formatIstTime(leg1.sched_arr_ist)} / ETA{" "}
                  {formatIstTime(risk.eta_1)})
                </div>
              </div>

              <div className="rounded-[10px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-3 font-mono text-[13px] tabular-nums dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]">
                {risk.raw_transfer_minutes}m raw − {risk.effective_mtt_minutes}m
                MTT − {risk.freshness_penalty_minutes}m freshness ={" "}
                <span className="font-medium">
                  {risk.net_buffer_minutes >= 0 ? "+" : ""}
                  {risk.net_buffer_minutes}m net
                </span>
              </div>

              <div>
                <div className="font-mono text-[12px] text-[#6b7487] tabular-nums dark:text-[#7a8296]">
                  Leg 2 · {leg2.train_no} {leg2.train_name}
                </div>
                <div className="mt-1 font-mono text-[14px] tabular-nums">
                  {journey.junction_code} ({formatIstTime(leg2.sched_dep_ist)})
                  → {leg2.to_station} ({formatIstTime(leg2.sched_arr_ist)})
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-4">
          <div
            data-testid="open-meteo-card"
            className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 whitespace-nowrap text-[18px] font-medium">
                <CloudFog
                  className="h-4 w-4 shrink-0 text-[#6b7487] dark:text-[#7a8296]"
                  strokeWidth={1.5}
                />
                <span>Weather ({journey.junction_code})</span>
              </h2>
              <span className="shrink-0 font-mono text-[12px] text-[#6b7487] dark:text-[#7a8296]">
                Open-Meteo
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 font-mono text-[13px] tabular-nums">
              <div className="rounded-[10px] bg-[#f5f7fa] p-3 dark:bg-[#1a1e28]">
                <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
                  Visibility
                </div>
                <div className="mt-1 text-[16px] font-medium">
                  {weather?.visibility_meters !== null &&
                  weather?.visibility_meters !== undefined
                    ? `${weather.visibility_meters} m`
                    : "N/A"}
                </div>
              </div>
              <div className="rounded-[10px] bg-[#f5f7fa] p-3 dark:bg-[#1a1e28]">
                <div className="text-[12px] text-[#6b7487] dark:text-[#7a8296]">
                  WMO condition
                </div>
                <div className="mt-1 text-[14px] font-medium">
                  {weather?.weather_label || "Unavailable"}
                </div>
              </div>
            </div>

            <p className="mt-4 text-[12px] leading-[18px] text-[#6b7487] dark:text-[#7a8296]">
              {weather?.isolation_notice ||
                "Meteorological observation only (Open-Meteo); does not assert the operational cause of train delay."}
            </p>
          </div>

          <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
            <h2 className="text-[18px] font-medium">IRCTC refund clock</h2>
            <div className="mt-2 text-[13px] font-medium text-[#b45309] dark:text-[#e5942d]">
              {refundClock.title}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-[10px] border border-[#111827]/[0.08] bg-[#f5f7fa] px-3 py-2 font-mono text-[13px] tabular-nums dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]">
              <Clock
                className="h-4 w-4 text-[#6b7487] dark:text-[#7a8296]"
                strokeWidth={1.5}
              />
              <span>
                {refundClock.deadlineLabel}:{" "}
                <strong>{formatIstDateTime(refundClock.deadlineIso)}</strong>
              </span>
            </div>
            <p className="mt-3 text-[13px] leading-[20px] text-[#4b5565] dark:text-[#a3a9b8]">
              {refundClock.guidance}
            </p>
          </div>
        </div>
      </div>

      {/* Demo Simulator Drawer: ONLY visible in DEMO mode */}
      {journey.mode === "DEMO" && (
        <section
          data-testid="demo-simulator-drawer"
          className="rounded-[16px] border border-[#111827]/[0.08] bg-[#eceff4] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]"
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[18px] font-medium">
                Demo fog & telemetry simulator
              </h2>
              <p className="mt-1 text-[13px] text-[#4b5565] dark:text-[#a3a9b8]">
                Available only in demo mode. Inject delay, telemetry lag, or
                visibility overrides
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
                className="h-9 rounded-[8px] border border-[#111827]/[0.10] bg-[#ffffff] px-3 font-mono text-[12px] font-medium text-[#15803d] transition-colors duration-150 ease-ops hover:bg-[#f5f7fa] dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c] dark:text-[#4cc38a]"
              >
                Reset safe (0m, 4m lag)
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
                className="h-9 rounded-[8px] border border-[#111827]/[0.10] bg-[#ffffff] px-3 font-mono text-[12px] font-medium text-[#b45309] transition-colors duration-150 ease-ops hover:bg-[#f5f7fa] dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c] dark:text-[#e5942d]"
              >
                Inject +25m lag (high risk)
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
                className="h-9 rounded-[8px] border border-[#111827]/[0.10] bg-[#ffffff] px-3 font-mono text-[12px] font-medium text-[#dc2626] transition-colors duration-150 ease-ops hover:bg-[#f5f7fa] dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c] dark:text-[#e5484d]"
              >
                Inject +35m delay (missed)
              </button>
            </div>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block font-mono text-[12px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
                Leg 1 delay: +{simDelay}m
              </label>
              <input
                type="range"
                min={0}
                max={180}
                value={simDelay}
                onChange={(e) => setSimDelay(Number(e.target.value))}
                className="mt-2 w-full accent-[#e5942d]"
              />
            </div>

            <div>
              <label className="block font-mono text-[12px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
                Telemetry lag: {simAge}m
              </label>
              <input
                type="range"
                min={0}
                max={60}
                value={simAge}
                onChange={(e) => setSimAge(Number(e.target.value))}
                className="mt-2 w-full accent-[#e5942d]"
              />
            </div>

            <div>
              <label className="block font-mono text-[12px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
                Visibility (Open-Meteo sim): {simVis}m
              </label>
              <input
                type="range"
                min={50}
                max={2000}
                step={50}
                value={simVis}
                onChange={(e) => setSimVis(Number(e.target.value))}
                className="mt-2 w-full accent-[#e5942d]"
              />
            </div>

            <div className="flex items-end gap-2">
              <select
                value={simStatus}
                onChange={(e) => setSimStatus(e.target.value)}
                className="h-9 w-full rounded-[8px] border border-[#111827]/[0.10] bg-[#ffffff] px-2.5 font-mono text-[12px] dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c]"
              >
                <option value="ON_TIME">ON_TIME</option>
                <option value="DELAYED">DELAYED</option>
                <option value="CANCELLED">CANCELLED</option>
                <option value="SHORT_TERMINATED">SHORT_TERMINATED</option>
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
                className="h-9 shrink-0 rounded-[8px] bg-[#111827] px-4 text-[13px] font-medium text-[#ffffff] transition-colors duration-150 ease-ops hover:bg-[#1f2937] dark:bg-[#eef0f5] dark:text-[#0b0d14] dark:hover:bg-white"
              >
                Apply
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
