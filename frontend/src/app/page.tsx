"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Play } from "lucide-react";
import { RouteMark } from "@/components/RouteMark";
import { launchGntBzaScDemo } from "@/lib/api";

export default function LandingPage() {
  const router = useRouter();
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleLaunchDemo() {
    setLaunching(true);
    setError(null);
    try {
      const journey = await launchGntBzaScDemo();
      router.push(`/journeys/${journey.journey_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to launch demo");
      setLaunching(false);
    }
  }

  return (
    <div className="animate-ops-enter space-y-16 pb-12">
      {/* Scene Hero with calm left space and rising product preview */}
      <section className="relative overflow-hidden rounded-[20px] border border-[#111827]/[0.08] bg-[#0b0d14] text-[#eef0f5] dark:border-[#eef0f5]/[0.08]">
        <Image
          src="/hero-fog-junction.jpg"
          alt="Foggy Indian Railways multi-track junction at winter dawn with an amber signal lamp"
          fill
          priority
          className="object-cover object-right opacity-80"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0b0d14] via-[#0b0d14]/88 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0b0d14] via-transparent to-[#0b0d14]/30"
        />

        <div className="relative z-10 px-6 pt-12 sm:px-12 sm:pt-20">
          <div className="max-w-[36rem]">
            <h1 className="text-[36px] font-medium leading-[1.06] tracking-[-0.025em] text-[#eef0f5] sm:text-[52px]">
              Know when fog breaks your connection
            </h1>

            <p className="mt-4 max-w-[34rem] text-[17px] leading-[26px] text-[#a3a9b8]">
              Fog Mode tracks two-leg Indian Railways transfers in IST using
              junction transfer time, platform penalties, and telemetry age—so
              you act before IRCTC fare cutoffs close.
            </p>

            {error && (
              <div className="mt-4 rounded-[8px] border border-[#e5484d]/30 bg-[#e5484d]/10 px-4 py-2 text-[13px] text-[#eef0f5]">
                {error}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/plan"
                className="inline-flex h-11 items-center gap-2 rounded-[8px] bg-[#eef0f5] px-5 text-[14px] font-medium text-[#0b0d14] transition-colors duration-150 ease-ops hover:bg-white"
              >
                <span>Plan protected journey</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>

              <button
                type="button"
                onClick={handleLaunchDemo}
                disabled={launching}
                data-testid="launch-gnt-bza-sc-demo"
                className="inline-flex h-11 items-center gap-2 rounded-[8px] border border-[#eef0f5]/[0.14] bg-[#1a1e28]/90 px-5 text-[14px] font-medium text-[#eef0f5] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors duration-150 ease-ops hover:bg-[#232936] disabled:opacity-60"
              >
                <Play className="h-4 w-4 text-[#e5942d]" strokeWidth={1.5} />
                <span>
                  {launching
                    ? "Launching demo"
                    : "Launch GNT → BZA → SC demo"}
                </span>
              </button>
            </div>
          </div>

          {/* Real product preview card rising from the lower edge */}
          <div className="mt-12 rounded-t-[14px] border border-b-0 border-[#eef0f5]/[0.10] bg-[#11141c]/95 p-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] sm:mt-16">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eef0f5]/[0.08] pb-4">
              <div className="flex items-center gap-3">
                <RouteMark className="h-3 w-7 text-[#eef0f5]" />
                <span className="font-mono text-[14px] font-medium text-[#eef0f5] tabular-nums">
                  GNT → BZA → SC
                </span>
                <span className="font-mono text-[12px] text-[#7a8296] tabular-nums">
                  17256 / 11020
                </span>
              </div>
              <div className="flex items-center gap-4 font-mono text-[12px] tabular-nums">
                <span className="inline-flex items-center gap-2 text-[#e5942d]">
                  <span className="h-2 w-2 rounded-full bg-[#e5942d]" />
                  High risk · -3m net
                </span>
                <span className="text-[#7a8296]">Degraded · 25m lag</span>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-4">
              <div>
                <div className="text-[12px] text-[#7a8296]">Leg 1 ETA at BZA</div>
                <div className="mt-1 font-mono text-[20px] font-medium text-[#eef0f5] tabular-nums">
                  04:50 IST
                </div>
                <div className="mt-1 font-mono text-[12px] text-[#a3a9b8] tabular-nums">
                  +25m vs 04:25 sched
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#7a8296]">Raw transfer</div>
                <div className="mt-1 font-mono text-[20px] font-medium text-[#eef0f5] tabular-nums">
                  +30m
                </div>
                <div className="mt-1 font-mono text-[12px] text-[#a3a9b8] tabular-nums">
                  Leg 2 dep 05:20 IST
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#7a8296]">BZA effective MTT</div>
                <div className="mt-1 font-mono text-[20px] font-medium text-[#eef0f5] tabular-nums">
                  23m
                </div>
                <div className="mt-1 font-mono text-[12px] text-[#a3a9b8] tabular-nums">
                  15m base + 5m PF + 3m crowd
                </div>
              </div>
              <div>
                <div className="text-[12px] text-[#7a8296]">IRCTC 4h cutoff</div>
                <div className="mt-1 font-mono text-[20px] font-medium text-[#e5942d] tabular-nums">
                  01:20 IST
                </div>
                <div className="mt-1 font-mono text-[12px] text-[#a3a9b8]">
                  12713 Satavahana ready (+47m)
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quiet two-column operational logic */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-7">
          <h2 className="text-[20px] font-medium leading-[28px] tracking-[-0.01em]">
            Deterministic feasibility in IST
          </h2>
          <p className="mt-2 text-[14px] leading-[22px] text-[#4b5565] dark:text-[#a3a9b8]">
            Every five minutes, Fog Mode evaluates active journeys across 8,992
            stations and 5,208 schedules using explicit transfer deductions
            rather than opaque predictions.
          </p>

          <div className="mt-6 space-y-3 border-t border-[#111827]/[0.08] pt-4 font-mono text-[13px] tabular-nums dark:border-[#eef0f5]/[0.08]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Base junction MTT (platforms 1–5 / 6–12 / 13+)
              </span>
              <span className="shrink-0 whitespace-nowrap">10m / 15m / 20m</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Cross-platform or unconfirmed transfer
              </span>
              <span className="shrink-0 whitespace-nowrap">+5m</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                NSG-1 hub / redevelopment crowd surge (e.g. BZA, SC)
              </span>
              <span className="shrink-0 whitespace-nowrap">+3m / +5m</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Telemetry freshness penalty (aging / degraded / stale)
              </span>
              <span className="shrink-0 whitespace-nowrap">+5m / +10m / +15m</span>
            </div>
          </div>
        </div>

        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-5">
          <h2 className="text-[20px] font-medium leading-[28px] tracking-[-0.01em]">
            IRCTC fare protection windows
          </h2>
          <div className="mt-4 space-y-4 text-[14px] leading-[22px]">
            <div className="rounded-[10px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]">
              <div className="font-medium">Unlinked PNRs · 4h pre-departure cutoff</div>
              <p className="mt-1 text-[13px] leading-[20px] text-[#4b5565] dark:text-[#a3a9b8]">
                Leg 2 forfeits 100% of fare unless cancelled at least 4 hours
                before scheduled Leg 2 departure.
              </p>
            </div>
            <div className="rounded-[10px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]">
              <div className="font-medium">Linked PNRs · 3h post-arrival TDR</div>
              <p className="mt-1 text-[13px] leading-[20px] text-[#4b5565] dark:text-[#a3a9b8]">
                Connected PNRs allow filing an IRCTC TDR within 3 hours after
                Leg 1 arrives at the interchange junction.
              </p>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-[#111827]/[0.08] pt-6 text-[13px] leading-[20px] text-[#6b7487] dark:border-[#eef0f5]/[0.08] dark:text-[#7a8296]">
        Every dashboard distinguishes live RailCore telemetry from simulated
        demo runs, isolates Open-Meteo weather observations from railway delay
        causes, and requires verifying seat availability on IRCTC before
        booking alternatives.
      </footer>
    </div>
  );
}
