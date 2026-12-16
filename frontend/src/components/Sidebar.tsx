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
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
        <Activity className="h-5 w-5" aria-hidden="true" />
      </div>
      <div>
        <div className="text-base font-bold tracking-tight text-slate-900">
          RetentionIQ
        </div>
        <div className="text-[11px] font-medium text-slate-500">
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
    <nav aria-label="Main navigation" className="mt-6 space-y-1">
      {NAV_ITEMS.map((item) => {
        const active = item.match(pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? "bg-indigo-50 text-indigo-700"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 ${
                active ? "text-indigo-600" : "text-slate-400"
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
    <div className="mt-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
      <div className="font-semibold text-slate-800">90-Day Scoring Window</div>
      <p className="mt-1 leading-relaxed text-slate-500">
        RFM+ behavioral features, Random Forest churn risk, XGBoost CLV (£ GBP).
      </p>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-slate-200 lg:bg-white lg:px-4 lg:py-5">
        <BrandHeader />
        {navList}
        {footerInfo}
      </aside>

      {/* Mobile header bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
        <BrandHeader />
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 left-0 flex w-64 flex-col border-r border-slate-200 bg-white px-4 py-5 shadow-xl">
            <div className="flex items-center justify-between">
              <BrandHeader />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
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
