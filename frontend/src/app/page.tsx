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
    <div className="animate-ops-enter space-y-10 pb-12">
      {/* Clean Hero Banner */}
      <section className="relative overflow-hidden rounded-[20px] border border-[#111827]/[0.08] bg-[#0b0d14] text-[#eef0f5] dark:border-[#eef0f5]/[0.08]">
        <Image
          src="/hero-fog-junction.jpg"
          alt="Foggy Indian Railways junction at winter dawn"
          fill
          priority
          className="object-cover object-right opacity-70"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0b0d14] via-[#0b0d14]/90 to-[#0b0d14]/25"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0b0d14] via-transparent to-[#0b0d14]/35"
        />

        <div className="relative z-10 px-6 py-10 sm:px-10 sm:py-12">
          <div className="max-w-[38rem]">
            <h1 className="text-[34px] font-medium leading-[1.08] tracking-[-0.025em] text-[#eef0f5] sm:text-[44px]">
              Will you catch your next train?
            </h1>

            <p className="mt-4 text-[17px] leading-[27px] text-[#c2c7d4] sm:text-[18px]">
              Fog Mode watches your first train and warns you early before you
              miss your second train.
            </p>

            {error && (
              <div className="mt-4 rounded-[8px] border border-[#e5484d]/30 bg-[#e5484d]/10 px-4 py-2 text-[13px] text-[#eef0f5]">
                {error}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleLaunchDemo}
                disabled={launching}
                data-testid="launch-gnt-bza-sc-demo"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#eef0f5] px-5 text-[15px] font-medium text-[#0b0d14] transition-colors duration-150 ease-ops hover:bg-white disabled:opacity-60"
              >
                <Play className="h-4 w-4 text-[#b45309]" fill="currentColor" />
                <span>{launching ? "Opening demo..." : "Try 1-Click Demo"}</span>
              </button>

              <Link
                href="/plan"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-[#eef0f5]/[0.18] bg-[#161a24]/90 px-5 text-[15px] font-medium text-[#eef0f5] transition-colors duration-150 ease-ops hover:bg-[#1e2432]"
              >
                <span>Check My Trip</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.8} />
              </Link>
            </div>
          </div>

          {/* Single Simple Example Card */}
          <div className="mt-10 rounded-[14px] border border-[#eef0f5]/[0.12] bg-[#11141c]/95 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[12px] font-medium text-[#8b93a7]">
                  Example trip in fog
                </div>
                <div className="mt-1 text-[16px] font-medium text-[#eef0f5] sm:text-[17px]">
                  Guntur → Vijayawada → Hyderabad:{" "}
                  <span className="font-normal text-[#c2c7d4]">
                    Train 1 arrives 10:35 AM · Train 2 leaves 10:40 AM
                  </span>
                </div>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#e5484d]/35 bg-[#e5484d]/15 px-3.5 py-1.5 text-[13px] font-medium text-[#ff8787]">
                <span className="h-2 w-2 rounded-full bg-[#e5484d]" />
                Only 5 mins left — You&apos;ll miss Train 2!
              </span>
            </div>
            <p className="mt-3 text-[13px] text-[#8b93a7]">
              Walking between platforms at Vijayawada takes about 23 mins, so
              5 mins is not enough — Fog Mode warns you hours earlier so you can
              cancel or pick another train.
            </p>
          </div>
        </div>
      </section>

      {/* Clean 3-Card Visual Row */}
      <section className="grid gap-5 md:grid-cols-3">
        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#111827]/[0.08] bg-[#eceff4] text-[#b45309] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] dark:text-[#e5942d]">
            <TrainFront className="h-6 w-6" strokeWidth={1.6} />
          </div>
          <h2 className="mt-5 text-[18px] font-medium">1. Pick your 2 trains</h2>
          <p className="mt-2 text-[14px] leading-[22px] text-[#4b5565] dark:text-[#a3a9b8]">
            Tell us your start, middle change station, and final stop. We figure
            out how many minutes you need to walk between platforms.
          </p>
        </div>

        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#111827]/[0.08] bg-[#eceff4] text-[#b45309] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] dark:text-[#e5942d]">
            <Clock className="h-6 w-6" strokeWidth={1.6} />
          </div>
          <h2 className="mt-5 text-[18px] font-medium">
            2. We watch for delays
          </h2>
          <p className="mt-2 text-[14px] leading-[22px] text-[#4b5565] dark:text-[#a3a9b8]">
            Every 5 minutes we check if Train 1 is slowing down because of
            winter fog or traffic, and update your remaining transfer time.
          </p>
        </div>

        <div className="rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex h-12 w-12 items-center justify-center rounded-[12px] border border-[#111827]/[0.08] bg-[#eceff4] text-[#b45309] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] dark:text-[#e5942d]">
            <Bell className="h-6 w-6" strokeWidth={1.6} />
          </div>
          <h2 className="mt-5 text-[18px] font-medium">
            3. Get warned + see next trains
          </h2>
          <p className="mt-2 text-[14px] leading-[22px] text-[#4b5565] dark:text-[#a3a9b8]">
            Get an early email before ticket cancellation cutoffs close, plus a
            clear list of the next available trains from that station.
          </p>
        </div>
      </section>

      {/* Collapsed Technical Details Accordion (Home Page Only) */}
      <details className="group rounded-[14px] border border-[#111827]/[0.08] bg-[#ffffff] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
        <summary className="flex cursor-pointer list-none items-center justify-between px-6 py-4 text-[14px] font-medium text-[#4b5565] hover:text-[#111827] dark:text-[#a3a9b8] dark:hover:text-[#eef0f5]">
          <span>How it works (for judges)</span>
          <ChevronDown
            className="h-4 w-4 transition-transform duration-200 group-open:rotate-180"
            strokeWidth={1.6}
          />
        </summary>
        <div className="border-t border-[#111827]/[0.08] px-6 py-5 text-[13px] leading-[21px] text-[#4b5565] dark:border-[#eef0f5]/[0.08] dark:text-[#a3a9b8]">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <div className="font-medium text-[#111827] dark:text-[#eef0f5]">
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
              <div className="font-medium text-[#111827] dark:text-[#eef0f5]">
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
