"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  DatabaseZap,
  LayoutDashboard,
  Menu,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";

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

function BrandHeader({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link
      href="/"
      title={collapsed ? "RetentionIQ — Revenue & Churn AI" : undefined}
      className={`flex items-center py-1 ${
        collapsed ? "justify-center px-0" : "gap-3 px-1"
      }`}
    >
      <BrandLogo />
      {!collapsed && (
        <div className="min-w-0">
          <div className="truncate text-[15px] font-semibold tracking-tight text-[#F5F7FA]">
            RetentionIQ
          </div>
          <div className="truncate text-[11px] font-medium text-[#687082]">
            Revenue &amp; Churn AI
          </div>
        </div>
      )}
    </Link>
  );
}

interface SidebarProps {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export function Sidebar({ collapsed = false, onToggleCollapse }: SidebarProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const renderNavList = (isCollapsed: boolean, isDesktop: boolean) => (
    <nav aria-label="Main navigation" className="mt-7 space-y-1.5">
      {NAV_ITEMS.map((item) => {
        const active = item.match(pathname);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            title={isCollapsed ? item.label : undefined}
            aria-label={item.label}
            onClick={(e) => {
              if (isDesktop) {
                if (pathname === item.href && onToggleCollapse) {
                  e.preventDefault();
                  onToggleCollapse();
                }
              } else {
                setMobileOpen(false);
              }
            }}
            className={`group relative flex items-center rounded-xl text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              isCollapsed
                ? "mx-auto h-11 w-11 justify-center px-0"
                : "gap-3 px-3.5 py-2.5"
            } ${
              active
                ? "border border-white/10 bg-[#1A1D26] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
                : "border border-transparent text-[#8B93A7] hover:bg-[#141720] hover:text-white"
            }`}
          >
            <Icon
              className={`h-4 w-4 shrink-0 transition-colors ${
                active
                  ? "text-white"
                  : "text-[#687082] group-hover:text-[#E6E8EE]"
              }`}
              aria-hidden="true"
            />
            {!isCollapsed && <span className="truncate">{item.label}</span>}
            {isCollapsed && (
              <span className="pointer-events-none absolute left-full z-50 ml-3 hidden whitespace-nowrap rounded-lg border border-[#222530] bg-[#12141A] px-3 py-1.5 text-xs font-medium text-[#F5F7FA] shadow-2xl group-hover:block">
                {item.label}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const renderFooterInfo = (isCollapsed: boolean) =>
    isCollapsed ? (
      <div
        title="90-Day Scoring Window — RFM+ · Random Forest · XGBoost CLV"
        className="relative mt-auto mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#222530] bg-[#13161E] text-xs font-semibold tracking-tight text-[#E6E8EE] tabular-nums"
      >
        90d
        <span
          aria-hidden="true"
          className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#10B981] shadow-[0_0_6px_rgba(16,185,129,0.75)]"
        />
      </div>
    ) : (
      <div className="mt-auto rounded-xl border border-[#222530] bg-[#13161E] p-3.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-medium text-[#E6E8EE]">
            90-Day Scoring Window
          </span>
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full bg-[#10B981] shadow-[0_0_8px_rgba(16,185,129,0.75)]"
          />
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-[#687082]">
          RFM+ &middot; Random Forest &middot; XGBoost CLV
        </p>
      </div>
    );

  return (
    <>
      {/* Desktop persistent floating obsidian rail */}
      <aside
        className={`hidden lg:fixed lg:inset-y-3 lg:left-3 lg:z-30 lg:flex lg:flex-col lg:overflow-visible lg:rounded-2xl lg:border lg:border-[#222530] lg:bg-[#0E1015] lg:text-[#F5F7FA] lg:shadow-[0_16px_40px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.04)] transition-[width] duration-200 ease-out ${
          collapsed ? "lg:w-[76px] lg:px-3 lg:py-4" : "lg:w-64 lg:p-4"
        }`}
      >
        <BrandHeader collapsed={collapsed} />
        {renderNavList(collapsed, true)}
        {renderFooterInfo(collapsed)}
      </aside>

      {/* Mobile header bar */}
      <header className="sticky top-0 z-30 px-3 pt-3 lg:hidden">
        <div className="flex items-center justify-between rounded-2xl border border-[#222530] bg-[#0E1015] px-4 py-3 text-[#F5F7FA] shadow-xl">
          <BrandHeader />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#282C3A] bg-[#161922] text-[#E6E8EE] transition-colors hover:bg-[#1E222E]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-3 left-3 flex w-64 flex-col rounded-2xl border border-[#222530] bg-[#0E1015] p-4 text-[#F5F7FA] shadow-2xl">
            <div className="flex items-center justify-between">
              <BrandHeader />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-[#8B93A7] transition-colors hover:bg-[#141720] hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavList(false, false)}
            {renderFooterInfo(false)}
          </div>
        </div>
      )}
    </>
  );
}

export function SidebarShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <>
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
      />
      <main
        className={`min-h-screen transition-[padding] duration-200 ease-out ${
          collapsed ? "lg:pl-[100px]" : "lg:pl-[280px]"
        }`}
      >
        <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </div>
      </main>
    </>
  );
}
