"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  CloudFog,
  RefreshCw,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import {
  Bar,
  BarChart,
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
import {
  formatIstDateTime,
  formatIstTime,
  getJourney,
  refreshJourney,
} from "@/lib/api";
import type { JourneyRecord } from "@/lib/types";

function computeRefundClock(journey: JourneyRecord) {
  const schedDep2 = new Date(journey.leg2.sched_dep_ist);
  const eta1 = new Date(journey.risk.eta_1);

  if (journey.linked_pnr) {
    const tdrDeadline = new Date(eta1.getTime() + 3 * 3600 * 1000);
    return {
      title: "Linked PNR · 3-Hour Post-Arrival TDR Window",
      deadlineLabel: "File TDR by",
      deadlineIso: tdrDeadline.toISOString(),
      guidance:
        "Linked PNRs are eligible for full fare refund via IRCTC TDR if filed within 3 hours of Leg 1 actual arrival at the junction.",
    };
  }
  const cancelCutoff = new Date(schedDep2.getTime() - 4 * 3600 * 1000);
  return {
    title: "Unlinked PNRs · 4-Hour Pre-Departure Cutoff",
    deadlineLabel: "Cancel Leg 2 before",
    deadlineIso: cancelCutoff.toISOString(),
    guidance:
      "Unlinked PNRs forfeit 100% of Leg 2 fare after the 4-hour pre-departure IRCTC chart/cancellation cutoff.",
  };
}

export default function JourneyDashboardPage() {
  const params = useParams<{ id: string }>();
  const journeyId = params.id;

  const [journey, setJourney] = useState<JourneyRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [simDelay, setSimDelay] = useState(0);
  const [simAge, setSimAge] = useState(4);
  const [simStatus, setSimStatus] = useState("ON_TIME");
  const [simVis, setSimVis] = useState(1200);

  const loadJourney = useCallback(async () => {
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
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center font-mono text-sm dark:border-slate-800 dark:bg-[#0D1320]">
        Loading telemetry for {journeyId}...
      </div>
    );
  }

  if (!journey) {
    return (
      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-600 dark:text-rose-300">
        {error || "Journey not found."}
      </div>
    );
  }

  const { risk, telemetry, leg1, leg2, weather } = journey;
  const refundClock = computeRefundClock(journey);

  const chartData = [
    { name: "Raw Transfer", value: risk.raw_transfer_minutes, fill: "#06b6d4" },
    { name: "Effective MTT", value: -risk.effective_mtt_minutes, fill: "#f59e0b" },
    {
      name: "Freshness Penalty",
      value: -risk.freshness_penalty_minutes,
      fill: "#f97316",
    },
    {
      name: "Net Buffer",
      value: risk.net_buffer_minutes,
      fill:
        risk.risk_status === "SAFE"
          ? "#10b981"
          : risk.risk_status === "AT_RISK"
          ? "#f59e0b"
          : "#f43f5e",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight">
              {leg1.from_station} → {journey.junction_code} → {leg2.to_station}
            </h1>
            <RiskBadge status={risk.risk_status} />
            <ProvenanceBadge provenance={telemetry.provenance} />
            <FreshnessBadge
              tier={risk.freshness_tier}
              ageMinutes={telemetry.data_age_minutes}
            />
          </div>
          <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
            Journey ID <span className="font-mono">{journey.journey_id}</span> ·{" "}
            {journey.travel_date} · {risk.reason}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleRefresh()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh Telemetry
          </button>

          <Link
            href={`/journeys/${journey.journey_id}/alternatives`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-cyan-500"
          >
            View Onward Alternatives
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1320]">
          <div className="font-mono text-[11px] uppercase text-slate-500">
            Leg 1 ETA at {journey.junction_code}
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {formatIstTime(risk.eta_1)} IST
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Delay: +{telemetry.delay_1_minutes}m ({telemetry.leg1_status})
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1320]">
          <div className="font-mono text-[11px] uppercase text-slate-500">
            Raw Transfer Window
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {risk.raw_transfer_minutes >= 0 ? "+" : ""}
            {risk.raw_transfer_minutes}m
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Leg 2 Dep: {formatIstTime(risk.effective_dep_2)} IST
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1320]">
          <div className="font-mono text-[11px] uppercase text-slate-500">
            Effective Junction MTT
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            {risk.effective_mtt_minutes}m
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {risk.base_mtt_minutes}m base + {risk.platform_penalty_minutes}m PF +{" "}
            {risk.crowd_penalty_minutes}m crowd
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1320]">
          <div className="font-mono text-[11px] uppercase text-slate-500">
            Net Safety Buffer
          </div>
          <div
            data-testid="net-buffer-value"
            className="mt-1 font-mono text-2xl font-bold tabular-nums"
          >
            {risk.net_buffer_minutes >= 0 ? "+" : ""}
            {risk.net_buffer_minutes}m
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Includes -{risk.freshness_penalty_minutes}m {risk.freshness_tier}{" "}
            penalty
          </div>
        </div>
      </div>

      {/* Main Grid: Timeline + Chart | Weather + IRCTC Refund Clock */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320]">
            <h2 className="font-display text-base font-semibold">
              Vertical Connection Timeline (IST)
            </h2>
            <div className="mt-4 space-y-4 border-l-2 border-cyan-500/40 pl-4">
              <div>
                <div className="font-mono text-xs text-cyan-600 dark:text-cyan-400">
                  LEG 1 · {leg1.train_no} {leg1.train_name}
                </div>
                <div className="mt-1 text-sm font-medium">
                  {leg1.from_station} ({formatIstTime(leg1.sched_dep_ist)}) →{" "}
                  {journey.junction_code} (Sched{" "}
                  {formatIstTime(leg1.sched_arr_ist)} / ETA{" "}
                  {formatIstTime(risk.eta_1)})
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-800 dark:bg-slate-900/80">
                <div>
                  Transfer Math: {risk.raw_transfer_minutes}m raw -{" "}
                  {risk.effective_mtt_minutes}m MTT -{" "}
                  {risk.freshness_penalty_minutes}m freshness ={" "}
                  <strong>
                    {risk.net_buffer_minutes >= 0 ? "+" : ""}
                    {risk.net_buffer_minutes}m net
                  </strong>
                </div>
              </div>

              <div>
                <div className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                  LEG 2 · {leg2.train_no} {leg2.train_name}
                </div>
                <div className="mt-1 text-sm font-medium">
                  {journey.junction_code} ({formatIstTime(leg2.sched_dep_ist)})
                  → {leg2.to_station} ({formatIstTime(leg2.sched_arr_ist)})
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320]">
            <h2 className="font-display text-base font-semibold">
              Buffer Deduction Breakdown (Minutes)
            </h2>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <ReferenceLine y={0} stroke="#64748b" strokeDasharray="3 3" />
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          {/* Isolated Open-Meteo Weather Card */}
          <div
            data-testid="open-meteo-card"
            className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320]"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold">
                <CloudFog className="h-4 w-4 text-cyan-500" />
                Junction Weather ({journey.junction_code})
              </h2>
              <span className="font-mono text-[10px] uppercase text-slate-500">
                Open-Meteo
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 font-mono text-xs">
              <div className="rounded-lg bg-slate-100 p-3 dark:bg-slate-900">
                <div className="text-slate-500">Visibility</div>
                <div className="mt-1 text-base font-bold">
                  {weather?.visibility_meters !== null &&
                  weather?.visibility_meters !== undefined
                    ? `${weather.visibility_meters} m`
                    : "N/A"}
                </div>
              </div>
              <div className="rounded-lg bg-slate-100 p-3 dark:bg-slate-900">
                <div className="text-slate-500">WMO Condition</div>
                <div className="mt-1 text-sm font-bold">
                  {weather?.weather_label || "Unavailable"}
                </div>
              </div>
            </div>

            <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
              {weather?.isolation_notice ||
                "Meteorological observation only (Open-Meteo); does not assert the operational cause of train delay."}
            </p>
          </div>

          {/* Recovery & IRCTC Refund Clock */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320]">
            <div className="flex items-center gap-2 font-display text-base font-semibold">
              <Timer className="h-4 w-4 text-amber-500" />
              Recovery & IRCTC Refund Clock
            </div>
            <div className="mt-2 font-mono text-xs font-semibold text-amber-600 dark:text-amber-300">
              {refundClock.title}
            </div>
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-500/10 px-3 py-2 font-mono text-xs">
              <Clock className="h-4 w-4 text-amber-500" />
              <span>
                {refundClock.deadlineLabel}:{" "}
                <strong>{formatIstDateTime(refundClock.deadlineIso)}</strong>
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {refundClock.guidance}
            </p>
          </div>
        </div>
      </div>

      {/* Demo Simulator Drawer: ONLY visible in DEMO mode */}
      {journey.mode === "DEMO" && (
        <section
          data-testid="demo-simulator-drawer"
          className="rounded-xl border-2 border-indigo-500/40 bg-indigo-950/10 p-5 dark:bg-indigo-950/25"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-indigo-700 dark:text-indigo-200">
                <SlidersHorizontal className="h-4 w-4" />
                Demo Fog & Telemetry Simulator
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Visible only in DEMO SIMULATION mode. Inject delay, NTES lag,
                or fog visibility overrides to test deterministic risk
                transitions.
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
                className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              >
                Reset SAFE (0m, 4m lag)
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
                className="rounded-lg border border-orange-500/40 bg-orange-500/15 px-3 py-1.5 font-mono text-xs font-semibold text-orange-700 dark:text-orange-300"
              >
                Inject +25m Lag (HIGH_RISK)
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
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 font-mono text-xs font-semibold text-rose-700 dark:text-rose-300"
              >
                Inject +35m Delay (MISSED)
              </button>
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div>
              <label className="block font-mono text-[11px] uppercase text-slate-500">
                Leg 1 Delay: +{simDelay}m
              </label>
              <input
                type="range"
                min={0}
                max={180}
                value={simDelay}
                onChange={(e) => setSimDelay(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-slate-500">
                Telemetry Lag: {simAge}m
              </label>
              <input
                type="range"
                min={0}
                max={60}
                value={simAge}
                onChange={(e) => setSimAge(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] uppercase text-slate-500">
                Visibility (Open-Meteo Sim): {simVis}m
              </label>
              <input
                type="range"
                min={50}
                max={2000}
                step={50}
                value={simVis}
                onChange={(e) => setSimVis(Number(e.target.value))}
                className="mt-2 w-full"
              />
            </div>

            <div className="flex items-end gap-2">
              <select
                value={simStatus}
                onChange={(e) => setSimStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-900"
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
                className="shrink-0 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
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
