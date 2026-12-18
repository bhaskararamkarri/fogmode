"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Mail,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Ticket,
} from "lucide-react";
import {
  createJourney,
  getTodayIstDate,
  getTrainsBetween,
  searchStations,
} from "@/lib/api";
import type { JourneyMode, StationInfo, TrainSummary } from "@/lib/types";

const POPULAR_ROUTES: Array<{
  label: string;
  from: StationInfo;
  junction: StationInfo;
  to: StationInfo;
  leg1: string;
  leg2: string;
}> = [
  {
    label: "Guntur → Vijayawada → Hyderabad",
    from: {
      code: "GNT",
      name: "Guntur",
      state: "",
      zone: "",
      lat: 16.3,
      lon: 80.44,
      platforms: 3,
      nsg1: false,
      crowd_penalty: 0,
      redevelopment: false,
    },
    junction: {
      code: "BZA",
      name: "Vijayawada",
      state: "",
      zone: "",
      lat: 16.51,
      lon: 80.61,
      platforms: 10,
      nsg1: true,
      crowd_penalty: 3,
      redevelopment: false,
    },
    to: {
      code: "SC",
      name: "Hyderabad",
      state: "",
      zone: "",
      lat: 17.43,
      lon: 78.5,
      platforms: 10,
      nsg1: true,
      crowd_penalty: 5,
      redevelopment: true,
    },
    leg1: "17256",
    leg2: "11020",
  },
  {
    label: "Kanpur → New Delhi → Amritsar",
    from: {
      code: "CNB",
      name: "Kanpur Central",
      state: "",
      zone: "",
      lat: 26.45,
      lon: 80.35,
      platforms: 10,
      nsg1: true,
      crowd_penalty: 3,
      redevelopment: false,
    },
    junction: {
      code: "NDLS",
      name: "New Delhi",
      state: "",
      zone: "",
      lat: 28.64,
      lon: 77.22,
      platforms: 16,
      nsg1: true,
      crowd_penalty: 3,
      redevelopment: false,
    },
    to: {
      code: "ASR",
      name: "Amritsar",
      state: "",
      zone: "",
      lat: 31.63,
      lon: 74.87,
      platforms: 7,
      nsg1: false,
      crowd_penalty: 0,
      redevelopment: false,
    },
    leg1: "12033",
    leg2: "12013",
  },
];

