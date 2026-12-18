"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft, Clock } from "lucide-react";
import { RiskBadge } from "@/components/Badges";
import {
  formatIstDateTime,
  formatIstTime,
  getAlternatives,
  getJourney,
} from "@/lib/api";
import type { AlternativeResponse, JourneyRecord } from "@/lib/types";
import { useJourneyId } from "@/lib/useJourneyId";

export function AlternativesClient() {
  const journeyId = useJourneyId();

  const [journey, setJourney] = useState<JourneyRecord | null>(null);
  const [altResp, setAltResp] = useState<AlternativeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!journeyId) return;
    Promise.all([getJourney(journeyId), getAlternatives(journeyId)])
      .then(([j, a]) => {
        setJourney(j);
        setAltResp(a);
      })
      .catch((err) => {
        setError(
          err instanceof Error ? err.message : "Could not load next trains"
        );
      })
      .finally(() => setLoading(false));
  }, [journeyId]);

  if (loading) {
    return (
      <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center text-[14px] text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
        Looking for next trains...
      </div>
    );
  }

  if (error || !altResp) {
    return (
      <div className="rounded-[16px] border border-[#dc2626]/30 bg-[#dc2626]/10 p-6 text-[14px] text-[#dc2626] dark:border-[#e5484d]/30 dark:text-[#e5484d]">
        {error || "Unable to find next trains right now."}
      </div>
    );
  }

  return (
    <div className="animate-ops-enter space-y-6">
      <div>
        <Link
          href={`/journeys/${journeyId}`}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#b45309] hover:underline dark:text-[#e5942d]"
        >
          <ArrowLeft className="h-4 w-4" strokeWidth={1.6} />
          <span>Back to trip</span>
        </Link>

        <h1 className="mt-3 text-[26px] font-medium leading-[1.15] tracking-[-0.02em] sm:text-[28px]">
          Next trains you can catch ({altResp.junction_code} →{" "}
          {altResp.target_station})
        </h1>
        <p className="mt-2 text-[13px] text-[#6b7487] tabular-nums dark:text-[#8b93a7]">
          Nearby stations checked: {altResp.cluster_stations.join(" / ")} ·
          Train 1 arrives {formatIstDateTime(altResp.eta_1_ist)}
          {journey &&
            ` · Your original Train 2: ${journey.leg2.train_no} ${journey.leg2.train_name}`}
        </p>
      </div>

      {/* Permanent Seat Availability Disclaimer */}
      <div
        data-testid="seat-disclaimer-banner"
        className="flex items-start gap-3 rounded-[12px] border border-[#b45309]/30 bg-[#b45309]/10 p-4 text-[13px] text-[#111827] dark:border-[#e5942d]/30 dark:bg-[#e5942d]/10 dark:text-[#eef0f5]"
      >
        <AlertCircle
          className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309] dark:text-[#e5942d]"
          strokeWidth={1.6}
        />
        <div>
          <span className="font-medium">Check seats before booking:</span>{" "}
          {altResp.seat_disclaimer}
        </div>
      </div>

      {altResp.alternatives.length === 0 ? (
        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-8 text-center text-[14px] text-[#4b5565] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#a3a9b8]">
          No later trains found from this station right now.
        </div>
      ) : (
        <div className="space-y-4">
          {altResp.alternatives.map((alt) => {
            const isSafe = alt.net_buffer_minutes >= 15;
            return (
              <div
                key={`${alt.train_no}-${alt.departure_ist}-${alt.alight_station}`}
                className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-[16px] font-medium tabular-nums">
                        {alt.train_no}
                      </span>
                      <span className="text-[16px] font-medium">
                        {alt.train_name}
                      </span>
                      <RiskBadge status={isSafe ? "SAFE" : "AT_RISK"} />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-[13px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
                      <span>
                        Leaves {alt.board_station}:{" "}
                        <strong className="font-medium text-[#111827] dark:text-[#eef0f5]">
                          {formatIstDateTime(alt.departure_ist)}
                        </strong>
                      </span>
                      <span>→</span>
                      <span>
                        Reaches {alt.alight_station}:{" "}
                        <strong className="font-medium text-[#111827] dark:text-[#eef0f5]">
                          {formatIstDateTime(alt.arrival_ist)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 text-[12px] tabular-nums">
                    <span className="rounded-full border border-[#111827]/[0.08] bg-[#f5f7fa] px-3 py-1.5 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
                      Extra time:{" "}
                      <span className="font-medium text-[#15803d] dark:text-[#5ad297]">
                        +{alt.net_buffer_minutes} mins
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#111827]/[0.08] bg-[#f5f7fa] px-3 py-1.5 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
                      <Clock
                        className="h-3.5 w-3.5 text-[#6b7487] dark:text-[#7a8296]"
                        strokeWidth={1.6}
                      />
                      <span>
                        {Math.floor(alt.travel_duration_minutes / 60)}h{" "}
                        {alt.travel_duration_minutes % 60}m ride
                        {alt.extra_duration_vs_original_minutes !== null &&
                          ` (${
                            alt.extra_duration_vs_original_minutes >= 0
                              ? "+"
                              : ""
                          }${alt.extra_duration_vs_original_minutes}m vs planned)`}
                      </span>
                    </span>
                  </div>
                </div>

                <p className="mt-3 text-[13px] leading-[20px] text-[#4b5565] dark:text-[#a3a9b8]">
                  Leaves {alt.board_station} at{" "}
                  {formatIstTime(alt.departure_ist)} and reaches{" "}
                  {alt.alight_station} at {formatIstTime(alt.arrival_ist)}, giving
                  you +{alt.net_buffer_minutes} mins of extra transfer time at{" "}
                  {altResp.junction_code}.
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
