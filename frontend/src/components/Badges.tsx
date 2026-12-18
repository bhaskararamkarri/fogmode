import type { FreshnessTier, RiskStatus } from "@/lib/types";

const RISK_LABEL: Record<RiskStatus, string> = {
  SAFE: "You will make it!",
  AT_RISK: "Hurry — tight!",
  HIGH_RISK: "Hurry — tight!",
  MISSED: "You'll miss Train 2",
};

const RISK_DOT: Record<RiskStatus, string> = {
  SAFE: "bg-[#30a46c]",
  AT_RISK: "bg-[#e5942d]",
  HIGH_RISK: "bg-[#e5942d]",
  MISSED: "bg-[#e5484d]",
};

const RISK_PILL: Record<RiskStatus, string> = {
  SAFE: "border-[#16a34a]/30 bg-[#16a34a]/10 text-[#15803d] dark:border-[#30a46c]/30 dark:bg-[#30a46c]/15 dark:text-[#5ad297]",
  AT_RISK:
    "border-[#b45309]/30 bg-[#b45309]/10 text-[#b45309] dark:border-[#e5942d]/30 dark:bg-[#e5942d]/15 dark:text-[#f5b963]",
  HIGH_RISK:
    "border-[#b45309]/30 bg-[#b45309]/10 text-[#b45309] dark:border-[#e5942d]/30 dark:bg-[#e5942d]/15 dark:text-[#f5b963]",
  MISSED:
    "border-[#dc2626]/30 bg-[#dc2626]/10 text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/15 dark:text-[#ff8787]",
};

export function RiskBadge({ status }: { status: RiskStatus }) {
  return (
    <span
      data-testid="risk-badge"
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[13px] font-medium leading-[18px] ${RISK_PILL[status]}`}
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
  const slowNote =
    tier === "DEGRADED" || tier === "STALE" ? " (slow update)" : "";
  const ageText =
    ageMinutes <= 1 ? "Just now" : `${ageMinutes} mins ago${slowNote}`;
  return (
    <span
      data-testid="freshness-badge"
      className="inline-flex items-center gap-1.5 rounded-full border border-[#111827]/[0.08] bg-[#eceff4] px-3 py-1 text-[12px] leading-[16px] text-[#4b5565] tabular-nums dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] dark:text-[#a3a9b8]"
    >
      {ageText}
    </span>
  );
}

export function ProvenanceBadge({ provenance }: { provenance: string }) {
  const isSimulated = provenance.includes("SIMULATED");
  return (
    <span
      data-testid="provenance-badge"
      className="inline-flex items-center gap-2 rounded-full border border-[#111827]/[0.08] bg-[#eceff4] px-3 py-1 text-[12px] leading-[16px] text-[#4b5565] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28] dark:text-[#a3a9b8]"
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          isSimulated ? "bg-[#e5942d]" : "bg-[#30a46c]"
        }`}
      />
      <span>{isSimulated ? "Demo test · Simulated" : "Live train data"}</span>
      <span className="sr-only">
        {isSimulated ? "SIMULATED TELEMETRY · DEMO MODE" : "LIVE TELEMETRY"}
      </span>
    </span>
  );
}
