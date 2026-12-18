"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, Search, ShieldCheck } from "lucide-react";
import { RouteMark } from "@/components/RouteMark";
import {
  createJourney,
  getTodayIstDate,
  getTrainsBetween,
  searchStations,
} from "@/lib/api";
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
      <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
        {label}
      </label>
      <div className="relative mt-2">
        <Search
          className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6b7487] dark:text-[#7a8296]"
          strokeWidth={1.6}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => handleChange(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder="Search station name or code"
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
                  setQuery(`${st.name} (${st.code})`);
                  setOpen(false);
                }}
                className="flex h-9 w-full items-center justify-between px-3 text-left text-[13px] hover:bg-[#eceff4] dark:hover:bg-[#232936]"
              >
                <span className="truncate">
                  {st.name} <span className="font-mono">({st.code})</span>
                </span>
                <span className="ml-2 shrink-0 text-[12px] text-[#6b7487] tabular-nums dark:text-[#7a8296]">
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
  const [fromStation, setFromStation] = useState<StationInfo | null>({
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
  });
  const [junctionStation, setJunctionStation] = useState<StationInfo | null>({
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
  });
  const [toStation, setToStation] = useState<StationInfo | null>({
    code: "SC",
    name: "Hyderabad (Secunderabad)",
    state: "",
    zone: "",
    lat: 17.43,
    lon: 78.5,
    platforms: 10,
    nsg1: true,
    crowd_penalty: 5,
    redevelopment: true,
  });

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
      <div>
        <h1 className="text-[28px] font-medium leading-[1.15] tracking-[-0.02em] sm:text-[30px]">
          Plan trip
        </h1>
        <p className="mt-1.5 text-[15px] text-[#4b5565] dark:text-[#a3a9b8]">
          Pick your stations and trains. We&apos;ll tell you how much walking
          time you need and watch for delays.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-8">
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
            />
            <StationPicker
              label="End station"
              value={toStation}
              onSelect={setToStation}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
                Travel date
              </label>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="mt-2 h-10 w-full rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] px-3 text-[14px] tabular-nums outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:focus:border-[#e5942d]"
              />
            </div>

            <div>
              <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
                Train 1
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
                Train 2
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
            <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium">
                  Booked on the same ticket?
                </span>
                <div className="inline-flex rounded-[8px] border border-[#111827]/[0.10] bg-[#ffffff] p-0.5 dark:border-[#eef0f5]/[0.10] dark:bg-[#0b0d14]">
                  <button
                    type="button"
                    onClick={() => setLinkedPnr(true)}
                    className={`rounded-[6px] px-3 py-1 text-[12px] transition-colors ${
                      linkedPnr
                        ? "bg-[#111827] font-medium text-[#ffffff] dark:bg-[#eef0f5] dark:text-[#0b0d14]"
                        : "text-[#6b7487] dark:text-[#8b93a7]"
                    }`}
                  >
                    Yes
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkedPnr(false)}
                    className={`rounded-[6px] px-3 py-1 text-[12px] transition-colors ${
                      !linkedPnr
                        ? "bg-[#111827] font-medium text-[#ffffff] dark:bg-[#eef0f5] dark:text-[#0b0d14]"
                        : "text-[#6b7487] dark:text-[#8b93a7]"
                    }`}
                  >
                    No
                  </button>
                </div>
              </div>
              <p className="mt-2 text-[12px] leading-[18px] text-[#4b5565] dark:text-[#a3a9b8]">
                {linkedPnr
                  ? "Booked together: Railways lets you claim a refund within 3 hours after Train 1 reaches the station."
                  : "Booked separately: cancel Train 2 at least 4 hours early to get your money back."}
              </p>
            </div>

            <div className="rounded-[12px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-4 dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium">Data mode</span>
                <div className="inline-flex rounded-[8px] border border-[#111827]/[0.10] bg-[#ffffff] p-0.5 dark:border-[#eef0f5]/[0.10] dark:bg-[#0b0d14]">
                  {(["LIVE", "DEMO"] as JourneyMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`rounded-[6px] px-3 py-1 text-[12px] transition-colors ${
                        mode === m
                          ? m === "DEMO"
                            ? "bg-[#e5942d] font-medium text-[#0b0d14]"
                            : "bg-[#111827] font-medium text-[#ffffff] dark:bg-[#eef0f5] dark:text-[#0b0d14]"
                          : "text-[#6b7487] dark:text-[#8b93a7]"
                      }`}
                    >
                      {m === "DEMO" ? "Demo test" : "Live"}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-2 text-[12px] leading-[18px] text-[#4b5565] dark:text-[#a3a9b8]">
                {mode === "DEMO"
                  ? "Demo test mode lets you test fake fog delays safely without affecting real journeys."
                  : "Checks live train running times every 5 minutes automatically."}
              </p>
            </div>
          </div>

          <div className="grid items-end gap-4 border-t border-[#111827]/[0.08] pt-6 dark:border-[#eef0f5]/[0.08] sm:grid-cols-12">
            <div className="sm:col-span-7">
              <label className="block text-[13px] font-medium text-[#4b5565] dark:text-[#a3a9b8]">
                Your email for warnings
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-2 h-10 w-full rounded-[8px] border border-[#111827]/[0.10] bg-[#f5f7fa] px-3 text-[14px] outline-none focus:border-[#b45309] dark:border-[#eef0f5]/[0.10] dark:bg-[#1a1e28] dark:focus:border-[#e5942d]"
              />
            </div>

            <div className="sm:col-span-5">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[10px] bg-[#111827] px-5 text-[15px] font-medium text-[#ffffff] transition-colors duration-150 ease-ops hover:bg-[#1f2937] disabled:opacity-60 dark:bg-[#eef0f5] dark:text-[#0b0d14] dark:hover:bg-white"
              >
                <ShieldCheck className="h-4 w-4 text-[#16a34a]" strokeWidth={2} />
                <span>{submitting ? "Saving trip..." : "Protect My Trip"}</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-[8px] border border-[#dc2626]/30 bg-[#dc2626]/10 px-4 py-2 text-[13px] text-[#dc2626] dark:border-[#e5484d]/30 dark:text-[#e5484d]">
              <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.6} />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Station Walking Time Card */}
        <aside className="space-y-5 rounded-[16px] border border-[#111827]/[0.08] bg-[#ffffff] p-6 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2 text-[13px] font-medium text-[#b45309] dark:text-[#e5942d]">
              <span>
                {junctionStation?.name} ({junctionStation?.code})
              </span>
              <RouteMark className="h-3 w-6" />
            </div>
            <h2 className="mt-1 text-[22px] font-medium tracking-[-0.015em]">
              Station walking time: {totalWalkingMins} mins
            </h2>
            <p className="mt-2 text-[13px] leading-[20px] text-[#4b5565] dark:text-[#a3a9b8]">
              This is the safe time needed to get off Train 1, walk across
              platforms, and board Train 2.
            </p>
          </div>

          <div className="space-y-2.5 border-t border-[#111827]/[0.08] pt-4 text-[13px] dark:border-[#eef0f5]/[0.08]">
            <div className="flex items-center justify-between">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Station size ({platforms} platforms)
              </span>
              <span className="font-medium tabular-nums">
                {baseWalking} mins
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Changing platforms
              </span>
              <span className="font-medium tabular-nums">
                +{platformChange} mins
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#4b5565] dark:text-[#a3a9b8]">
                Busy station crowd
              </span>
              <span className="font-medium tabular-nums">+{crowdTime} mins</span>
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-3 text-[13px] dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
            <input
              type="checkbox"
              checked={samePlatform}
              onChange={(e) => setSamePlatform(e.target.checked)}
              className="h-4 w-4 rounded"
            />
            <span>My trains are on the same platform (saves 5 mins)</span>
          </label>

          <div className="rounded-[10px] border border-[#111827]/[0.08] bg-[#f5f7fa] p-3.5 text-[13px] dark:border-[#eef0f5]/[0.08] dark:bg-[#161a24]">
            <div className="font-medium">What our labels mean</div>
            <ul className="mt-2 space-y-1.5 text-[12px]">
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#30a46c]" />
                <span>
                  <strong>You will make it!</strong> — 15+ mins extra
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#e5942d]" />
                <span>
                  <strong>Hurry — tight!</strong> — 0 to 14 mins extra
                </span>
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#e5484d]" />
                <span>
                  <strong>You&apos;ll miss Train 2</strong> — No time left
                </span>
              </li>
            </ul>
          </div>
        </aside>
      </form>
    </div>
  );
}