function StationPicker({
  label,
  value,
  onSelect,
  highlight = false,
}: {
  label: string;
  value: StationInfo | null;
  onSelect: (s: StationInfo) => void;
  highlight?: boolean;
}) {
  const [query, setQuery] = useState(
    value ? `${value.name} (${value.code})` : ""
  );
  const [results, setResults] = useState<StationInfo[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (value) {
      setQuery(`${value.name} (${value.code})`);
    }
  }, [value]);

  async function handleChange(val: string) {
    setQuery(val);
    if (val.trim().length < 2) {
      setResults([]);
      return;
    }
    try {
      const resp = await searchStations(val.trim(), 6);
      setResults(resp.stations);
      setOpen(true);
    } catch {
      setResults([]);
    }
  }

  return (
    <div className="relative">
      <label className="block text-[13px] font-semibold text-[#334155] dark:text-[#a3a9b8]">
        {label}
      </label>
      <div className="relative mt-2">
        {highlight ? (
          <MapPin
            className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#b45309] dark:text-[#f59e0b]"
            strokeWidth={1.85}
          />
        ) : (
          <Search
            className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748b] dark:text-[#7a8296]"
            strokeWidth={1.85}
          />
        )}
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Search station name or code"
          className={`h-11 w-full rounded-[12px] border pl-10 pr-3 text-[14px] font-medium outline-none transition-colors duration-150 ease-ops ${
            highlight
              ? "border-[#b45309]/40 bg-[#fffbeb] text-[#92400e] focus:border-[#b45309] dark:border-[#f59e0b]/40 dark:bg-[#e5942d]/10 dark:text-[#eef0f5]"
              : "border-[#111622]/[0.12] bg-[#faf9f5] text-[#111622] focus:border-[#b45309] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28] dark:text-[#eef0f5]"
          }`}
        />
      </div>
      {open && results.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-[12px] border border-[#111622]/[0.12] bg-white py-1 shadow-[0_10px_28px_rgba(17,22,34,0.10)] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28]">
          {results.map((st) => (
            <li key={st.code}>
              <button
                type="button"
                onClick={() => {
                  onSelect(st);
                  setQuery(`${st.name} (${st.code})`);
                  setOpen(false);
                }}
                className="flex h-9 w-full items-center justify-between px-3 text-left text-[13px] hover:bg-[#f5f3ee] dark:hover:bg-[#232936]"
              >
                <span className="truncate">
                  {st.name} <span className="font-mono">({st.code})</span>
                </span>
                <span className="ml-2 shrink-0 text-[12px] text-[#64748b] tabular-nums dark:text-[#8b93a7]">
                  {st.platforms} platforms
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function PlanJourneyPage() {
  const router = useRouter();
  const [fromStation, setFromStation] = useState<StationInfo | null>(
    POPULAR_ROUTES[0].from
  );
  const [junctionStation, setJunctionStation] = useState<StationInfo | null>(
    POPULAR_ROUTES[0].junction
  );
  const [toStation, setToStation] = useState<StationInfo | null>(
    POPULAR_ROUTES[0].to
  );

  const [travelDate, setTravelDate] = useState(() => getTodayIstDate());
  const [leg1Trains, setLeg1Trains] = useState<TrainSummary[]>([]);
  const [leg2Trains, setLeg2Trains] = useState<TrainSummary[]>([]);
  const [leg1TrainNo, setLeg1TrainNo] = useState("17256");
  const [leg2TrainNo, setLeg2TrainNo] = useState("11020");
  const [samePlatform, setSamePlatform] = useState(false);
  const [linkedPnr, setLinkedPnr] = useState(false);
  const [mode, setMode] = useState<JourneyMode>("DEMO");
  const [email, setEmail] = useState("traveler@fogmode.in");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!fromStation || !junctionStation) return;
    getTrainsBetween(fromStation.code, junctionStation.code, travelDate)
      .then((res) => {
        setLeg1Trains(res.trains);
        if (
          res.trains.length > 0 &&
          !res.trains.some((t) => t.train_no === leg1TrainNo)
        ) {
          setLeg1TrainNo(res.trains[0].train_no);
        }
      })
      .catch(() => setLeg1Trains([]));
  }, [fromStation, junctionStation, travelDate, leg1TrainNo]);

  useEffect(() => {
    if (!junctionStation || !toStation) return;
    getTrainsBetween(junctionStation.code, toStation.code, travelDate)
      .then((res) => {
        setLeg2Trains(res.trains);
        if (
          res.trains.length > 0 &&
          !res.trains.some((t) => t.train_no === leg2TrainNo)
        ) {
          setLeg2TrainNo(res.trains[0].train_no);
        }
      })
      .catch(() => setLeg2Trains([]));
  }, [junctionStation, toStation, travelDate, leg2TrainNo]);

  const platforms = junctionStation?.platforms ?? 3;
  const baseWalking = platforms <= 5 ? 10 : platforms <= 12 ? 15 : 20;
  const platformChange = samePlatform ? 0 : 5;
  const crowdTime = junctionStation?.crowd_penalty ?? 0;
  const totalWalkingMins = baseWalking + platformChange + crowdTime;

  const basePct = Math.round((baseWalking / totalWalkingMins) * 100);
  const pfPct = Math.round((platformChange / totalWalkingMins) * 100);
  const crowdPct = Math.max(0, 100 - basePct - pfPct);

  function applyPreset(preset: (typeof POPULAR_ROUTES)[number]) {
    setFromStation(preset.from);
    setJunctionStation(preset.junction);
    setToStation(preset.to);
    setLeg1TrainNo(preset.leg1);
    setLeg2TrainNo(preset.leg2);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fromStation || !junctionStation || !toStation) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await createJourney({
        mode,
        linked_pnr: linkedPnr,
        travel_date: travelDate,
        leg1_train_no: leg1TrainNo,
        from_station: fromStation.code,
        junction_station: junctionStation.code,
        leg2_train_no: leg2TrainNo,
        to_station: toStation.code,
        same_platform_confirmed: samePlatform,
        monitoring_active: true,
        preferences: {
          email: email || null,
          channels: email ? ["EMAIL", "IN_APP"] : ["IN_APP"],
        },
        demo_overrides:
          mode === "DEMO"
            ? {
                delay_1_minutes: 0,
                data_age_minutes: 4,
                leg1_status: "ON_TIME",
                visibility_meters: 1200,
              }
            : undefined,
      });
      router.push(`/journeys/${created.journey_id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save trip");
      setSubmitting(false);
    }
  }

  return (
    <div className="animate-ops-enter space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold leading-[1.15] tracking-[-0.025em] sm:text-[32px]">
            Plan trip
          </h1>
          <p className="mt-1 text-[15px] text-[#475569] dark:text-[#a3a9b8]">
            Tell us your two trains — we&apos;ll check walking time and watch
            for fog delays automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-semibold text-[#64748b] dark:text-[#8b93a7]">
            Popular:
          </span>
          {POPULAR_ROUTES.map((preset) => {
            const active =
              fromStation?.code === preset.from.code &&
              junctionStation?.code === preset.junction.code &&
              toStation?.code === preset.to.code;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`rounded-full border px-3.5 py-1.5 text-[12px] transition-colors ${
                  active
                    ? "border-[#b45309]/30 bg-[#fef3c7]/70 font-semibold text-[#b45309] dark:border-[#f59e0b]/40 dark:bg-[#e5942d]/15 dark:text-[#f5b963]"
                    : "border-[#111622]/[0.10] bg-white font-medium text-[#475569] hover:bg-[#faf9f5] dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c] dark:text-[#a3a9b8]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 rounded-[24px] border border-[#111622]/[0.08] bg-white p-6 shadow-[0_8px_28px_rgba(17,22,34,0.04)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] sm:p-7 lg:col-span-8">
          {/* Visual 3-Stop Route Connector */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#111622]/[0.07] bg-[#faf9f5] px-5 py-3.5 text-[13px] font-semibold dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#111622] dark:bg-[#eef0f5]" />
              <span>
                {fromStation?.name} ({fromStation?.code})
              </span>
            </div>
            <span className="text-[#94a3b8]">── Train 1 ──▶</span>
            <div className="flex items-center gap-2 text-[#b45309] dark:text-[#f59e0b]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#b45309] dark:bg-[#f59e0b]" />
              <span>
                {junctionStation?.name} ({junctionStation?.code}) · Walk{" "}
                {totalWalkingMins}m
              </span>
            </div>
            <span className="text-[#94a3b8]">── Train 2 ──▶</span>
            <div className="flex items-center gap-2 text-[#15803d] dark:text-[#5ad297]">
              <span className="h-2.5 w-2.5 rounded-full bg-[#15803d] dark:bg-[#5ad297]" />
              <span>
                {toStation?.name} ({toStation?.code})
              </span>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <StationPicker
              label="Start station"
              value={fromStation}
              onSelect={setFromStation}
            />
            <StationPicker
              label="Middle station"
              value={junctionStation}
              onSelect={setJunctionStation}
              highlight
            />
            <StationPicker
              label="End station"
              value={toStation}
              onSelect={setToStation}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-[13px] font-semibold text-[#334155] dark:text-[#a3a9b8]">
                Travel date
              </label>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="mt-2 h-11 w-full rounded-[12px] border border-[#111622]/[0.12] bg-[#faf9f5] px-3.5 text-[14px] font-medium tabular-nums outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#334155] dark:text-[#a3a9b8]">
                Train 1
              </label>
              <select
                value={leg1TrainNo}
                onChange={(e) => setLeg1TrainNo(e.target.value)}
                className="mt-2 h-11 w-full rounded-[12px] border border-[#111622]/[0.12] bg-[#faf9f5] px-3.5 text-[14px] font-medium outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28]"
              >
                {leg1Trains.map((t) => (
                  <option key={t.train_no} value={t.train_no}>
                    {t.train_no} · {t.train_name} ({t.departure_time} →{" "}
                    {t.arrival_time})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-[#334155] dark:text-[#a3a9b8]">
                Train 2
              </label>
              <select
                value={leg2TrainNo}
                onChange={(e) => setLeg2TrainNo(e.target.value)}
                className="mt-2 h-11 w-full rounded-[12px] border border-[#111622]/[0.12] bg-[#faf9f5] px-3.5 text-[14px] font-medium outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28]"
              >
                {leg2Trains.map((t) => (
                  <option key={t.train_no} value={t.train_no}>
                    {t.train_no} · {t.train_name} ({t.departure_time} →{" "}
                    {t.arrival_time})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-[16px] border border-[#111622]/[0.08] bg-[#faf9f5] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-white text-[#334155] shadow-sm dark:bg-[#1a1e28] dark:text-[#eef0f5]">
                    <Ticket className="h-4 w-4" strokeWidth={1.8} />
                  </div>
                  <span className="text-[14px] font-semibold">
                    Booked on the same ticket?
                  </span>
                </div>
                <div className="inline-flex rounded-full border border-[#111622]/[0.10] bg-white p-0.5 dark:border-[#eef0f5]/[0.10] dark:bg-[#0b0d14]">
                  <button
                    type="button"
                    onClick={() => setLinkedPnr(true)}
                    className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                      linkedPnr
                        ? "bg-[#111622] font-semibold text-white dark:bg-[#eef0f5] dark:text-[#0b0d14]"
                        : "text-[#64748b] dark:text-[#8b93a7]"
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkedPnr(false)}
                    className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                      !linkedPnr
                        ? "bg-[#111622] font-semibold text-white dark:bg-[#eef0f5] dark:text-[#0b0d14]"
                        : "text-[#64748b] dark:text-[#8b93a7]"
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>
              <p className="mt-2.5 text-[12px] leading-[18px] text-[#475569] dark:text-[#a3a9b8]">
                {linkedPnr
                  ? "Booked together: Railways lets you claim a refund within 3 hours after Train 1 reaches the station."
                  : "Separate tickets: cancel Train 2 at least 4 hours early to save your ticket money."}
              </p>
            </div>

            <div className="rounded-[16px] border border-[#111622]/[0.08] bg-[#faf9f5] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-[#fef3c7] text-[#b45309] dark:bg-[#e5942d]/15 dark:text-[#f59e0b]">
                    <Sparkles className="h-4 w-4" strokeWidth={1.8} />
                  </div>
                  <span className="text-[14px] font-semibold">Data mode</span>
                </div>
                <div className="inline-flex rounded-full border border-[#111622]/[0.10] bg-white p-0.5 dark:border-[#eef0f5]/[0.10] dark:bg-[#0b0d14]">
                  {(["LIVE", "DEMO"] as JourneyMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`rounded-full px-3 py-1 text-[12px] transition-colors ${
                        mode === m
                          ? m === "DEMO"
                            ? "bg-[#b45309] font-semibold text-white"
                            : "bg-[#111622] font-semibold text-white dark:bg-[#eef0f5] dark:text-[#0b0d14]"
                          : "text-[#64748b] dark:text-[#8b93a7]"
                      }`}
                    >
                      {m === "DEMO" ? "Demo test" : "Live"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-2.5 text-[12px] leading-[18px] text-[#475569] dark:text-[#a3a9b8]">
                {mode === "DEMO"
                  ? "Demo test lets you try pretend fog delays safely right away."
                  : "Checks live train running times every 5 minutes automatically."}
              </p>
            </div>
          </div>

          <div className="grid items-end gap-4 border-t border-[#111622]/[0.08] pt-5 dark:border-[#eef0f5]/[0.08] sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="block text-[13px] font-semibold text-[#334155] dark:text-[#a3a9b8]">
                Your email for warnings
              </label>
              <div className="relative mt-2">
                <Mail
                  className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#64748b] dark:text-[#7a8296]"
                  strokeWidth={1.8}
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="h-11 w-full rounded-[12px] border border-[#111622]/[0.12] bg-[#faf9f5] pl-10 pr-3.5 text-[14px] outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28]"
                />
              </div>
            </div>

            <div className="sm:col-span-5">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#b45309] px-6 text-[15px] font-semibold text-white shadow-[0_6px_18px_rgba(180,83,9,0.25)] transition-colors duration-150 ease-ops hover:bg-[#92400e] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" strokeWidth={2} />
                <span>{submitting ? "Saving trip..." : "Protect My Trip"}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-[12px] border border-[#dc2626]/30 bg-[#fef2f2] px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#ff8787]">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.8} />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Station Walking Time Card with Authentic Foot-Overbridge Scene */}
        <aside className="overflow-hidden rounded-[24px] border border-[#111622]/[0.08] bg-white shadow-[0_8px_28px_rgba(17,22,34,0.04)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-4">
          <div className="relative h-40 w-full">
            <Image
              src="/scene-fob.jpg"
              alt="Indian railway station foot-overbridge between platforms"
              fill
              className="object-cover"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#111622]/85 via-[#111622]/25 to-transparent"
            />
            <div className="absolute bottom-3.5 left-5 right-5 flex items-center justify-between text-white">
              <span className="text-[14px] font-semibold">
                {junctionStation?.name} ({junctionStation?.code})
              </span>
              <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-sm">
                {platforms} platforms
              </span>
            </div>
          </div>

          <div className="space-y-4 p-6">
            <div>
              <h2 className="text-[21px] font-bold tracking-[-0.02em]">
                Station walking time: {totalWalkingMins} mins
              </h2>
              <p className="mt-1.5 text-[13px] leading-[20px] text-[#475569] dark:text-[#a3a9b8]">
                Safe time needed to get off Train 1, walk across the bridge, and
                board Train 2.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#f1f5f9] dark:bg-[#1a1e28]">
                <div
                  className="h-full bg-[#334155] dark:bg-[#64748b]"
                  style={{ width: `${basePct}%` }}
                />
                {pfPct > 0 && (
                  <div
                    className="h-full bg-[#d97706]"
                    style={{ width: `${pfPct}%` }}
                  />
                )}
                {crowdPct > 0 && (
                  <div
                    className="h-full bg-[#f59e0b]"
                    style={{ width: `${crowdPct}%` }}
                  />
                )}
              </div>

              <div className="space-y-1.5 pt-1 text-[13px]">
                <div className="flex justify-between">
                  <span className="flex items-center gap-2 text-[#475569] dark:text-[#a3a9b8]">
                    <span className="h-2 w-2 rounded-full bg-[#334155] dark:bg-[#64748b]" />
                    Station size ({platforms} platforms)
                  </span>
                  <span className="font-semibold tabular-nums">
                    {baseWalking} mins
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="flex items-center gap-2 text-[#475569] dark:text-[#a3a9b8]">
                    <span className="h-2 w-2 rounded-full bg-[#d97706]" />
                    Bridge / platform change
                  </span>
                  <span className="font-semibold tabular-nums">
                    +{platformChange} mins
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="flex items-center gap-2 text-[#475569] dark:text-[#a3a9b8]">
                    <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
                    Busy station crowd
                  </span>
                  <span className="font-semibold tabular-nums">
                    +{crowdTime} mins
                  </span>
                </div>
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-[12px] border border-[#111622]/[0.08] bg-[#faf9f5] p-3 text-[13px] font-medium dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
              <input
                type="checkbox"
                checked={samePlatform}
                onChange={(e) => setSamePlatform(e.target.checked)}
                className="h-4 w-4 rounded accent-[#b45309]"
              />
              <span>Same platform for both trains (saves 5 mins)</span>
            </label>
          </div>
        </aside>
      </form>
    </div>
  );
}
