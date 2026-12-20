"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

export function MobileBottomSheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <button
        type="button"
        aria-label="Close dialog"
        onClick={onClose}
        className="absolute inset-0 h-full w-full cursor-default bg-[#111622]/50 backdrop-blur-[2px]"
      />
      <div className="relative z-10 flex max-h-[88dvh] w-full flex-col rounded-t-[28px] border-t border-[#111622]/[0.08] bg-white pb-[max(16px,env(safe-area-inset-bottom))] shadow-[0_-16px_48px_rgba(17,22,34,0.28)] dark:border-[#eef0f5]/[0.12] dark:bg-[#11141c]">
        <div className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-[#cbd5e1] dark:bg-[#3f4658]" />
        <div className="flex shrink-0 items-center justify-between border-b border-[#111622]/[0.07] px-5 py-3 dark:border-[#eef0f5]/[0.08]">
          <h2 className="text-[16px] font-bold text-[#111622] dark:text-[#eef0f5]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f1f5f9] text-[#475569] dark:bg-[#1a1e28] dark:text-[#a3a9b8]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3">
          {children}
        </div>
      </div>
    </div>,
    document.body
  );
}
