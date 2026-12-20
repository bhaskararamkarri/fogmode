"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { RiskBadge } from "@/components/Badges";
import { formatIstDateTime, getAlternatives, getJourney } from "@/lib/api";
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
      <div className="rounded-[20px] border border-[#111622]/[0.08] bg-white p-8 text-center text-[14px] text-[#64748b] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#7a8296]">
        Looking for next trains...
      </div>
    );
  }

  if (error || !altResp) {
    return (
      <div className="rounded-[20px] border border-[#dc2626]/30 bg-[#fef2f2] p-6 text-[14px] text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#ff8787]">
        {error || "Unable to find next trains right now."}
      </div>
    );
  }

  return (
    <div className="animate-ops-enter space-y-6">
      {/* Twilight Station Header Card */}
      <div className="relative overflow-hidden rounded-[22px] border border-[#111622]/[0.08] bg-white shadow-[0_6px_22px_rgba(17,22,34,0.04)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
        <div className="grid items-center lg:grid-cols-12">
          <div className="px-6 py-6 sm:px-8 lg:col-span-8">
            <Link
              href={`/journeys/${journeyId}`}
              className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#b45309] hover:underline dark:text-[#f59e0b]"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.8} />
              <span>Back to trip</span>
            </Link>

            <h1 className="mt-2 text-[26px] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[28px]">
              Next trains you can catch ({altResp.junction_code} →{" "}
              {altResp.target_station})
            </h1>
            <p className="mt-1.5 text-[13px] text-[#475569] tabular-nums dark:text-[#a3a9b8]">
              Nearby stations checked: {altResp.cluster_stations.join(" / ")} ·
              Train 1 arrives {formatIstDateTime(altResp.eta_1_ist)}
              {journey &&
                ` · Original Train 2: ${journey.leg2.train_no} ${journey.leg2.train_name}`}
            </p>
          </div>
          <div className="relative hidden h-28 lg:col-span-4 lg:block lg:h-full">
            <Image
              src="/scene-platform.jpg"
              alt="Evening railway platform ready for boarding"
              fill
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-white via-white/25 to-transparent dark:from-[#11141c] dark:via-[#11141c]/35 lg:w-20"
            />
          </div>
        </div>
      </div>

      {/* Permanent Seat Availability Disclaimer */}
      <div
        data-testid="seat-disclaimer-banner"
        className="flex items-start gap-3 rounded-[16px] border border-[#d97706]/30 bg-[#fffbeb] p-4 text-[13px] text-[#78350f] dark:border-[#e5942d]/30 dark:bg-[#e5942d]/10 dark:text-[#eef0f5]"
      >
        <AlertCircle
          className="mt-0.5 h-4 w-4 shrink-0 text-[#b45309] dark:text-[#f59e0b]"
          strokeWidth={1.8}
        />
        <div>
          <span className="font-semibold">Check seats before booking:</span>{" "}
          {altResp.seat_disclaimer}
        </div>
      </div>

      {altResp.alternatives.length === 0 ? (
        <div className="rounded-[20px] border border-[#111622]/[0.08] bg-white p-8 text-center text-[14px] text-[#475569] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#a3a9b8]">
          No later trains found from this station right now.
        </div>
      ) : (
        <div className="space-y-4">
          {altResp.alternatives.map((alt, idx) => {
            const isSafe = alt.net_buffer_minutes >= 15;
            const isTopBest = idx === 0 && isSafe;
            return (
              <div
                key={`${alt.train_no}-${alt.departure_ist}-${alt.alight_station}`}
                className={`rounded-[22px] border bg-white p-4 dark:bg-[#11141c] sm:p-6 ${
                  isTopBest
                    ? "border-[#16a34a]/35 shadow-[0_6px_20px_rgba(22,163,74,0.06)] dark:border-[#30a46c]/35"
                    : "border-[#111622]/[0.08] shadow-[0_4px_14px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    {isTopBest && (
                      <span className="rounded-full bg-[#15803d] px-3 py-1 text-[11px] font-bold text-white">
                        Best match
                        {alt.extra_duration_vs_original_minutes !== null &&
                        alt.extra_duration_vs_original_minutes < 0
                          ? ` · ${Math.abs(
                              alt.extra_duration_vs_original_minutes
                            )}m faster`
                          : ""}
                      </span>
                    )}
                    <span className="font-mono text-[16px] font-bold tabular-nums">
                      {alt.train_no}
                    </span>
                    <span className="text-[18px] font-bold">
                      {alt.train_name}
                    </span>
                    <RiskBadge status={isSafe ? "SAFE" : "AT_RISK"} />
                  </div>

                  <span
                    className={`rounded-full px-4 py-1.5 text-[13px] font-bold tabular-nums ${
                      isSafe
                        ? "bg-[#f0fdf4] text-[#15803d] dark:bg-[#30a46c]/15 dark:text-[#5ad297]"
                        : "bg-[#fffbeb] text-[#b45309] dark:bg-[#e5942d]/15 dark:text-[#f5b963]"
                    }`}
                  >
                    +{alt.net_buffer_minutes} mins extra time
                  </span>
                </div>

                {/* Visual Departure -> Ride Bar -> Arrival */}
                <div className="mt-4 grid items-center gap-4 rounded-[14px] bg-[#faf9f5] p-4 dark:bg-[#161a24] sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <div className="text-[11px] font-semibold text-[#64748b] dark:text-[#8b93a7]">
                      Leaves {alt.board_station}
                    </div>
                    <div className="font-mono text-[17px] font-bold tabular-nums">
                      {formatIstDateTime(alt.departure_ist)}
                    </div>
                  </div>

                  <div className="text-center sm:col-span-4">
                    <div className="text-[12px] font-semibold text-[#334155] tabular-nums dark:text-[#cbd5e1]">
                      {Math.floor(alt.travel_duration_minutes / 60)}h{" "}
                      {alt.travel_duration_minutes % 60}m ride
                      {alt.extra_duration_vs_original_minutes !== null &&
                        ` (${
                          alt.extra_duration_vs_original_minutes >= 0 ? "+" : ""
                        }${alt.extra_duration_vs_original_minutes}m vs planned)`}
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#cbd5e1] dark:bg-[#2c3240]">
                      <div
                        className={`mx-auto h-full w-2/3 rounded-full ${
                          isSafe ? "bg-[#15803d]" : "bg-[#334155]"
                        }`}
                      />
                    </div>
                  </div>

                  <div className="sm:col-span-4 sm:text-right">
                    <div className="text-[11px] font-semibold text-[#64748b] dark:text-[#8b93a7]">
                      Reaches {alt.alight_station}
                    </div>
                    <div className="font-mono text-[17px] font-bold tabular-nums">
                      {formatIstDateTime(alt.arrival_ist)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
