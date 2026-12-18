import type {
  AlertRecord,
  AlternativeResponse,
  JourneyMode,
  JourneyRecord,
  MonitorStatusResponse,
  StationInfo,
  TrainSummary,
} from "./types";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const msg =
      data?.message || data?.error || `Request failed with status ${res.status}`;
    throw new Error(msg);
  }
  return data as T;
}

export function searchStations(q: string, limit = 8) {
  return requestJson<{ query: string; stations: StationInfo[] }>(
    `/v1/stations/search?q=${encodeURIComponent(q)}&limit=${limit}`
  );
}

export function getTrainsBetween(from: string, to: string, date?: string) {
  const qs = new URLSearchParams({ from, to });
  if (date) qs.set("date", date);
  return requestJson<{ trains: TrainSummary[] }>(`/v1/trains/between?${qs.toString()}`);
}

export interface CreateJourneyInput {
  user_id?: string;
  mode: JourneyMode;
  linked_pnr: boolean;
  travel_date: string;
  leg1_train_no: string;
  from_station: string;
  junction_station: string;
  leg2_train_no: string;
  to_station: string;
  same_platform_confirmed: boolean;
  monitoring_active: boolean;
  preferences: {
    email: string | null;
    channels: string[];
  };
  demo_overrides?: {
    delay_1_minutes: number;
    data_age_minutes: number;
    leg1_status: string;
    visibility_meters?: number | null;
  };
}

export function createJourney(input: CreateJourneyInput) {
  return requestJson<JourneyRecord>("/v1/journeys", {
    method: "POST",
    body: JSON.stringify({ user_id: "demo-user", ...input }),
  });
}

export function getTodayIstDate(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export async function launchGntBzaScDemo(): Promise<JourneyRecord> {
  try {
    const existingList = await listJourneys("demo-user");
    const existingDemo = existingList.journeys.find(
      (j) =>
        j.mode === "DEMO" &&
        j.leg1.from_station === "GNT" &&
        j.junction_code === "BZA" &&
        j.leg2.to_station === "SC" &&
        j.leg1.train_no === "17256" &&
        j.leg2.train_no === "11020"
    );
    if (existingDemo) {
      return await refreshJourney(existingDemo.journey_id, {
        delay_1_minutes: 0,
        data_age_minutes: 4,
        leg1_status: "ON_TIME",
        visibility_meters: 1200,
      });
    }
  } catch {
    // Fall back to creating a fresh demo trip below
  }

  return createJourney({
    user_id: "demo-user",
    mode: "DEMO",
    linked_pnr: false,
    travel_date: getTodayIstDate(),
    leg1_train_no: "17256",
    from_station: "GNT",
    junction_station: "BZA",
    leg2_train_no: "11020",
    to_station: "SC",
    same_platform_confirmed: false,
    monitoring_active: true,
    preferences: {
      email: "ops-demo@fogmode.in",
      channels: ["EMAIL", "IN_APP"],
    },
    demo_overrides: {
      delay_1_minutes: 0,
      data_age_minutes: 4,
      leg1_status: "ON_TIME",
      visibility_meters: 1200,
    },
  });
}

export function getJourney(journeyId: string) {
  return requestJson<JourneyRecord>(`/v1/journeys/${encodeURIComponent(journeyId)}`);
}

export function listJourneys(userId = "demo-user", status?: string) {
  const qs = new URLSearchParams({ user_id: userId });
  if (status) qs.set("status", status);
  return requestJson<{ user_id: string; journeys: JourneyRecord[] }>(
    `/v1/journeys?${qs.toString()}`
  );
}

export function refreshJourney(
  journeyId: string,
  overrides?: {
    delay_1_minutes?: number;
    data_age_minutes?: number;
    leg1_status?: string;
    same_platform_confirmed?: boolean;
    visibility_meters?: number;
  }
) {
  return requestJson<JourneyRecord>(
    `/v1/journeys/${encodeURIComponent(journeyId)}/refresh`,
    {
      method: "POST",
      body: JSON.stringify(overrides || {}),
    }
  );
}

export function getAlternatives(journeyId: string) {
  return requestJson<AlternativeResponse>(
    `/v1/journeys/${encodeURIComponent(journeyId)}/alternatives`
  );
}

export function patchJourneyPreferences(
  journeyId: string,
  body: Record<string, unknown>
) {
  return requestJson<JourneyRecord>(
    `/v1/journeys/${encodeURIComponent(journeyId)}/preferences`,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    }
  );
}

export function deleteJourney(journeyId: string) {
  return requestJson<{ journey_id: string; deleted: boolean }>(
    `/v1/journeys/${encodeURIComponent(journeyId)}`,
    { method: "DELETE" }
  );
}

export function listAlerts(userId = "demo-user") {
  return requestJson<{ user_id: string; alerts: AlertRecord[] }>(
    `/v1/alerts?user_id=${encodeURIComponent(userId)}`
  );
}

export function getMonitorStatus(userId = "demo-user") {
  return requestJson<MonitorStatusResponse>(
    `/v1/monitor/status?user_id=${encodeURIComponent(userId)}`
  );
}

export function formatIstTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatIstDateTime(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(iso)) + " IST"
    );
  } catch {
    return iso;
  }
}
