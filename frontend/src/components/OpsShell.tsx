"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, Bell, Compass, Moon, PlusCircle, Sun } from "lucide-react";
import { RouteMark } from "@/components/RouteMark";

const NAV_ITEMS = [
  { href: "/", label: "Overview", icon: Compass },
  { href: "/plan", label: "Plan journey", icon: PlusCircle },
  { href: "/monitor", label: "Fleet monitor", icon: Activity },
  { href: "/alerts", label: "Alerts", icon: Bell },
];

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [dark, setDark] = useState(true);

  useEffect(() => {
    const saved = window.localStorage.getItem("fogmode-theme");
    const isDark = saved ? saved === "dark" : true;
    setDark(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    window.localStorage.setItem("fogmode-theme", next ? "dark" : "light");
    document.documentElement.classList.toggle("dark", next);
  }

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#111827] dark:bg-[#0b0d14] dark:text-[#eef0f5]">
      <header className="sticky top-0 z-30 border-b border-[#111827]/[0.08] bg-[#ffffff] dark:border-[#eef0f5]/[0.08] dark:bg-[#07080d]">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-3 text-[#111827] transition-opacity duration-150 ease-ops hover:opacity-80 dark:text-[#eef0f5]"
          >
            <RouteMark className="h-3 w-7" />
            <span className="text-[17px] font-medium leading-none tracking-[-0.01em]">
              Fog Mode
            </span>
          </Link>

          <nav className="flex items-center gap-1">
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
                  className={`flex h-9 items-center gap-2 rounded-[8px] px-3 text-[14px] font-normal transition-colors duration-150 ease-ops ${
                    active
                      ? "bg-[#eceff4] font-medium text-[#111827] dark:bg-[#1a1e28] dark:text-[#eef0f5] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                      : "text-[#4b5565] hover:bg-[#eceff4]/70 hover:text-[#111827] dark:text-[#a3a9b8] dark:hover:bg-[#11141c] dark:hover:text-[#eef0f5]"
                  }`}
                >
                  <Icon
                    className="h-4 w-4 shrink-0 text-[#6b7487] dark:text-[#7a8296]"
                    strokeWidth={1.5}
                  />
                  <span className="hidden sm:inline">{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={toggleTheme}
              data-testid="theme-toggle"
              aria-label="Toggle Dark and Light theme"
              className="ml-2 flex h-9 items-center gap-2 rounded-[8px] border border-[#111827]/[0.08] bg-[#eceff4] px-3 text-[13px] font-normal text-[#4b5565] transition-colors duration-150 ease-ops hover:text-[#111827] dark:border-[#eef0f5]/[0.08] dark:bg-[#11141c] dark:text-[#a3a9b8] dark:hover:text-[#eef0f5]"
            >
              {dark ? (
                <>
                  <Sun className="h-4 w-4 text-[#7a8296]" strokeWidth={1.5} />
                  <span className="hidden md:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-[#6b7487]" strokeWidth={1.5} />
                  <span className="hidden md:inline">Dark</span>
                </>
              )}
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
        {children}
      </main>
    </div>
  );
}
