import type { FreshnessTier, RiskStatus } from "@/lib/types";

const RISK_STYLES: Record<RiskStatus, string> = {
  SAFE: "bg-emerald-500/15 text-emerald-700 border-emerald-500/40 dark:text-emerald-300",
  AT_RISK: "bg-amber-500/15 text-amber-700 border-amber-500/40 dark:text-amber-300",
  HIGH_RISK: "bg-orange-500/15 text-orange-700 border-orange-500/40 dark:text-orange-300",
  MISSED: "bg-rose-500/15 text-rose-700 border-rose-500/40 dark:text-rose-300",
};

const FRESHNESS_STYLES: Record<FreshnessTier, string> = {
  FRESH: "bg-cyan-500/15 text-cyan-700 border-cyan-500/40 dark:text-cyan-300",
  AGING: "bg-amber-500/15 text-amber-700 border-amber-500/40 dark:text-amber-300",
  DEGRADED: "bg-orange-500/15 text-orange-700 border-orange-500/40 dark:text-orange-300",
  STALE: "bg-rose-500/15 text-rose-700 border-rose-500/40 dark:text-rose-300",
};

export function RiskBadge({ status }: { status: RiskStatus }) {
  return (
    <span
      data-testid="risk-badge"
      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 font-mono text-xs font-semibold tracking-wider ${RISK_STYLES[status]}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

export function FreshnessBadge({
  tier,
  ageMinutes,
}: {
  tier: FreshnessTier;
  ageMinutes: number;
}) {
  return (
    <span
      data-testid="freshness-badge"
      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 font-mono text-xs font-medium ${FRESHNESS_STYLES[tier]}`}
    >
      {tier} · {ageMinutes}m lag
    </span>
  );
}

export function ProvenanceBadge({ provenance }: { provenance: string }) {
  const isSimulated = provenance.includes("SIMULATED");
  return (
    <span
      data-testid="provenance-badge"
      className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 font-mono text-[11px] font-semibold tracking-wider ${
        isSimulated
          ? "border-indigo-500/40 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
          : "border-cyan-500/40 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300"
      }`}
    >
      {provenance}
    </span>
  );
}
