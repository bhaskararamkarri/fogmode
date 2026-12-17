"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, Clock, Train } from "lucide-react";
import { RiskBadge } from "@/components/Badges";
import { formatIstDateTime, getAlternatives, getJourney } from "@/lib/api";
import type { AlternativeResponse, JourneyRecord } from "@/lib/types";

export default function AlternativesPage() {
  const params = useParams<{ id: string }>();
  const journeyId = params.id;

  const [journey, setJourney] = useState<JourneyRecord | null>(null);
  const [altResp, setAltResp] = useState<AlternativeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getJourney(journeyId), getAlternatives(journeyId)])
      .then(([j, a]) => {
        setJourney(j);
        setAltResp(a);
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "Failed to load alternatives"
        );
      })
      .finally(() => setLoading(false));
  }, [journeyId]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center font-mono text-sm dark:border-slate-800 dark:bg-[#0D1320]">
        Scanning schedule-verified onward trains...
      </div>
    );
  }

  if (error || !altResp) {
    return (
      <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-600 dark:text-rose-300">
        {error || "Unable to load alternatives."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href={`/journeys/${journeyId}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-600 hover:underline dark:text-cyan-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Journey Dashboard
          </Link>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight">
            Schedule-Verified Onward Alternatives ({altResp.junction_code} →{" "}
            {altResp.target_station})
          </h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Cluster stations searched:{" "}
            <span className="font-mono">
              {altResp.cluster_stations.join(" / ")}
            </span>{" "}
            · Leg 1 ETA: {formatIstDateTime(altResp.eta_1_ist)}
            {journey && (
              <>
                {" "}
                · Original Leg 2: {journey.leg2.train_no}{" "}
                {journey.leg2.train_name}
              </>
            )}
          </p>
        </div>
      </div>

      {/* Permanent Seat Availability Disclaimer */}
      <div
        data-testid="seat-disclaimer-banner"
        className="flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200"
      >
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <div>
          <strong className="font-mono uppercase tracking-wider">
            Honesty Guarantee:
          </strong>{" "}
          {altResp.seat_disclaimer}
        </div>
      </div>

      {altResp.alternatives.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#0D1320]">
          No feasible onward trains found within the search window.
        </div>
      ) : (
        <div className="space-y-3">
          {altResp.alternatives.map((alt) => {
            const isSafe = alt.net_buffer_minutes >= 15;
            return (
              <div
                key={`${alt.train_no}-${alt.departure_ist}-${alt.alight_station}`}
                className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320]"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Train className="h-4 w-4 text-cyan-500" />
                      <span className="font-mono text-base font-bold">
                        {alt.train_no}
                      </span>
                      <span className="font-display text-base font-semibold">
                        {alt.train_name}
                      </span>
                      <RiskBadge status={isSafe ? "SAFE" : "AT_RISK"} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                      <span>
                        {alt.board_station}{" "}
                        <strong>{formatIstDateTime(alt.departure_ist)}</strong>
                      </span>
                      <span>→</span>
                      <span>
                        {alt.alight_station}{" "}
                        <strong>{formatIstDateTime(alt.arrival_ist)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 font-mono text-xs">
                    <span className="rounded-lg bg-slate-100 px-3 py-1.5 dark:bg-slate-900">
                      Net Buffer:{" "}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        +{alt.net_buffer_minutes}m
                      </strong>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 dark:bg-slate-900">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      {Math.floor(alt.travel_duration_minutes / 60)}h{" "}
                      {alt.travel_duration_minutes % 60}m
                      {alt.extra_duration_vs_original_minutes !== null && (
                        <span className="text-slate-500">
                          ({alt.extra_duration_vs_original_minutes >= 0 ? "+" : ""}
                          {alt.extra_duration_vs_original_minutes}m vs orig)
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-600 dark:text-slate-400">
                  {alt.rationale}
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                  {alt.seat_disclaimer}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
