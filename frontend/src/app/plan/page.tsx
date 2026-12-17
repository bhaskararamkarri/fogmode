"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, Search, ShieldCheck } from "lucide-react";
import { RouteMark } from "@/components/RouteMark";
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
  const [query, setQuery] = useState(
    value ? `${value.code} - ${value.name}` : ""
  );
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
      <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
        {label}
      </label>
      <div className="relative mt-2">
        <Search
          className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6b7487] dark:text-[#7a8296]"
          strokeWidth={1.5}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Search station"
          className="h-10 w-full rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] pl-9 pr-3 text-[14px] text-[#111827] outline-none transition-colors duration-150 ease-ops focus:border-[#b45309] dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:text-[#eef0f5] dark:focus:border-[#e5942d]"
        />
      </div>
      {open && results.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-[10px] border border-[#111827]/[0.10] bg-[#ffffff] py-1 shadow-[0_8px_24px_rgba(0,0,0,0.08)] dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28]">
          {results.map((st) => (
            <li key={st.code}>
              <button
                type="button"
                onClick={() => {
                  onSelect(st);
                  setQuery(`${st.code} - ${st.name}`);
                  setOpen(false);
                }}
                className="flex h-9 w-full items-center justify-between px-3 text-left text-[13px] hover:bg-[#eceff4] dark:hover:bg-[#232936]"
              >
                <span className="truncate">
                  <span className="font-mono font-medium">{st.code}</span> ·{" "}
                  {st.name}
                </span>
                <span className="ml-2 shrink-0 font-mono text-[12px] text-[#6b7487] tabular-nums dark:text-[#7a8296]">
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
    <div className="animate-ops-enter space-y-6">
      <div>
        <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em]">
          Plan protected journey
        </h1>
        <p className="mt-2 text-[14px] text-[#4b5565] dark:text-[#a3a9b8]">
          Select both train legs, interchange transfer assumptions, IRCTC PNR
          linkage, and telemetry source
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <StationPicker
              label="Origin station"
              value={fromStation}
              onSelect={setFromStation}
            />
            <StationPicker
              label="Interchange junction"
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
              <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
                Travel date (IST)
              </label>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="mt-2 h-10 w-full rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] px-3 font-mono text-[14px] tabular-nums outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:focus:border-[#e5942d]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
                Leg 1 train ({fromStation?.code} → {junctionStation?.code})
              </label>
              <select
                value={leg1TrainNo}
                onChange={(e) => setLeg1TrainNo(e.target.value)}
                className="mt-2 h-10 w-full rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] px-3 text-[14px] outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:focus:border-[#e5942d]"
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
              <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
                Leg 2 train ({junctionStation?.code} → {toStation?.code})
              </label>
              <select
                value={leg2TrainNo}
                onChange={(e) => setLeg2TrainNo(e.target.value)}
                className="mt-2 h-10 w-full rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] px-3 text-[14px] outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:focus:border-[#e5942d]"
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

          <div className="grid gap-4 border-t border-[#111827]/[0.08] pt-6 dark:border-[#eef0f5]/[0.08] sm:grid-cols-2">
            <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium">
                  IRCTC PNR linkage
                </span>
                <button
                  type="button"
                  onClick={() => setLinkedPnr(!linkedPnr)}
                  className="h-8 rounded-[6px] border border-[#111827]/[0.10] bg-[#ffffff] px-3 font-mono text-[12px] font-medium dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c]"
                >
                  {linkedPnr ? "Linked PNR" : "Unlinked PNRs"}
                </button>
              </div>
              <p className="mt-2 text-[13px] leading-[20px] text-[#4b5565] dark:text-[#a3a9b8]">
                {linkedPnr
                  ? "Linked PNRs: File IRCTC TDR within 3 hours after Leg 1 arrives at the interchange if missed."
                  : "Unlinked PNRs: Leg 2 forfeits 100% fare unless cancelled at least 4 hours before scheduled departure."}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium">
                  Telemetry source
                </span>
                <div className="flex rounded-[6px] border border-[#111827]/[0.10] bg-[#ffffff] p-0.5 dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c]">
                  {(["LIVE", "DEMO"] as JourneyMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`h-7 rounded-[4px] px-2.5 font-mono text-[12px] font-medium transition-colors duration-150 ease-ops ${
                        mode === m
                          ? "bg-[#111827] text-[#ffffff] dark:bg-[#eef0f5] dark:text-[#0b0d14]"
                          : "text-[#6b7487] dark:text-[#7a8296]"
                      }`}
                    >
                      {m === "DEMO" ? "Demo sim" : "Live"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-[13px] leading-[20px] text-[#4b5565] dark:text-[#a3a9b8]">
                {mode === "DEMO"
                  ? "Enables the interactive Demo Fog & Telemetry Simulator drawer with explicit simulated provenance."
                  : "Reads live RailCore telemetry via SSM SecureString key and 300s DynamoDB cache."}
              </p>
            </div>
          </div>

          <div className="grid gap-4 border-t border-[#111827]/[0.08] pt-6 dark:border-[#eef0f5]/[0.08] sm:grid-cols-2">
            <div>
              <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
                Alert email (Amazon SNS)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-2 h-10 w-full rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] px-3 text-[14px] outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:focus:border-[#e5942d]"
              />
            </div>

            <div>
              <span className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
                Notification channels
              </span>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {[
                  { id: "EMAIL", label: "Email" },
                  { id: "IN_APP", label: "In-app" },
                ].map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleChannel(ch.id)}
                    className={`h-9 rounded-[8px] border px-3 font-mono text-[12px] font-medium transition-colors duration-150 ease-ops ${
                      channels.includes(ch.id)
                        ? "border-[#b45309] bg-[#b45309]/10 text-[#b45309] dark:border-[#e5942d] dark:bg-[#e5942d]/15 dark:text-[#e5942d]"
                        : "border-[#111827]/[0.10] text-[#6b7487] dark:border-[#eef0f5]/[0.10] dark:text-[#7a8296]"
                    }`}
                  >
                    {ch.label}
                  </button>
                ))}
                <span
                  title="TRAI DLT registration required for India SMS in production"
                  className="inline-flex h-9 items-center rounded-[8px] border border-dashed border-[#111827]/[0.12] px-3 font-mono text-[12px] text-[#6b7487] dark:border-[#eef0f5]/[0.12] dark:text-[#7a8296]"
                >
                  SMS DLT-ready
                </span>
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-[8px] border border-[#dc2626]/30 bg-[#dc2626]/10 px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:text-[#e5484d]">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.5} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex h-11 items-center gap-2 rounded-[8px] bg-[#111827] px-5 text-[14px] font-medium text-[#ffffff] transition-colors duration-150 ease-ops hover:bg-[#1f2937] disabled:opacity-60 dark:bg-[#eef0f5] dark:text-[#0b0d14] dark:hover:bg-white"
          >
            <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
            <span>
              {submitting ? "Arming protection" : "Activate connection protection"}
            </span>
          </button>
        </div>

        <aside className="space-y-6 rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-medium">Auto MTT preview</h2>
            <div className="flex items-center gap-2 font-mono text-[13px] text-[#b45309] dark:text-[#e5942d]">
              <RouteMark className="h-3 w-6" />
              <span>{junctionStation?.code}</span>
            </div>
          </div>

          <div className="space-y-3 font-mono text-[13px] tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Platforms ({platforms})
              </span>
              <span>{baseMtt}m base</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Platform transfer
              </span>
              <span>+{platformPenalty}m</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Crowd ({junctionStation?.nsg1 ? "NSG-1 hub" : "Standard"})
              </span>
              <span>+{crowdPenalty}m</span>
            </div>
            <div className="flex justify-between border-t border-[#111827]/[0.08] pt-3 text-[15px] font-medium dark:border-[#eef0f5]/[0.08]">
              <span>Effective MTT</span>
              <span className="text-[#b45309] dark:text-[#e5942d]">
                {effectiveMtt}m
              </span>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-3 text-[13px] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]">
            <input
              type="checkbox"
              checked={samePlatform}
              onChange={(e) => setSamePlatform(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            <span>Same-platform transfer confirmed (removes +5m penalty)</span>
          </label>

          <div className="border-t border-[#111827]/[0.08] pt-4 text-[13px] dark:border-[#eef0f5]/[0.08]">
            <div className="font-medium text-[#111827] dark:text-[#eef0f5]">
              Classification thresholds
            </div>
            <ul className="mt-2 space-y-1.5 font-mono text-[12px] text-[#4b5565] tabular-nums dark:text-[#a3a9b8]">
              <li>Safe: net buffer &ge; +15m</li>
              <li>At risk: 0m to +14m</li>
              <li>High risk: -5m to -1m</li>
              <li>Missed: &lt; -5m or raw &le; 0m</li>
            </ul>
          </div>
        </aside>
      </form>
    </div>
  );
}
