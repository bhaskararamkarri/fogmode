"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Search,
  TrainFront,
} from "lucide-react";
import { getZoneStations, listZones } from "@/lib/api";
import type { StationInfo, ZoneInfo } from "@/lib/types";

function formatStationTitle(rawName: string): string {
  return rawName
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      if (word === "jn" || word === "csmt" || word === "cst") {
        return word.toUpperCase();
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");
}

const PAGE_SIZE = 60;

export default function ZonesPage() {
  const [zones, setZones] = useState<ZoneInfo[]>([]);
  const [verifiedCount, setVerifiedCount] = useState(0);
  const [unverifiedCount, setUnverifiedCount] = useState(0);
  const [loadingZones, setLoadingZones] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedZone, setSelectedZone] = useState<string>("SCoR");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [offset, setOffset] = useState(0);

  const [activeZoneInfo, setActiveZoneInfo] = useState<ZoneInfo | null>(null);
  const [stations, setStations] = useState<StationInfo[]>([]);
  const [totalStations, setTotalStations] = useState(0);
  const [loadingStations, setLoadingStations] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setOffset(0);
    }, 180);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let active = true;
    setLoadingZones(true);
    listZones()
      .then((res) => {
        if (!active) return;
        setZones(res.zones);
        setVerifiedCount(res.verified_station_count);
        setUnverifiedCount(res.unverified_station_count);
        if (res.zones.length > 0) {
          setSelectedZone((prev) =>
            res.zones.some((z) => z.code === prev) ? prev : res.zones[0].code
          );
        }
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoadingZones(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedZone) return;
    let active = true;
    setLoadingStations(true);
    getZoneStations(selectedZone, {
      q: debouncedSearch.trim(),
      limit: PAGE_SIZE,
      offset,
    })
      .then((res) => {
        if (!active) return;
        setActiveZoneInfo(res.zone);
        setStations(res.stations);
        setTotalStations(res.total_stations);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoadingStations(false);
      });
    return () => {
      active = false;
    };
  }, [selectedZone, debouncedSearch, offset]);

  function selectZone(code: string) {
    setSelectedZone(code);
    setOffset(0);
    setSearch("");
    setDebouncedSearch("");
  }

  const pageStart = totalStations === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + PAGE_SIZE, totalStations);
  const canPrev = offset > 0;
  const canNext = offset + PAGE_SIZE < totalStations;

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-bold leading-[1.15] tracking-[-0.03em] text-[#111622] dark:text-[#eef0f5] sm:text-[32px]">
            Railway Zones & Stations
          </h1>
          <p className="mt-1 text-[15px] text-[#475569] dark:text-[#a3a9b8]">
            Browse all 18 official Indian Railways zones plus Konkan Railway and
            see every station inside each zone.
          </p>
        </div>
        {!loadingZones && (
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="rounded-full bg-[#f0fdf4] px-3.5 py-1.5 font-semibold text-[#15803d] dark:bg-[#30a46c]/15 dark:text-[#5ad297]">
              {verifiedCount.toLocaleString("en-IN")} stations matched to zones
            </span>
            {unverifiedCount > 0 && (
              <span className="rounded-full bg-[#f1f5f9] px-3.5 py-1.5 font-medium text-[#475569] dark:bg-[#1a1e28] dark:text-[#a3a9b8]">
                {unverifiedCount} still being checked
              </span>
            )}
          </div>
        )}
      </section>

      {error && (
        <div className="rounded-[16px] border border-[#dc2626]/20 bg-[#fef2f2] px-4 py-3 text-[13px] text-[#b91c1c] dark:border-[#e5484d]/30 dark:bg-[#e5484d]/10 dark:text-[#fca5a5]">
          {error}
        </div>
      )}

      {/* Mobile Swipeable Zone Pills (< lg) */}
      {!loadingZones && zones.length > 0 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
          {zones.map((z) => {
            const active = z.code === selectedZone;
            return (
              <button
                key={z.code}
                type="button"
                onClick={() => selectZone(z.code)}
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-[12px] font-bold transition-colors ${
                  active
                    ? "bg-[#111622] text-white dark:bg-[#f59e0b] dark:text-[#0b0d14]"
                    : "border border-[#111622]/[0.1] bg-white text-[#334155] dark:border-[#eef0f5]/[0.12] dark:bg-[#11141c] dark:text-[#cbd5e1]"
                }`}
              >
                {z.code} · {z.station_count.toLocaleString("en-IN")}
              </button>
            );
          })}
        </div>
      )}

      {/* Mobile Selected Zone Photo Banner (< lg) */}
      {activeZoneInfo && (
        <div className="relative h-[116px] overflow-hidden rounded-[20px] shadow-[0_8px_22px_rgba(17,22,34,0.12)] lg:hidden">
          <Image
            src="/scene-platform.jpg"
            alt="Indian railway station platform"
            fill
            className="object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0b0d14]/92 via-[#0b0d14]/60 to-[#0b0d14]/25"
          />
          <div className="absolute inset-0 flex flex-col justify-between p-3.5 text-white">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#fcd34d]">
              {activeZoneInfo.code} ·{" "}
              {activeZoneInfo.category === "metro"
                ? "Metro zone"
                : activeZoneInfo.category === "psu"
                ? "Konkan Railway"
                : "Official IR zone"}
            </span>
            <div>
              <div className="text-[18px] font-extrabold leading-tight">
                {activeZoneInfo.name}
              </div>
              <div className="mt-0.5 text-[11px] text-white/85">
                HQ: {activeZoneInfo.headquarters} ·{" "}
                {activeZoneInfo.station_count.toLocaleString("en-IN")} stations
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        {/* Left: All 19 Zones (Desktop Sidebar >= lg) */}
        <aside className="hidden rounded-[22px] border border-[#111622]/[0.08] bg-white p-3 shadow-[0_4px_16px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] lg:block">
          <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#64748b] dark:text-[#8b93a7]">
            All {zones.length || 19} Zones
          </div>
          {loadingZones ? (
            <div className="px-3 py-6 text-[13px] text-[#64748b] dark:text-[#8b93a7]">
              Loading zones...
            </div>
          ) : (
            <ul className="max-h-[680px] space-y-1 overflow-y-auto pr-1">
              {zones.map((z) => {
                const active = z.code === selectedZone;
                return (
                  <li key={z.code}>
                    <button
                      type="button"
                      onClick={() => selectZone(z.code)}
                      className={`flex w-full items-center justify-between gap-3 rounded-[14px] px-3 py-2.5 text-left transition-colors ${
                        active
                          ? "bg-[#fef3c7] text-[#92400e] dark:bg-[#e5942d]/20 dark:text-[#fcd34d]"
                          : "text-[#111622] hover:bg-[#faf9f5] dark:text-[#eef0f5] dark:hover:bg-[#1a1e28]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-[#111622]/[0.07] px-1.5 py-0.5 font-mono text-[11px] font-bold dark:bg-white/10">
                            {z.code}
                          </span>
                          <span className="truncate text-[13px] font-semibold">
                            {z.name}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#64748b] dark:text-[#8b93a7]">
                          HQ: {z.headquarters}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                          active
                            ? "bg-white/80 text-[#b45309] dark:bg-[#11141c] dark:text-[#f59e0b]"
                            : "bg-[#f1f5f9] text-[#475569] dark:bg-[#1a1e28] dark:text-[#a3a9b8]"
                        }`}
                      >
                        {z.station_count}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Right: Stations in Selected Zone */}
        <section className="rounded-[22px] border border-[#111622]/[0.08] bg-white p-5 shadow-[0_4px_16px_rgba(17,22,34,0.03)] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c]">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#111622]/[0.07] pb-4 dark:border-[#eef0f5]/[0.08]">
            <div className="hidden lg:block">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-[12px] bg-[#fef3c7] text-[#b45309] dark:bg-[#e5942d]/15 dark:text-[#f59e0b]">
                  <MapPin className="h-4 w-4" strokeWidth={2} />
                </span>
                <div>
                  <h2 className="text-[20px] font-bold text-[#111622] dark:text-[#eef0f5]">
                    {activeZoneInfo?.name || selectedZone}{" "}
                    <span className="font-mono text-[15px] text-[#64748b] dark:text-[#8b93a7]">
                      ({activeZoneInfo?.code || selectedZone})
                    </span>
                  </h2>
                  {activeZoneInfo && (
                    <p className="text-[12px] text-[#64748b] dark:text-[#8b93a7]">
                      Headquarters: {activeZoneInfo.headquarters} ·{" "}
                      {activeZoneInfo.station_count.toLocaleString("en-IN")}{" "}
                      stations
                    </p>
                  )}
                </div>
              </div>
              {activeZoneInfo?.note && (
                <p className="mt-2.5 max-w-[680px] text-[12px] text-[#475569] dark:text-[#a3a9b8]">
                  {activeZoneInfo.note}
                </p>
              )}
            </div>

            <div className="relative w-full sm:w-[270px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748b]"
                strokeWidth={2}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Filter in ${selectedZone}...`}
                className="h-10 w-full rounded-[12px] border border-[#111622]/[0.12] bg-[#faf9f5] pl-9 pr-3 text-[13px] text-[#111622] outline-none transition-colors focus:border-[#b45309] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28] dark:text-[#eef0f5]"
              />
            </div>
          </div>

          {loadingStations ? (
            <div className="py-12 text-center text-[13px] text-[#64748b] dark:text-[#8b93a7]">
              Loading stations...
            </div>
          ) : stations.length === 0 ? (
            <div className="py-12 text-center">
              <TrainFront className="mx-auto h-8 w-8 text-[#cbd5e1] dark:text-[#3f4658]" />
              <p className="mt-3 text-[14px] font-semibold text-[#111622] dark:text-[#eef0f5]">
                {activeZoneInfo?.category === "metro"
                  ? "Rapid transit metro zone"
                  : "No matching stations in this zone"}
              </p>
              <p className="mt-1 text-[13px] text-[#64748b] dark:text-[#8b93a7]">
                {activeZoneInfo?.category === "metro"
                  ? "Metro Railway, Kolkata is included in the official 18-zone directory. Mainline intercity train routes do not stop at metro stations."
                  : "Try clearing your filter or picking another zone on the left."}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Stacked Station Cards (< md) */}
              <div className="mt-4 space-y-2.5 md:hidden">
                {stations.map((st) => (
                  <div
                    key={st.code}
                    className="flex items-center justify-between gap-3 rounded-[16px] border border-[#111622]/[0.07] bg-[#faf9f5] px-3.5 py-3 dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-bold text-[#111622] dark:text-[#eef0f5]">
                          {formatStationTitle(st.name)}
                        </span>
                        <span className="shrink-0 rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#334155] dark:bg-white/10 dark:text-[#eef0f5]">
                          {st.code}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#64748b] dark:text-[#8b93a7]">
                        {st.state ? `${st.state} · ` : ""}
                        {st.platforms} platforms
                      </div>
                    </div>
                    <Link
                      href="/plan"
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#fef3c7] px-3 text-[12px] font-bold text-[#b45309] dark:bg-[#e5942d]/20 dark:text-[#fcd34d]"
                    >
                      Plan
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[#111622]/[0.08] text-[11px] font-bold uppercase tracking-wider text-[#64748b] dark:border-[#eef0f5]/[0.08] dark:text-[#8b93a7]">
                      <th className="py-2.5 pr-3">Code</th>
                      <th className="py-2.5 pr-3">Station name</th>
                      <th className="py-2.5 pr-3">State</th>
                      <th className="py-2.5 pr-3">Platforms</th>
                      <th className="py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#111622]/[0.05] dark:divide-[#eef0f5]/[0.06]">
                    {stations.map((st) => (
                      <tr
                        key={st.code}
                        className="hover:bg-[#faf9f5] dark:hover:bg-[#1a1e28]/60"
                      >
                        <td className="py-2.5 pr-3">
                          <span className="rounded bg-[#111622]/[0.06] px-2 py-0.5 font-mono text-[12px] font-semibold text-[#111622] dark:bg-white/10 dark:text-[#eef0f5]">
                            {st.code}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-medium text-[#111622] dark:text-[#eef0f5]">
                          {formatStationTitle(st.name)}
                        </td>
                        <td className="py-2.5 pr-3 text-[#64748b] dark:text-[#8b93a7]">
                          {st.state || "—"}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[12px] text-[#475569] tabular-nums dark:text-[#a3a9b8]">
                          {st.platforms}
                        </td>
                        <td className="py-2.5 text-right">
                          <Link
                            href="/plan"
                            className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#b45309] hover:underline dark:text-[#f59e0b]"
                          >
                            Plan trip
                            <ArrowRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#111622]/[0.07] pt-4 text-[12px] text-[#64748b] dark:border-[#eef0f5]/[0.08] dark:text-[#8b93a7]">
                <span>
                  Showing <strong className="text-[#111622] dark:text-[#eef0f5]">{pageStart}–{pageEnd}</strong> of{" "}
                  <strong className="text-[#111622] dark:text-[#eef0f5]">{totalStations.toLocaleString("en-IN")}</strong>{" "}
                  stations
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!canPrev}
                    onClick={() => setOffset((v) => Math.max(0, v - PAGE_SIZE))}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#111622]/15 px-3 font-semibold text-[#111622] disabled:opacity-40 dark:border-[#eef0f5]/15 dark:text-[#eef0f5]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={!canNext}
                    onClick={() => setOffset((v) => v + PAGE_SIZE)}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#111622]/15 px-3 font-semibold text-[#111622] disabled:opacity-40 dark:border-[#eef0f5]/15 dark:text-[#eef0f5]"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
