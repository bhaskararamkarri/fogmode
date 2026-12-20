"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Home, Moon, PlusCircle, Sun, TrainFront } from "lucide-react";
import { RouteMark } from "@/components/RouteMark";
import { listAlerts, listJourneys } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/", label: "Home", mobileLabel: "Home", icon: Home },
  { href: "/plan", label: "Plan trip", mobileLabel: "Plan", icon: PlusCircle },
  { href: "/monitor", label: "My trips", mobileLabel: "Trips", icon: TrainFront },
  { href: "/alerts", label: "Alerts", mobileLabel: "Alerts", icon: Bell },
];

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [dark, setDark] = useState(false);
  const [alertCount, setAlertCount] = useState(0);

  useEffect(() => {
    const saved = window.localStorage.getItem("fogmode-theme");
    const isDark = saved ? saved === "dark" : false;
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([listAlerts("demo-user"), listJourneys("demo-user")])
      .then(([res, jRes]) => {
        if (!active) return;
        const activeIds = new Set(
          (jRes.journeys || []).map((j) => j.journey_id)
        );
        const keys = new Set(
          (res.alerts || [])
            .filter((a) => activeIds.size === 0 || activeIds.has(a.journey_id))
            .map((a) => `${a.journey_id}-${a.new_risk}-${a.junction_code}`)
        );
        setAlertCount(keys.size);
      })
      .catch(() => {
        if (active) setAlertCount(0);
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    window.localStorage.setItem("fogmode-theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  }

  return (
    <div className="min-h-screen bg-[#f5f3ee] text-[#111622] dark:bg-[#0b0d14] dark:text-[#eef0f5]">
      <header className="sticky top-0 z-30 border-b border-[#111622]/[0.07] bg-white/92 backdrop-blur-md dark:border-[#eef0f5]/[0.08] dark:bg-[#07080d]/95">
        <div className="mx-auto flex h-[56px] max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6 md:h-[68px] lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-2.5 transition-opacity duration-150 ease-ops hover:opacity-85 md:gap-3"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-[#111622] text-white shadow-sm dark:bg-[#1a1e28] md:h-10 md:w-10 md:rounded-[12px]">
              <RouteMark className="h-3 w-5 md:w-6" />
            </span>
            <span className="shrink-0 whitespace-nowrap text-[17px] font-bold leading-none tracking-[-0.025em] text-[#111622] dark:text-[#eef0f5] md:text-[18px]">
              Fog Mode
            </span>
          </Link>

          {/* Desktop centered pill dock */}
          <nav className="hidden items-center gap-1 rounded-full border border-[#111622]/[0.08] bg-[#f5f3ee]/85 p-1 dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] md:flex">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex h-9 items-center gap-2 rounded-full px-4 text-[14px] transition-colors duration-150 ease-ops ${
                    active
                      ? "bg-white font-semibold text-[#b45309] shadow-sm dark:bg-[#1a1e28] dark:text-[#f59e0b]"
                      : "font-medium text-[#475569] hover:text-[#111622] dark:text-[#a3a9b8] dark:hover:text-[#eef0f5]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.85} />
                  <span>{item.label}</span>
                  {item.href === "/alerts" && alertCount > 0 && (
                    <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#dc2626] px-1.5 text-[11px] font-bold text-white tabular-nums">
                      {alertCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={toggleTheme}
            data-testid="theme-toggle"
            aria-label="Toggle Light and Dark theme"
            className="flex h-9 items-center gap-1.5 rounded-full border border-[#111622]/[0.12] bg-white px-3 text-[12px] font-semibold text-[#334155] transition-colors duration-150 ease-ops hover:bg-[#f5f3ee] dark:border-[#eef0f5]/[0.10] dark:bg-[#11141c] dark:text-[#a3a9b8] dark:hover:text-[#eef0f5] md:gap-2 md:px-3.5 md:text-[13px]"
          >
            {dark ? (
              <>
                <Sun className="h-4 w-4 text-[#f59e0b]" strokeWidth={1.85} />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-4 w-4 text-[#475569]" strokeWidth={1.85} />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] px-4 pb-28 pt-4 sm:px-6 md:py-8 lg:px-8">
        {children}
      </main>

      {/* Mobile floating thumb-zone tab bar */}
      <nav
        aria-label="Primary mobile navigation"
        className="fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-3 right-3 z-40 grid grid-cols-4 rounded-[24px] border border-[#111622]/[0.08] bg-white/95 p-1.5 shadow-[0_10px_30px_rgba(17,22,34,0.14)] backdrop-blur-lg dark:border-[#eef0f5]/[0.12] dark:bg-[#131722]/95 dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)] md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : item.href === "/monitor"
              ? pathname.startsWith("/monitor") || pathname.startsWith("/journeys")
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[11px] transition-colors ${
                active
                  ? "bg-[#fef3c7] font-bold text-[#b45309] dark:bg-[#f59e0b]/20 dark:text-[#fbbf24]"
                  : "font-semibold text-[#64748b] dark:text-[#94a3b8]"
              }`}
            >
              <Icon className="h-[19px] w-[19px]" strokeWidth={active ? 2.2 : 1.85} />
              <span>{item.mobileLabel}</span>
              {item.href === "/alerts" && alertCount > 0 && (
                <span className="absolute right-[18%] top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 border-white bg-[#dc2626] px-1 text-[10px] font-bold leading-none text-white tabular-nums dark:border-[#131722]">
                  {alertCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
