"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  Bell,
  ChevronDown,
  Clock,
  MapPin,
  Play,
  TrainFront,
} from "lucide-react";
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
      setError(err instanceof Error ? err.message : "Could not open demo");
      setLaunching(false);
    }
  }

  return (
    <div className="animate-ops-enter space-y-5 pb-4 md:space-y-8 md:pb-12">
      {/* Mobile-First Full-Bleed Hero & Above-the-Fold Actions (< md) */}
      <section className="space-y-3 md:hidden">
        <div className="relative h-[240px] overflow-hidden rounded-[24px] shadow-[0_14px_34px_rgba(17,22,34,0.16)]">
          <Image
            src="/hero-fog-junction.jpg"
            alt="Indian Railways foggy winter dawn junction"
            fill
            priority
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#0b0d14]/15 via-[#0b0d14]/60 to-[#0b0d14]/90"
          />
          <div className="absolute inset-0 flex flex-col justify-between p-4 text-white">
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-black/50 px-3 py-1 text-[11px] font-semibold backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#4ade80]" />
              <span>8,992 stations · Checked every 5m</span>
            </div>
            <div>
              <h1 className="text-[28px] font-extrabold leading-[1.08] tracking-[-0.03em]">
                Will you catch your next train?
              </h1>
              <p className="mt-1.5 text-[13px] leading-[19px] text-white/85">
                Early fog delay alerts before you lose your Train 2 fare.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="rounded-[12px] border border-[#dc2626]/25 bg-[#fef2f2] px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#ff8787]">
            {error}
          </div>
        )}

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={handleLaunchDemo}
            disabled={launching}
            className="inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[16px] bg-gradient-to-br from-[#c2410c] to-[#d97706] text-[15px] font-bold text-white shadow-[0_8px_20px_rgba(194,65,12,0.28)] active:scale-[0.99] disabled:opacity-60"
          >
            <Play className="h-4 w-4" fill="currentColor" />
            <span>{launching ? "Opening demo..." : "Try 1-Click Fog Demo"}</span>
          </button>

          <Link
            href="/plan"
            className="inline-flex h-[48px] w-full items-center justify-center gap-2 rounded-[16px] border border-[#111622]/[0.14] bg-white text-[14px] font-bold text-[#111622] dark:border-[#eef0f5]/[0.16] dark:bg-[#1a1f2e] dark:text-[#eef0f5]"
          >
            <span>Check My Trip</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2} />
          </Link>
        </div>

        <div className="rounded-[20px] border border-[#111622]/[0.08] bg-white p-4 shadow-[0_4px_16px_rgba(17,22,34,0.04)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-[#475569] dark:text-[#a3a9b8]">
              GNT → BZA → SC
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fee2e2] px-2.5 py-0.5 text-[11px] font-bold text-[#b91c1c] dark:bg-[#e5484d]/20 dark:text-[#fca5a5]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#dc2626]" />
              Miss Train 2!
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-2">
            <div>
              <div className="text-[11px] text-[#64748b] dark:text-[#8b93a7]">
                Train 1 arrives
              </div>
              <div className="font-mono text-[20px] font-bold tabular-nums">
                10:35
              </div>
            </div>
            <div className="flex-1 px-1 pb-1 text-center">
              <div className="text-[11px] font-bold text-[#dc2626] dark:text-[#ff8787]">
                Only 5m gap
              </div>
              <div className="mt-1 h-[7px] w-full overflow-hidden rounded-full bg-[#f1f5f9] dark:bg-[#1a1e28]">
                <div className="h-full w-[22%] rounded-full bg-[#dc2626]" />
              </div>
              <div className="mt-1 text-[10px] text-[#64748b] dark:text-[#8b93a7]">
                Need 23m to walk
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-[#64748b] dark:text-[#8b93a7]">
                Train 2 leaves
              </div>
              <div className="font-mono text-[20px] font-bold tabular-nums">
                10:40
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Flagship Asymmetric Desktop Hero Card (>= md) */}
      <section className="hidden overflow-hidden rounded-[28px] border border-[#111622]/[0.08] bg-white shadow-[0_20px_50px_rgba(17,22,34,0.06)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] md:block">
        <div className="grid lg:grid-cols-12">
          <div className="flex flex-col justify-center px-6 py-10 sm:px-10 lg:col-span-7 lg:px-12 lg:py-12">
            <h1 className="text-[36px] font-bold leading-[1.06] tracking-[-0.035em] text-[#111622] dark:text-[#eef0f5] sm:text-[46px]">
              Will you catch your next train?
            </h1>

            <p className="mt-4 max-w-[33rem] text-[17px] leading-[28px] text-[#475569] dark:text-[#a3a9b8] sm:text-[18px]">
              Fog Mode watches your first train and warns you early before you
              miss your second train.
            </p>

            {error && (
              <div className="mt-4 rounded-[12px] border border-[#dc2626]/25 bg-[#fef2f2] px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#ff8787]">
                {error}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={handleLaunchDemo}
                disabled={launching}
                data-testid="launch-gnt-bza-sc-demo"
                className="inline-flex h-12 items-center gap-2.5 rounded-full bg-[#b45309] px-7 text-[15px] font-semibold text-white shadow-[0_6px_18px_rgba(180,83,9,0.28)] transition-colors duration-150 ease-ops hover:bg-[#92400e] disabled:opacity-60"
              >
                <Play className="h-4 w-4" fill="currentColor" />
                <span>{launching ? "Opening demo..." : "Try 1-Click Demo"}</span>
              </button>

              <Link
                href="/plan"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-[#111622]/[0.15] bg-white px-7 text-[15px] font-semibold text-[#111622] transition-colors duration-150 ease-ops hover:bg-[#f5f3ee] dark:border-[#eef0f5]/[0.16] dark:bg-[#1a1e28] dark:text-[#eef0f5] dark:hover:bg-[#232936]"
              >
                <span>Check My Trip</span>
                <ArrowRight className="h-4 w-4" strokeWidth={2} />
              </Link>
            </div>
          </div>

          <div className="relative min-h-[260px] lg:col-span-5 lg:min-h-[290px]">
            <Image
              src="/hero-fog-junction.jpg"
              alt="Indian Railways foggy winter dawn junction"
              fill
              priority
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-white via-white/25 to-transparent dark:from-[#11141c] dark:via-[#11141c]/35 lg:w-24"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#111622]/75 via-transparent to-transparent"
            />
            <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between text-white">
              <div className="flex items-center gap-2 rounded-full bg-black/45 px-3.5 py-1.5 text-[12px] font-medium backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-[#22c55e]" />
                <span>Checking 8,992 stations every 5 mins</span>
              </div>
            </div>
          </div>
        </div>

        {/* Visual 3-Stop Example Trip Card */}
        <div className="border-t border-[#111622]/[0.08] bg-[#faf9f5] px-6 py-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#0e1118] sm:px-10 lg:px-12">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[#64748b] dark:text-[#8b93a7]">
              <span>Example trip in fog</span>
              <span>·</span>
              <span className="text-[#111622] dark:text-[#eef0f5]">
                Guntur → Vijayawada → Hyderabad
              </span>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#dc2626]/25 bg-[#fef2f2] px-4 py-1.5 text-[13px] font-bold text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/15 dark:text-[#ff8787]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#dc2626] dark:bg-[#e5484d]" />
              Only 5 mins left — You&apos;ll miss Train 2!
            </span>
          </div>

          <div className="mt-4 grid items-center gap-4 rounded-[16px] border border-[#111622]/[0.08] bg-white p-5 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] md:grid-cols-12">
            <div className="md:col-span-4">
              <div className="text-[12px] font-medium text-[#64748b] dark:text-[#8b93a7]">
                Train 1 reaches Vijayawada
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-2">
                <span className="font-mono text-[22px] font-bold text-[#111622] tabular-nums dark:text-[#eef0f5]">
                  10:35 AM
                </span>
                <span className="rounded-full bg-[#fef3c7] px-2.5 py-0.5 text-[11px] font-semibold text-[#b45309] dark:bg-[#e5942d]/15 dark:text-[#f5b963]">
                  Delayed in fog
                </span>
              </div>
            </div>

            <div className="md:col-span-4">
              <div className="flex items-center justify-between text-[12px] font-semibold">
                <span className="text-[#dc2626] dark:text-[#ff8787]">
                  Only 5 mins gap
                </span>
                <span className="text-[#64748b] dark:text-[#8b93a7]">
                  Need 23 mins to walk
                </span>
              </div>
              <div className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-[#f1f5f9] dark:bg-[#1a1e28]">
                <div className="h-full w-[22%] rounded-full bg-[#dc2626] dark:bg-[#e5484d]" />
              </div>
            </div>

            <div className="text-left md:col-span-4 md:text-right">
              <div className="text-[12px] font-medium text-[#64748b] dark:text-[#8b93a7]">
                Train 2 leaves Vijayawada
              </div>
              <div className="mt-1 font-mono text-[22px] font-bold text-[#111622] tabular-nums dark:text-[#eef0f5]">
                10:40 AM
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Visual Journey Row */}
      <section className="grid gap-5 md:grid-cols-3">
        <div className="rounded-[22px] border border-[#111622]/[0.08] bg-white p-6 shadow-[0_4px_16px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex items-center justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#fef3c7] text-[#b45309] dark:bg-[#e5942d]/15 dark:text-[#f59e0b]">
              <TrainFront className="h-6 w-6" strokeWidth={1.8} />
            </div>
            <span className="font-mono text-[13px] font-bold text-[#cbd5e1] dark:text-[#3f4658]">
              01
            </span>
          </div>
          <h2 className="mt-5 text-[18px] font-bold">1. Pick your 2 trains</h2>
          <p className="mt-2 text-[14px] leading-[22px] text-[#475569] dark:text-[#a3a9b8]">
            Pick your start, change station, and end stop. We know how many
            minutes you need to switch platforms.
          </p>
        </div>

        <div className="rounded-[22px] border border-[#111622]/[0.08] bg-white p-6 shadow-[0_4px_16px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex items-center justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#e0f2fe] text-[#0369a1] dark:bg-[#38bdf8]/15 dark:text-[#38bdf8]">
              <Clock className="h-6 w-6" strokeWidth={1.8} />
            </div>
            <span className="font-mono text-[13px] font-bold text-[#cbd5e1] dark:text-[#3f4658]">
              02
            </span>
          </div>
          <h2 className="mt-5 text-[18px] font-bold">
            2. We watch for delays
          </h2>
          <p className="mt-2 text-[14px] leading-[22px] text-[#475569] dark:text-[#a3a9b8]">
            Every 5 minutes we re-check your first train and calculate whether
            you still have safe walking time.
          </p>
        </div>

        <div className="rounded-[22px] border border-[#111622]/[0.08] bg-white p-6 shadow-[0_4px_16px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex items-center justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-[#dcfce7] text-[#15803d] dark:bg-[#30a46c]/15 dark:text-[#5ad297]">
              <Bell className="h-6 w-6" strokeWidth={1.8} />
            </div>
            <span className="font-mono text-[13px] font-bold text-[#cbd5e1] dark:text-[#3f4658]">
              03
            </span>
          </div>
          <h2 className="mt-5 text-[18px] font-bold">
            3. Get warned + see next trains
          </h2>
          <p className="mt-2 text-[14px] leading-[22px] text-[#475569] dark:text-[#a3a9b8]">
            Get an email early before ticket cutoffs close, plus a clear list
            of the next trains you can still catch.
          </p>
        </div>
      </section>

      {/* Railway Zones Directory Link */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-[#111622]/[0.08] bg-white px-6 py-4 shadow-[0_4px_16px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#fef3c7] text-[#b45309] dark:bg-[#e5942d]/15 dark:text-[#f59e0b]">
            <MapPin className="h-5 w-5" strokeWidth={1.9} />
          </span>
          <div>
            <div className="text-[15px] font-bold text-[#111622] dark:text-[#eef0f5]">
              All 19 Railway Zones
            </div>
            <div className="text-[13px] text-[#64748b] dark:text-[#8b93a7]">
              Browse every Indian Railways zone — including South Coast Railway (SCoR) — and search all stations inside each zone.
            </div>
          </div>
        </div>
        <Link
          href="/zones"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#111622]/15 bg-[#faf9f5] px-4 text-[13px] font-semibold text-[#111622] transition-colors hover:bg-[#fef3c7] hover:text-[#b45309] dark:border-[#eef0f5]/15 dark:bg-[#1a1e28] dark:text-[#eef0f5] dark:hover:bg-[#252b3b]"
        >
          <span>Browse zones</span>
          <ArrowRight className="h-4 w-4" strokeWidth={2} />
        </Link>
      </section>

      {/* Collapsed Technical Details Accordion (Home Only) */}
      <details className="group rounded-[18px] border border-[#111622]/[0.08] bg-white dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
        <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-4 text-[14px] font-semibold text-[#475569] hover:text-[#111622] dark:text-[#a3a9b8] dark:hover:text-[#eef0f5]">
          <span>How it works (for judges)</span>
          <ChevronDown
            className="h-4 w-4 transition-transform duration-200 group-open:rotate-180"
            strokeWidth={2}
          />
        </summary>
        <div className="border-t border-[#111622]/[0.08] px-6 py-5 text-[13px] leading-[21px] text-[#475569] dark:border-[#eef0f5]/[0.08] dark:text-[#a3a9b8]">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <div className="font-semibold text-[#111622] dark:text-[#eef0f5]">
                Deterministic feasibility in IST
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 font-mono text-[12px]">
                <li>
                  net_buffer = (dep_2 - (sched_arr_1 + delay_1)) - Effective MTT
                  - Telemetry freshness penalty
                </li>
                <li>
                  Effective MTT: base junction time (10m / 15m / 20m) + platform
                  transfer (+5m) + NSG-1 crowd (+3m / +5m)
                </li>
                <li>
                  Telemetry freshness penalty: 0m (&le;10m), +5m (11-20m), +10m
                  (21-35m), +15m (&gt;35m)
                </li>
                <li>
                  IRCTC protection: 4h pre-departure cutoff (unlinked PNRs) vs
                  3h post-arrival TDR (linked PNRs)
                </li>
              </ul>
            </div>
            <div>
              <div className="font-semibold text-[#111622] dark:text-[#eef0f5]">
                AWS Serverless Architecture
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4 font-mono text-[12px]">
                <li>
                  Single-table DynamoDB (FogModeCore) with sparse GSI1
                  (ActivePollingIndex)
                </li>
                <li>
                  EventBridge Scheduler (5m sweep) &rarr; Step Functions
                  Standard recovery workflow
                </li>
                <li>
                  Parallel branches: static railway backbone (8,992 stations /
                  5,208 trains) + Open-Meteo weather context
                </li>
                <li>
                  Provenance badges (Live vs Simulated telemetry), conditional
                  dedup_key lock, Amazon SNS Email + SMS DLT-ready channel model
                </li>
              </ul>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}
