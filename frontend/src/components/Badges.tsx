import type { FreshnessTier, RiskStatus } from "@/lib/types";

const RISK_LABEL: Record<RiskStatus, string> = {
  SAFE: "Safe",
  AT_RISK: "At risk",
  HIGH_RISK: "High risk",
  MISSED: "Missed",
};

const RISK_DOT: Record<RiskStatus, string> = {
  SAFE: "bg-[#16a34a] dark:bg-[#4cc38a]",
  AT_RISK: "bg-[#b45309] dark:bg-[#e5942d]",
  HIGH_RISK: "bg-[#c2410c] dark:bg-[#e5942d]",
  MISSED: "bg-[#dc2626] dark:bg-[#e5484d]",
};

const RISK_TEXT: Record<RiskStatus, string> = {
  SAFE: "text-[#15803d] dark:text-[#4cc38a]",
  AT_RISK: "text-[#b45309] dark:text-[#e5942d]",
  HIGH_RISK: "text-[#c2410c] dark:text-[#e5942d]",
  MISSED: "text-[#dc2626] dark:text-[#e5484d]",
};

const FRESHNESS_LABEL: Record<FreshnessTier, string> = {
  FRESH: "Fresh",
  AGING: "Aging",
  DEGRADED: "Degraded",
  STALE: "Stale",
};

export function RiskBadge({ status }: { status: RiskStatus }) {
  return (
    <span
      data-testid="risk-badge"
      className={`inline-flex items-center gap-2 rounded-[6px] border border-[#111827]/[0.08] bg-[#eceff4] px-2.5 py-1 font-mono text-[12px] font-medium leading-[16px] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] ${RISK_TEXT[status]}`}
    >
      <span className={`h-2 w-2 rounded-full ${RISK_DOT[status]}`} />
      <span>{RISK_LABEL[status]}</span>
      <span className="sr-only">{status}</span>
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
      className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#111827]/[0.08] bg-[#eceff4] px-2.5 py-1 font-mono text-[12px] leading-[16px] text-[#4b5565] tabular-nums dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] dark:text-[#a3a9b8]"
    >
      {FRESHNESS_LABEL[tier]} · {ageMinutes}m lag
    </span>
  );
}

export function ProvenanceBadge({ provenance }: { provenance: string }) {
  const isSimulated = provenance.includes("SIMULATED");
  return (
    <span
      data-testid="provenance-badge"
      className="inline-flex items-center gap-2 rounded-[6px] border border-[#111827]/[0.08] bg-[#eceff4] px-2.5 py-1 font-mono text-[12px] leading-[16px] text-[#4b5565] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] dark:text-[#a3a9b8]"
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isSimulated
            ? "bg-[#b45309] dark:bg-[#e5942d]"
            : "bg-[#16a34a] dark:bg-[#4cc38a]"
        }`}
      />
      {isSimulated ? "Simulated telemetry · Demo mode" : "Live telemetry"}
    </span>
  );
}
