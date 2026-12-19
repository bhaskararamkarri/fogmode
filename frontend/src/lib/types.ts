export type RiskStatus = "SAFE" | "AT_RISK" | "HIGH_RISK" | "MISSED";
export type FreshnessTier = "FRESH" | "AGING" | "DEGRADED" | "STALE";
export type JourneyMode = "LIVE" | "DEMO";

export interface ZoneInfo {
  code: string;
  name: string;
  headquarters: string;
  category: string;
  station_count: number;
  note: string;
}

export interface ZonesListResponse {
  zone_count: number;
  verified_station_count: number;
  unverified_station_count: number;
  technical_station_count: number;
  zones: ZoneInfo[];
}

export interface ZoneDetailResponse {
  zone: ZoneInfo;
  query: string;
  total_stations: number;
  offset: number;
  limit: number;
  stations: StationInfo[];
}

export interface StationInfo {
  code: string;
  name: string;
  state: string;
  zone: string;
  zone_name?: string;
  zone_source?: string;
  lat: number | null;
  lon: number | null;
  platforms: number;
  nsg1: boolean;
  crowd_penalty: number;
  redevelopment: boolean;
  direct_trains?: number | null;
}

export interface TrainSummary {
  train_no: string;
  train_name: string;
  train_type: string;
  from_station: string;
  to_station: string;
  departure_time: string;
  arrival_time: string;
  day_offset: number;
  distance_km: number;
  running_days: string;
}

export interface JourneyLeg extends TrainSummary {
  sched_dep_ist: string;
  sched_arr_ist: string;
  duration_minutes?: number;
}

export interface TelemetrySnapshot {
  provenance: "LIVE TELEMETRY" | "SIMULATED TELEMETRY · DEMO MODE";
  delay_1_minutes: number;
  data_age_minutes: number;
  leg1_status: string;
  observed_at_ist: string;
  last_upstream_ok_at_ist: string | null;
  platform: string | null;
  upstream_degraded: boolean;
  source_note: string;
}

export interface RiskBreakdown {
  junction_code: string;
  eta_1: string;
  effective_dep_2: string;
  raw_transfer_minutes: number;
  base_mtt_minutes: number;
  platform_penalty_minutes: number;
  crowd_penalty_minutes: number;
  effective_mtt_minutes: number;
  freshness_tier: FreshnessTier;
  freshness_penalty_minutes: number;
  net_buffer_minutes: number;
  risk_status: RiskStatus;
  reason: string;
}

export interface WeatherObservation {
  station_code: string;
  status: string;
  visibility_meters: number | null;
  weather_code: number | null;
  weather_label: string;
  fog_detected: boolean;
  observed_at_ist: string;
  cached: boolean;
  isolation_notice: string;
}

export interface JourneyPreferences {
  email: string | null;
  channels: string[];
  notify_on_at_risk: boolean;
  notify_on_high_risk: boolean;
  notify_on_missed: boolean;
}

export interface JourneyRecord {
  journey_id: string;
  user_id: string;
  mode: JourneyMode;
  linked_pnr: boolean;
  monitoring_active: boolean;
  travel_date: string;
  junction_code: string;
  junction_name: string;
  junction_platforms: number;
  junction_nsg1: boolean;
  same_platform_confirmed: boolean;
  crowd_penalty: number;
  leg1: JourneyLeg;
  leg2: JourneyLeg;
  telemetry: TelemetrySnapshot;
  risk: RiskBreakdown;
  weather?: WeatherObservation;
  preferences: JourneyPreferences;
  demo_overrides?: {
    delay_1_minutes: number;
    data_age_minutes: number;
    leg1_status: string;
    same_platform_confirmed: boolean | null;
    visibility_meters: number | null;
  } | null;
  created_at: string;
  updated_at: string;
}

export interface AlternativeTrain {
  train_no: string;
  train_name: string;
  train_type: string;
  board_station: string;
  alight_station: string;
  departure_ist: string;
  arrival_ist: string;
  transfer_margin_minutes: number;
  net_buffer_minutes: number;
  travel_duration_minutes: number;
  extra_duration_vs_original_minutes: number | null;
  rationale: string;
  seat_disclaimer: string;
}

export interface AlternativeResponse {
  junction_code: string;
  target_station: string;
  cluster_stations: string[];
  eta_1_ist: string;
  alternatives: AlternativeTrain[];
  seat_disclaimer: string;
}

export interface AlertRecord {
  alert_id: string;
  journey_id: string;
  user_id: string;
  junction_code: string;
  previous_risk: RiskStatus;
  new_risk: RiskStatus;
  net_buffer_minutes: number;
  delay_1_minutes: number;
  trigger_reason: string;
  dedup_key: string;
  channels: string[];
  briefing: string;
  briefing_source: string;
  created_at: string;
}

export interface MonitorStatusResponse {
  last_sweep: {
    last_sweep_at_ist: string;
    active_journeys: number;
    evaluated: number;
    unique_live_lookups: number;
    recovery_triggered: number;
  } | null;
  active_polling_count: number;
  user_journeys: JourneyRecord[];
}
