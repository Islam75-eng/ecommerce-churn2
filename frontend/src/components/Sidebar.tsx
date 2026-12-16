"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  DatabaseZap,
  LayoutDashboard,
  Menu,
  Users,
  X,
} from "lucide-react";

const NAV_ITEMS = [
  {
    href: "/",
    label: "Executive Overview",
    icon: LayoutDashboard,
    match: (path: string) => path === "/",
  },
  {
    href: "/customers",
    label: "Retention Action Center",
    icon: Users,
    match: (path: string) => path.startsWith("/customers"),
  },
  {
    href: "/data-models",
    label: "Data Sync & Models",
    icon: DatabaseZap,
    match: (path: string) => path.startsWith("/data-models"),
  },
];

function BrandHeader() {
  return (
    <Link href="/" className="flex items-center gap-3 px-1 py-1">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#121212] shadow-sm">
        <Activity className="h-5 w-5" aria-hidden="true" />
      </div>
      <div>
        <div className="text-base font-bold tracking-tight text-white">
          RetentionIQ
        </div>
        <div className="text-[11px] font-medium text-[#8E8E93]">
          Churn &amp; CLV Intelligence
        </div>
      </div>
    </Link>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navList = (
    <nav aria-label="Main navigation" className="mt-7 space-y-1.5">
      {NAV_ITEMS.map((item) => {
        const active = item.match(pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-[#262626] text-white"
                : "text-[#8E8E93] hover:bg-[#1E1E1E] hover:text-white"
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 transition-colors ${
                active ? "text-white" : "text-[#8E8E93] group-hover:text-white"
              }`}
              aria-hidden="true"
            />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  const footerInfo = (
    <div className="mt-auto rounded-2xl border border-[#262626] bg-[#1A1A1A] p-3.5 text-xs text-[#8E8E93]">
      <div className="font-semibold text-white">90-Day Scoring Window</div>
      <p className="mt-1 leading-relaxed text-[#8E8E93]">
        RFM+ behavioral features, Random Forest churn risk, XGBoost CLV (£ GBP).
      </p>
    </div>
  );

  return (
    <>
      {/* Desktop persistent floating obsidian rail */}
      <aside className="hidden lg:fixed lg:inset-y-3 lg:left-3 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:rounded-[24px] lg:bg-[#121212] lg:p-4 lg:text-white lg:shadow-[0_8px_28px_rgba(0,0,0,0.14)]">
        <BrandHeader />
        {navList}
        {footerInfo}
      </aside>

      {/* Mobile header bar */}
      <header className="sticky top-0 z-30 px-3 pt-3 lg:hidden">
        <div className="flex items-center justify-between rounded-[20px] bg-[#121212] px-4 py-3 text-white shadow-[0_4px_16px_rgba(0,0,0,0.12)]">
          <BrandHeader />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#262626] bg-[#1E1E1E] text-white hover:bg-[#262626]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-3 left-3 flex w-64 flex-col rounded-[24px] bg-[#121212] p-4 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <BrandHeader />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-xl p-1.5 text-[#8E8E93] hover:bg-[#1E1E1E] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {navList}
            {footerInfo}
          </div>
        </div>
      )}
    </>
  );
}
