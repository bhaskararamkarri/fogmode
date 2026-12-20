"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import { MobileBottomSheet } from "@/components/MobileBottomSheet";
import { searchStations } from "@/lib/api";
import type { StationInfo } from "@/lib/types";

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

function formatSubtitle(st: StationInfo): string {
  const parts: string[] = [];
  if (st.zone && st.zone !== "UNVERIFIED" && st.zone !== "TECHNICAL") {
    parts.push(st.zone);
  }
  if (st.state) {
    parts.push(st.state);
  }
  parts.push(`${st.platforms} platforms`);
  return parts.join(" · ");
}

export function formatStationValue(st: StationInfo): string {
  return `${formatStationTitle(st.name)} (${st.code})`;
}

export function StationPicker({
  label,
  value,
  onSelect,
  connectedFrom,
  connectedTo,
  travelDate,
  highlight = false,
  placeholder = "Type city, station name, or code",
}: {
  label: string;
  value: StationInfo | null;
  onSelect: (s: StationInfo) => void;
  connectedFrom?: string;
  connectedTo?: string;
  travelDate?: string;
  highlight?: boolean;
  placeholder?: string;
}) {
  const [query, setQuery] = useState(value ? formatStationValue(value) : "");
  const [results, setResults] = useState<StationInfo[]>([]);
  const [open, setOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (value) {
      setQuery(formatStationValue(value));
    }
  }, [value]);

  const fetchSuggestions = useCallback(
    async (searchText: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      try {
        const resp = await searchStations(searchText, {
          limit: 12,
          from: connectedFrom,
          to: connectedTo,
          date: travelDate,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setResults(resp.stations);
          setActiveIndex(resp.stations.length > 0 ? 0 : -1);
          setOpen(true);
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [connectedFrom, connectedTo, travelDate]
  );

  // Close dropdown on outside click and restore clean selected label if nothing new chosen
  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        if (value) {
          setQuery(formatStationValue(value));
        }
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [value]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      abortRef.current?.abort();
    };
  }, []);

  function scheduleSearch(val: string) {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchSuggestions(val.trim());
    }, 140);
  }

  function handleFocus() {
    const isShowingSelected = Boolean(
      value && query.trim() === formatStationValue(value)
    );
    if (isShowingSelected) {
      inputRef.current?.select();
      fetchSuggestions("");
    } else {
      fetchSuggestions(query.trim());
    }
  }

  function handleChange(val: string) {
    setQuery(val);
    scheduleSearch(val);
  }

  function handleClear() {
    setQuery("");
    inputRef.current?.focus();
    fetchSuggestions("");
  }

  function handlePick(st: StationInfo) {
    onSelect(st);
    setQuery(formatStationValue(st));
    setOpen(false);
    setMobileSheetOpen(false);
    setActiveIndex(-1);
  }

  function openMobileSheet() {
    setMobileSheetOpen(true);
    setQuery("");
    fetchSuggestions("");
    setTimeout(() => mobileInputRef.current?.focus(), 60);
  }

  function closeMobileSheet() {
    setMobileSheetOpen(false);
    if (value) setQuery(formatStationValue(value));
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      fetchSuggestions(
        value && query.trim() === formatStationValue(value) ? "" : query.trim()
      );
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0 ? -1 : (prev + 1) % results.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length === 0
          ? -1
          : (prev - 1 + results.length) % results.length
      );
    } else if (e.key === "Enter" && activeIndex >= 0 && results[activeIndex]) {
      e.preventDefault();
      handlePick(results[activeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      if (value) setQuery(formatStationValue(value));
    }
  }

  const connectedResults = results.filter((s) => (s.direct_trains ?? 0) > 0);
  const otherResults = results.filter((s) => (s.direct_trains ?? 0) <= 0);
  const hasContext = Boolean(connectedFrom || connectedTo);
  const contextLabel = connectedFrom
    ? `Direct trains from ${connectedFrom}`
    : connectedTo
    ? `Direct trains to ${connectedTo}`
    : "Popular stations";

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-[13px] font-semibold text-[#334155] dark:text-[#a3a9b8]">
        {label}
      </label>
      <div className="relative mt-2">
        {/* Mobile tap target opens keyboard-safe bottom sheet */}
        <button
          type="button"
          onClick={openMobileSheet}
          aria-label={`Select ${label}`}
          className={`flex h-12 w-full items-center gap-2.5 rounded-[14px] border px-3.5 text-left text-[15px] font-semibold md:hidden ${
            highlight
              ? "border-[#b45309]/40 bg-[#fffbeb] text-[#92400e] dark:border-[#f59e0b]/40 dark:bg-[#e5942d]/10 dark:text-[#eef0f5]"
              : "border-[#111622]/[0.12] bg-[#faf9f5] text-[#111622] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28] dark:text-[#eef0f5]"
          }`}
        >
          {highlight ? (
            <MapPin
              className="h-4 w-4 shrink-0 text-[#b45309] dark:text-[#f59e0b]"
              strokeWidth={1.9}
            />
          ) : (
            <Search
              className="h-4 w-4 shrink-0 text-[#64748b] dark:text-[#7a8296]"
              strokeWidth={1.9}
            />
          )}
          <span className="min-w-0 flex-1 truncate">
            {value ? formatStationValue(value) : placeholder}
          </span>
        </button>

        {/* Desktop inline combobox */}
        <div className="hidden md:block">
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
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleChange(e.target.value)}
            onFocus={handleFocus}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            role="combobox"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-autocomplete="list"
            className={`h-11 w-full rounded-[12px] border pl-10 pr-9 text-[14px] font-medium outline-none transition-colors duration-150 ease-ops ${
              highlight
                ? "border-[#b45309]/40 bg-[#fffbeb] text-[#92400e] focus:border-[#b45309] dark:border-[#f59e0b]/40 dark:bg-[#e5942d]/10 dark:text-[#eef0f5]"
                : "border-[#111622]/[0.12] bg-[#faf9f5] text-[#111622] focus:border-[#b45309] dark:border-[#eef0f5]/[0.12] dark:bg-[#1a1e28] dark:text-[#eef0f5]"
            }`}
          />
          {query && (
            <button
              type="button"
              onClick={handleClear}
              aria-label={`Clear ${label}`}
              className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full text-[#64748b] hover:bg-[#111622]/[0.06] hover:text-[#111622] dark:text-[#8b93a7] dark:hover:bg-white/10 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {/* Mobile Keyboard-Safe Bottom Sheet Picker */}
      <MobileBottomSheet
        open={mobileSheetOpen}
        title={`Pick ${label}`}
        onClose={closeMobileSheet}
      >
        <div className="space-y-3 pb-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#b45309]"
              strokeWidth={2}
            />
            <input
              ref={mobileInputRef}
              type="text"
              value={query}
              onChange={(e) => handleChange(e.target.value)}
              placeholder="Type city, station name, or code"
              className="h-12 w-full rounded-[14px] border-2 border-[#d97706] bg-[#fffbf2] pl-10 pr-10 text-[15px] font-semibold text-[#111622] outline-none dark:border-[#f59e0b] dark:bg-[#1a1e28] dark:text-[#eef0f5]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  fetchSuggestions("");
                  mobileInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full text-[#64748b]"
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
          </div>

          {loading && results.length === 0 ? (
            <div className="py-6 text-center text-[13px] text-[#64748b]">
              Finding matching stations...
            </div>
          ) : results.length === 0 ? (
            <div className="py-6 text-center text-[13px] text-[#64748b]">
              No matching stations found. Try Hyderabad or BZA.
            </div>
          ) : (
            <div className="space-y-3">
              {connectedResults.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[#15803d] dark:text-[#5ad297]">
                    {contextLabel}
                  </div>
                  <div className="space-y-2">
                    {connectedResults.map((st) => {
                      const trains = st.direct_trains ?? 0;
                      const isSelected = value?.code === st.code;
                      return (
                        <button
                          key={st.code}
                          type="button"
                          onClick={() => handlePick(st)}
                          className={`flex min-h-[54px] w-full items-center justify-between gap-2 rounded-[14px] border px-3.5 py-2.5 text-left ${
                            isSelected
                              ? "border-[#d97706]/40 bg-[#fef3c7] dark:bg-[#e5942d]/20"
                              : "border-[#111622]/[0.06] bg-[#faf9f5] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[14px] font-bold text-[#111622] dark:text-[#eef0f5]">
                                {formatStationTitle(st.name)}
                              </span>
                              <span className="shrink-0 rounded bg-[#111622]/[0.08] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#334155] dark:bg-white/10 dark:text-[#cbd5e1]">
                                {st.code}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[#64748b] dark:text-[#8b93a7]">
                              {formatSubtitle(st)}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-[#dcfce7] px-2.5 py-1 text-[11px] font-bold text-[#15803d] tabular-nums dark:bg-[#30a46c]/20 dark:text-[#5ad297]">
                            {trains} {trains === 1 ? "train" : "trains"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {otherResults.length > 0 && (
                <div>
                  <div className="mb-1.5 px-1 text-[10px] font-bold uppercase tracking-wider text-[#64748b] dark:text-[#8b93a7]">
                    {connectedResults.length > 0
                      ? "Other matching stations"
                      : hasContext && !query.trim()
                      ? contextLabel
                      : query.trim()
                      ? "Matching stations"
                      : "Popular stations"}
                  </div>
                  <div className="space-y-2">
                    {otherResults.map((st) => {
                      const isSelected = value?.code === st.code;
                      return (
                        <button
                          key={st.code}
                          type="button"
                          onClick={() => handlePick(st)}
                          className={`flex min-h-[52px] w-full items-center justify-between gap-2 rounded-[14px] border px-3.5 py-2.5 text-left ${
                            isSelected
                              ? "border-[#d97706]/40 bg-[#fef3c7] dark:bg-[#e5942d]/20"
                              : "border-[#111622]/[0.06] bg-[#faf9f5] dark:border-[#eef0f5]/[0.08] dark:bg-[#1a1e28]"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-[14px] font-bold text-[#111622] dark:text-[#eef0f5]">
                                {formatStationTitle(st.name)}
                              </span>
                              <span className="shrink-0 rounded bg-[#111622]/[0.08] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#334155] dark:bg-white/10 dark:text-[#cbd5e1]">
                                {st.code}
                              </span>
                            </div>
                            <div className="mt-0.5 truncate text-[11px] text-[#64748b] dark:text-[#8b93a7]">
                              {formatSubtitle(st)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </MobileBottomSheet>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute z-30 mt-1.5 hidden max-h-72 w-full min-w-[280px] overflow-auto rounded-[16px] border border-[#111622]/[0.12] bg-white py-1.5 shadow-[0_14px_34px_rgba(17,22,34,0.14)] dark:border-[#eef0f5]/[0.14] dark:bg-[#141822] md:block"
        >
          {loading && results.length === 0 ? (
            <div className="px-4 py-3 text-[13px] text-[#64748b] dark:text-[#8b93a7]">
              Finding matching stations...
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-3 text-[13px] text-[#64748b] dark:text-[#8b93a7]">
              No matching stations found. Try a city name like{" "}
              <span className="font-semibold text-[#111622] dark:text-[#eef0f5]">
                Hyderabad
              </span>{" "}
              or a code like{" "}
              <span className="font-semibold text-[#111622] dark:text-[#eef0f5]">
                BZA
              </span>
              .
            </div>
          ) : (
            <>
              {connectedResults.length > 0 && (
                <div>
                  <div className="px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#15803d] dark:text-[#5ad297]">
                    {contextLabel}
                  </div>
                  <ul>
                    {connectedResults.map((st) => {
                      const flatIndex = results.indexOf(st);
                      const isActive = flatIndex === activeIndex;
                      const trains = st.direct_trains ?? 0;
                      return (
                        <li key={st.code}>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={() => handlePick(st)}
                            className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors ${
                              isActive
                                ? "bg-[#fef3c7]/70 dark:bg-[#1f2636]"
                                : "hover:bg-[#faf9f5] dark:hover:bg-[#1a1e28]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[13px] font-semibold text-[#111622] dark:text-[#eef0f5]">
                                  {formatStationTitle(st.name)}
                                </span>
                                <span className="shrink-0 rounded bg-[#111622]/[0.07] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#334155] dark:bg-white/10 dark:text-[#cbd5e1]">
                                  {st.code}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-[#64748b] dark:text-[#8b93a7]">
                                {formatSubtitle(st)}
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-[#f0fdf4] px-2.5 py-0.5 text-[11px] font-bold text-[#15803d] tabular-nums dark:bg-[#30a46c]/15 dark:text-[#5ad297]">
                              {trains} {trains === 1 ? "train" : "trains"}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {otherResults.length > 0 && (
                <div
                  className={
                    connectedResults.length > 0
                      ? "mt-1 border-t border-[#111622]/[0.08] pt-1 dark:border-[#eef0f5]/[0.08]"
                      : ""
                  }
                >
                  <div className="px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[#64748b] dark:text-[#8b93a7]">
                    {connectedResults.length > 0
                      ? "Other matching stations"
                      : hasContext && !query.trim()
                      ? contextLabel
                      : query.trim()
                      ? "Matching stations"
                      : "Popular stations"}
                  </div>
                  <ul>
                    {otherResults.map((st) => {
                      const flatIndex = results.indexOf(st);
                      const isActive = flatIndex === activeIndex;
                      return (
                        <li key={st.code}>
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onMouseEnter={() => setActiveIndex(flatIndex)}
                            onClick={() => handlePick(st)}
                            className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition-colors ${
                              isActive
                                ? "bg-[#fef3c7]/70 dark:bg-[#1f2636]"
                                : "hover:bg-[#faf9f5] dark:hover:bg-[#1a1e28]"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-[13px] font-semibold text-[#111622] dark:text-[#eef0f5]">
                                  {formatStationTitle(st.name)}
                                </span>
                                <span className="shrink-0 rounded bg-[#111622]/[0.07] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#334155] dark:bg-white/10 dark:text-[#cbd5e1]">
                                  {st.code}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-[#64748b] dark:text-[#8b93a7]">
                                {formatSubtitle(st)}
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
