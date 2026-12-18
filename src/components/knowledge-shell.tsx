"use client";
import { useTranslations } from "@/lib/i18n/client";

import { LanguageToggle } from "@/components/language-toggle";

import { usePathname } from "next/navigation";
import {
  BookOpenText,
  BriefcaseBusiness,
  CalendarDays,
  ClipboardPenLine,
  FolderClosed,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Settings,
  Bot,
  ShieldCheck,
  X,
  Wallet,
} from "lucide-react";
import { useEffect, useRef } from "react";

import { ThemeToggle } from "./theme-toggle";

const navigation = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/schedule", label: "Schedule", icon: CalendarDays },
  { href: "/radar", label: "Radar", icon: Radar },
  { href: "/career", label: "Career", icon: BriefcaseBusiness },
  { href: "/threads", label: "Threads", icon: GitBranch },
  { href: "/diary", label: "Diary", icon: ClipboardPenLine },
  { href: "/wallet", label: "Wallet", icon: Wallet },
  { href: "/inventory", label: "Inventory", icon: Package },
  { href: "/notes", label: "Notes", icon: BookOpenText },
  { href: "/files", label: "Files", icon: FolderClosed },
  { href: "/agents", label: "Agents", icon: Bot },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

type KnowledgeShellProps = {
  children: React.ReactNode;
};

function isActivePath(pathname: string, href: string) {
  return href === "/" ? pathname === href : pathname.startsWith(href);
}

export function KnowledgeShell({ children }: KnowledgeShellProps) {
  const tr = useTranslations();
  const pathname = usePathname();
  const mainRef = useRef<HTMLDivElement>(null);
  const currentItem = navigation.find((item) => isActivePath(pathname, item.href));

  useEffect(() => {
    document.documentElement.dataset.mobileSidebar = "closed";

    const hash = window.location.hash.slice(1);
    if (!hash) {
      mainRef.current?.scrollTo({ top: 0, left: 0 });
      return;
    }

    let targetId: string;
    try {
      targetId = decodeURIComponent(hash);
    } catch {
      return;
    }

    // The router does not always restore nested scroll containers on reload
    // or history navigation, so explicitly honor the destination anchor.
    const target = document.getElementById(targetId);
    if (target && mainRef.current?.contains(target)) {
      target.scrollIntoView({ block: "start" });
    }
  }, [pathname]);

  const toggleSidebar = () => {
    const root = document.documentElement;
    const isMobile = window.matchMedia("(max-width: 860px)").matches;

    if (isMobile) {
      root.dataset.mobileSidebar = root.dataset.mobileSidebar === "open" ? "closed" : "open";
      return;
    }

    const nextState = root.dataset.sidebar === "collapsed" ? "expanded" : "collapsed";
    root.dataset.sidebar = nextState;
    localStorage.setItem("context-home-sidebar", nextState);
  };

  const closeMobileSidebar = () => {
    document.documentElement.dataset.mobileSidebar = "closed";
  };

  return (
    <div className="knowledge-shell">
      <aside className="knowledge-sidebar" aria-label={tr("Personal workspace navigation")}>
        <div className="sidebar-brand">
          <span className="brand-mark" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              width="22"
              height="22"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 11 12 3l9 8v9H3z" />
              <path d="M8 15h8m-8-4h4" />
            </svg>
          </span>
          <div className="brand-copy">
            <strong>Context Home</strong>
            <span>{tr("Personal workspace")}</span>
          </div>
          <button
            className="sidebar-close-mobile"
            type="button"
            onClick={closeMobileSidebar}
            aria-label={tr("Close sidebar")}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        <nav className="sidebar-navigation">
          {[
            { label: tr("Planning"), items: navigation.slice(0, 4) },
            { label: tr("Personal"), items: navigation.slice(4, 10) },
            { label: tr("Access"), items: navigation.slice(10) },
          ].map((group) => (
            <div key={group.label} className="sidebar-group">
              <div className="sidebar-section-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActivePath(pathname, item.href);

                return (
                  <a
                    className={`sidebar-link${active ? " sidebar-link-active" : ""}`}
                    href={item.href}
                    key={item.href}
                    aria-current={active ? "page" : undefined}
                    title={tr(item.label)}
                  >
                    <Icon aria-hidden="true" />
                    <span>{tr(item.label)}</span>
                  </a>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-role">
            <span className="role-avatar role-avatar-owner" aria-hidden="true">
              {tr("O")}
            </span>
            <div className="sidebar-role-copy">
              <strong>{tr("Owner")}</strong>
              <span>{tr("Full access")}</span>
            </div>
            <ShieldCheck className="sidebar-role-shield" aria-hidden="true" />
          </div>
          <form action="/api/logout" method="post">
            <button className="sidebar-link sidebar-logout" type="submit" title={tr("Log out")}>
              <LogOut aria-hidden="true" />
              <span>{tr("Log out")}</span>
            </button>
          </form>
        </div>
      </aside>

      <button
        className="sidebar-overlay"
        type="button"
        onClick={closeMobileSidebar}
        aria-label={tr("Close sidebar")}
      />

      <div className="knowledge-main" ref={mainRef}>
        <header className="knowledge-topbar">
          <div className="topbar-leading">
            <button
              className="icon-button sidebar-trigger"
              type="button"
              onClick={toggleSidebar}
              aria-label={tr("Expand or collapse sidebar")}
            >
              <Menu className="mobile-menu-icon" aria-hidden="true" />
              <PanelLeftClose className="desktop-collapse-icon" aria-hidden="true" />
              <PanelLeftOpen className="desktop-expand-icon" aria-hidden="true" />
            </button>
            <span className="topbar-divider" aria-hidden="true" />
            <div className="topbar-breadcrumb">
              <span>{tr("Personal Workspace")}</span>
              <b>/</b>
              <strong>{tr(currentItem?.label ?? "Overview")}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="role-pill role-pill-owner">{tr("Owner")}</span>
            <LanguageToggle />
            <ThemeToggle />
          </div>
        </header>
        <main className="knowledge-content">{children}</main>
      </div>
    </div>
  );
}
