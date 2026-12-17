"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowRight,
  Clock,
  CloudFog,
  Play,
  ShieldAlert,
  TrainFront,
} from "lucide-react";
import { launchGntBzaScDemo } from "@/lib/api";

const STEPS = [
  {
    step: "01",
    title: "Model the Interchange & PNR Rule",
    body: "Select Leg 1, Junction, and Leg 2 from 8,992 Indian Railways stations. Toggle Linked vs Unlinked PNRs to track IRCTC's 4-hour cancellation cutoff or 3-hour TDR window.",
    icon: TrainFront,
  },
  {
    step: "02",
    title: "Deterministic MTT + Freshness Scoring",
    body: "Every 5 minutes, Fog Mode normalizes IST timelines, applies junction platform counts, NSG-1 crowd surge, and NTES/RailCore data-age penalties before classifying risk.",
    icon: Clock,
  },
  {
    step: "03",
    title: "Anti-Spam Alerts & Schedule Recovery",
    body: "Step Functions orchestrates onward alternatives across city clusters (e.g. SC/HYB/KCG/CHZ) alongside isolated Open-Meteo visibility telemetry—never guessing seats.",
    icon: ShieldAlert,
  },
];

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
    <div className="space-y-10 py-4">
      <section className="rounded-2xl border border-slate-200 bg-white/95 p-6 shadow-sm dark:border-slate-800 dark:bg-[#0D1320]/95 sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 font-mono text-xs font-semibold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
            <CloudFog className="h-3.5 w-3.5" />
            Winter Operations · Asia/Kolkata (IST)
          </span>
          <span className="rounded border border-slate-300 px-2.5 py-1 font-mono text-xs text-slate-600 dark:border-slate-700 dark:text-slate-400">
            5,208 Trains · 8,992 Stations
          </span>
        </div>

        <h1 className="mt-5 max-w-3xl font-display text-3xl font-bold tracking-tight sm:text-5xl">
          Protect Multi-Leg Rail Connections Before the IRCTC Cutoff Closes.
        </h1>

        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
          Single-train delay trackers miss transfer reality. Fog Mode computes
          deterministic connection feasibility using junction Minimum Transfer
          Time (MTT), platform transfers, NSG-1 crowd penalties, and telemetry
          freshness—giving you early warning before you lose 100% of Leg 2 fare.
        </p>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <Link
            href="/plan"
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-cyan-500"
          >
            Plan Protected Journey
            <ArrowRight className="h-4 w-4" />
          </Link>

          <button
            type="button"
            onClick={handleLaunchDemo}
            disabled={launching}
            data-testid="launch-gnt-bza-sc-demo"
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/50 bg-indigo-500/15 px-5 py-2.5 text-sm font-semibold text-indigo-700 transition hover:bg-indigo-500/25 disabled:opacity-60 dark:text-indigo-200"
          >
            <Play className="h-4 w-4" />
            {launching
              ? "Launching Demo..."
              : "Launch GNT -> BZA -> SC Fog Demo"}
          </button>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="rounded-xl border border-slate-200 bg-white/90 p-5 dark:border-slate-800 dark:bg-[#0D1320]/90"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs font-bold tracking-widest text-cyan-600 dark:text-cyan-400">
                  STEP {item.step}
                </span>
                <Icon className="h-4 w-4 text-slate-400" />
              </div>
              <h2 className="mt-3 font-display text-base font-semibold">
                {item.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {item.body}
              </p>
            </div>
          );
        })}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white/80 p-5 text-xs text-slate-600 dark:border-slate-800 dark:bg-[#0D1320]/70 dark:text-slate-400">
        <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          Telemetry Honesty & IRCTC Policy Notice
        </div>
        <p className="mt-1.5 leading-relaxed">
          Fog Mode clearly separates <strong>LIVE TELEMETRY</strong> from{" "}
          <strong>SIMULATED TELEMETRY · DEMO MODE</strong>, renders Open-Meteo
          weather observations independently of railway delay causes, and never
          claims confirmed seat availability on alternative trains.
        </p>
      </section>
    </div>
  );
}
