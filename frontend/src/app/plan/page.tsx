"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, Search, ShieldCheck } from "lucide-react";
import { createJourney, getTrainsBetween, searchStations } from "@/lib/api";
import type { JourneyMode, StationInfo, TrainSummary } from "@/lib/types";

function StationPicker({
  label,
  value,
  onSelect,
}: {
  label: string;
  value: StationInfo | null;
  onSelect: (s: StationInfo) => void;
}) {
  const [query, setQuery] = useState(value ? `${value.code} - ${value.name}` : "");
  const [results, setResults] = useState<StationInfo[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (value) {
      setQuery(`${value.code} - ${value.name}`);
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
      <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </label>
      <div className="relative mt-1">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Code or station name (e.g. BZA)"
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-cyan-500 dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      {open && results.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          {results.map((st) => (
            <li key={st.code}>
              <button
                type="button"
                onClick={() => {
                  onSelect(st);
                  setQuery(`${st.code} - ${st.name}`);
                  setOpen(false);
                }}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <span>
                  <strong className="font-mono">{st.code}</strong> · {st.name}
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {st.platforms} PF{st.nsg1 ? " · NSG-1" : ""}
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
  const [fromStation, setFromStation] = useState<StationInfo | null>({
    code: "GNT",
    name: "GUNTUR JN",
    state: "",
    zone: "",
    lat: 16.3,
    lon: 80.44,
    platforms: 3,
    nsg1: false,
    crowd_penalty: 0,
    redevelopment: false,
  });
  const [junctionStation, setJunctionStation] = useState<StationInfo | null>({
    code: "BZA",
    name: "VIJAYAWADA JN",
    state: "",
    zone: "",
    lat: 16.51,
    lon: 80.61,
    platforms: 10,
    nsg1: true,
    crowd_penalty: 3,
    redevelopment: false,
  });
  const [toStation, setToStation] = useState<StationInfo | null>({
    code: "SC",
    name: "SECUNDERABAD JN",
    state: "",
    zone: "",
    lat: 17.43,
    lon: 78.5,
    platforms: 10,
    nsg1: true,
    crowd_penalty: 5,
    redevelopment: true,
  });

  const [travelDate, setTravelDate] = useState("2026-12-17");
  const [leg1Trains, setLeg1Trains] = useState<TrainSummary[]>([]);
  const [leg2Trains, setLeg2Trains] = useState<TrainSummary[]>([]);
  const [leg1TrainNo, setLeg1TrainNo] = useState("17256");
  const [leg2TrainNo, setLeg2TrainNo] = useState("11020");
  const [samePlatform, setSamePlatform] = useState(false);
  const [linkedPnr, setLinkedPnr] = useState(false);
  const [mode, setMode] = useState<JourneyMode>("DEMO");
  const [email, setEmail] = useState("traveler@fogmode.in");
  const [channels, setChannels] = useState<string[]>(["EMAIL", "IN_APP"]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!fromStation || !junctionStation) return;
    getTrainsBetween(fromStation.code, junctionStation.code, travelDate)
      .then((res) => {
        setLeg1Trains(res.trains);
        if (res.trains.length > 0 && !res.trains.some((t) => t.train_no === leg1TrainNo)) {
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
        if (res.trains.length > 0 && !res.trains.some((t) => t.train_no === leg2TrainNo)) {
          setLeg2TrainNo(res.trains[0].train_no);
        }
      })
      .catch(() => setLeg2Trains([]));
  }, [junctionStation, toStation, travelDate, leg2TrainNo]);

  const platforms = junctionStation?.platforms ?? 3;
  const baseMtt = platforms <= 5 ? 10 : platforms <= 12 ? 15 : 20;
  const platformPenalty = samePlatform ? 0 : 5;
  const crowdPenalty = junctionStation?.crowd_penalty ?? 0;
  const effectiveMtt = baseMtt + platformPenalty + crowdPenalty;

  function toggleChannel(ch: string) {
    setChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    );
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
          channels,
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
      setError(err instanceof Error ? err.message : "Failed to create journey");
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Plan Protected Multi-Leg Journey
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure Leg 1, Interchange Junction MTT assumptions, IRCTC PNR
          linkage, and telemetry mode.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320] lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-3">
            <StationPicker
              label="Origin Station"
              value={fromStation}
              onSelect={setFromStation}
            />
            <StationPicker
              label="Interchange Junction"
              value={junctionStation}
              onSelect={setJunctionStation}
            />
            <StationPicker
              label="Destination"
              value={toStation}
              onSelect={setToStation}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Travel Date (IST)
              </label>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Leg 1 Train ({fromStation?.code} → {junctionStation?.code})
              </label>
              <select
                value={leg1TrainNo}
                onChange={(e) => setLeg1TrainNo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {leg1Trains.map((t) => (
                  <option key={t.train_no} value={t.train_no}>
                    {t.train_no} · {t.train_name} ({t.departure_time} → {t.arrival_time})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Leg 2 Train ({junctionStation?.code} → {toStation?.code})
              </label>
              <select
                value={leg2TrainNo}
                onChange={(e) => setLeg2TrainNo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {leg2Trains.map((t) => (
                  <option key={t.train_no} value={t.train_no}>
                    {t.train_no} · {t.train_name} ({t.departure_time} → {t.arrival_time})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">IRCTC PNR Linkage</span>
                <button
                  type="button"
                  onClick={() => setLinkedPnr(!linkedPnr)}
                  className={`rounded-full px-3 py-1 font-mono text-xs font-semibold ${
                    linkedPnr
                      ? "bg-cyan-600 text-white"
                      : "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {linkedPnr ? "LINKED PNR" : "UNLINKED PNRs"}
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                {linkedPnr
                  ? "Linked PNRs: File IRCTC TDR within 3 hours after Leg 1's actual arrival at the interchange if missed."
                  : "Unlinked PNRs: Leg 2 ticket forfeits 100% fare unless cancelled at least 4 hours before Leg 2 scheduled departure."}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Telemetry Source</span>
                <div className="flex rounded-lg border border-slate-300 p-0.5 dark:border-slate-700">
                  {(["LIVE", "DEMO"] as JourneyMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`rounded-md px-2.5 py-1 font-mono text-xs font-semibold ${
                        mode === m
                          ? "bg-indigo-600 text-white"
                          : "text-slate-600 dark:text-slate-400"
                      }`}
                    >
                      {m === "DEMO" ? "DEMO SIM" : "LIVE"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">
                {mode === "DEMO"
                  ? "Enables the interactive Demo Fog & Telemetry Simulator drawer with explicit SIMULATED TELEMETRY provenance."
                  : "Queries live RailCore API (via SSM key + 300s DynamoDB cache) with graceful stale fallback."}
              </p>
            </div>
          </div>

          <div className="grid gap-4 border-t border-slate-200 pt-4 dark:border-slate-800 sm:grid-cols-2">
            <div>
              <label className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Alert Email (Amazon SNS)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <span className="block font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Notification Channels
              </span>
              <div className="mt-2 flex flex-wrap gap-2">
                {["EMAIL", "IN_APP"].map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`rounded border px-3 py-1 font-mono text-xs ${
                      channels.includes(ch)
                        ? "border-cyan-500 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300"
                        : "border-slate-300 text-slate-500 dark:border-slate-700"
                    }`}
                  >
                    {ch}
                  </button>
                ))}
                <span
                  title="TRAI DLT registration required for India SMS in production"
                  className="rounded border border-dashed border-slate-300 px-3 py-1 font-mono text-xs text-slate-400 dark:border-slate-700"
                >
                  SMS_DLT_READY (Future)
                </span>
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-cyan-500 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4" />
            {submitting ? "Arming Protection..." : "Activate Connection Protection"}
          </button>
        </div>

        <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1320]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">
              Auto MTT Preview
            </h2>
            <span className="font-mono text-xs text-cyan-600 dark:text-cyan-400">
              {junctionStation?.code}
            </span>
          </div>

          <div className="space-y-2.5 font-mono text-xs">
            <div className="flex justify-between">
              <span className="text-slate-500">Platforms ({platforms})</span>
              <span>{baseMtt}m base</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Platform Transfer</span>
              <span>+{platformPenalty}m</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">
                Crowd ({junctionStation?.nsg1 ? "NSG-1 Hub" : "Standard"})
              </span>
              <span>+{crowdPenalty}m</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold dark:border-slate-800">
              <span>Effective MTT</span>
              <span className="text-cyan-600 dark:text-cyan-400">
                {effectiveMtt}m
              </span>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800">
            <input
              type="checkbox"
              checked={samePlatform}
              onChange={(e) => setSamePlatform(e.target.checked)}
              className="rounded"
            />
            <span>Same-platform transfer confirmed (removes +5m penalty)</span>
          </label>

          <div className="rounded-lg bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-300">
              <Info className="h-3.5 w-3.5 text-cyan-500" />
              Classification Thresholds
            </div>
            <ul className="mt-1.5 space-y-1 font-mono text-[11px]">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3 w-3 text-emerald-500" /> SAFE: net &ge; +15m
              </li>
              <li>AT_RISK: 0m to +14m</li>
              <li>HIGH_RISK: -5m to -1m</li>
              <li>MISSED: &lt; -5m or raw &le; 0m</li>
            </ul>
          </div>
        </aside>
      </form>
    </div>
  );
}
