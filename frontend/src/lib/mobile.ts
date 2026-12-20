import type { JourneyRecord } from "./types";

const SNAPSHOT_PREFIX = "fogmode-trip-snapshot:";

export interface SavedTripSnapshot {
  journey: JourneyRecord;
  savedAtIso: string;
}

export function saveTripSnapshot(journey: JourneyRecord): void {
  if (typeof window === "undefined") return;
  try {
    const payload: SavedTripSnapshot = {
      journey,
      savedAtIso: new Date().toISOString(),
    };
    window.localStorage.setItem(
      `${SNAPSHOT_PREFIX}${journey.journey_id}`,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadTripSnapshot(journeyId: string): SavedTripSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${SNAPSHOT_PREFIX}${journeyId}`);
    if (!raw) return null;
    return JSON.parse(raw) as SavedTripSnapshot;
  } catch {
    return null;
  }
}

export function formatCountdown(
  targetIso: string,
  nowMs: number
): { text: string; expired: boolean; urgent: boolean } {
  const diffMs = new Date(targetIso).getTime() - nowMs;
  if (Number.isNaN(diffMs)) {
    return { text: "—", expired: false, urgent: false };
  }
  if (diffMs <= 0) {
    return { text: "Window closed", expired: true, urgent: true };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const urgent = diffMs < 2 * 3600 * 1000;
  if (days > 0) {
    return { text: `${days}d ${hours}h ${mins}m left`, expired: false, urgent };
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    text: `${hours}h ${pad(mins)}m ${pad(secs)}s left`,
    expired: false,
    urgent,
  };
}

export async function shareTripSummary(
  journey: JourneyRecord
): Promise<"shared" | "copied" | "failed"> {
  const statusLabel =
    journey.risk.risk_status === "SAFE"
      ? "You will make it"
      : journey.risk.risk_status === "MISSED"
      ? "You may miss Train 2"
      : "Hurry — tight connection";
  const delay = journey.telemetry.delay_1_minutes;
  const url =
    typeof window !== "undefined"
      ? `${window.location.origin}/journeys/${journey.journey_id}`
      : `https://fogmode.amplify.app/journeys/${journey.journey_id}`;
  const text = `Fog Mode: ${journey.leg1.from_station} → ${journey.junction_code} → ${journey.leg2.to_station} (${journey.leg1.train_no} → ${journey.leg2.train_no}). Status: ${statusLabel}. Train 1 delay: +${delay}m. Buffer: ${journey.risk.net_buffer_minutes >= 0 ? "+" : ""}${journey.risk.net_buffer_minutes}m.`;

  try {
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ title: "Fog Mode Trip Status", text, url });
      return "shared";
    }
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      return "copied";
    }
  } catch {
    return "failed";
  }
  return "failed";
}
