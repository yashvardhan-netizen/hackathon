import React from "react";
import {
  BrainCircuit,
  CheckSquare,
  Droplets,
  FileText,
  LayoutDashboard,
  Leaf,
  Menu,
  MessageSquare,
  Upload,
  Wind,
  X,
  Zap,
} from "lucide-react";
import { useEcoSense } from "../../context/EcoSenseContext";
import { NavPage } from "../../types/ecosense";

interface NavItem {
  id: NavPage;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
}

export const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", shortLabel: "Home", icon: <LayoutDashboard className="w-[18px] h-[18px]" /> },
  { id: "air", label: "Air Quality", shortLabel: "Air", icon: <Wind className="w-[18px] h-[18px]" /> },
  { id: "water", label: "Water", shortLabel: "Water", icon: <Droplets className="w-[18px] h-[18px]" /> },
  { id: "energy", label: "Energy", shortLabel: "Energy", icon: <Zap className="w-[18px] h-[18px]" /> },
  { id: "upload", label: "Upload Data", shortLabel: "Upload", icon: <Upload className="w-[18px] h-[18px]" /> },
  { id: "insights", label: "AI Insights", shortLabel: "Insights", icon: <BrainCircuit className="w-[18px] h-[18px]" /> },
  { id: "actions", label: "Action Plan", shortLabel: "Actions", icon: <CheckSquare className="w-[18px] h-[18px]" /> },
  { id: "reports", label: "Reports", shortLabel: "Reports", icon: <FileText className="w-[18px] h-[18px]" /> },
  { id: "chat", label: "Ask EcoSense", shortLabel: "Ask AI", icon: <MessageSquare className="w-[18px] h-[18px]" /> },
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  mobileOpen,
  onCloseMobile,
  onOpenMobile,
}) => {
  const { activePage, setActivePage, ecoScores } = useEcoSense();

  const handleNav = (id: NavPage) => {
    setActivePage(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[#0B2E24] dark:bg-[#071A14] text-emerald-50 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-emerald-200/10">
        <button
          type="button"
          onClick={() => handleNav("dashboard")}
          className="flex items-center gap-3 text-left cursor-pointer"
        >
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
            <Leaf className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="block text-[18px] font-bold tracking-tight text-white font-display leading-tight">
              EcoSense
            </span>
            <span className="block text-[11px] text-emerald-200/70">
              Environmental Intelligence
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-emerald-200/80 hover:bg-white/10 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Nav links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary Navigation">
        {NAV_ITEMS.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] font-medium transition-all duration-150 whitespace-nowrap cursor-pointer ${
                isActive
                  ? "bg-emerald-500/20 text-white shadow-sm ring-1 ring-emerald-400/30"
                  : "text-emerald-100/75 hover:text-white hover:bg-white/[0.06]"
              }`}
            >
              <span className={isActive ? "text-emerald-300" : "text-emerald-200/70"}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Eco Health summary strip */}
      <div className="p-4 m-3 rounded-2xl bg-white/[0.05] border border-emerald-200/10">
        <div className="flex items-center justify-between text-xs text-emerald-200/80">
          <span>Eco Health Index</span>
          <span className="font-mono font-bold text-white tabular-nums">
            {ecoScores.overall}/100
          </span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-emerald-950 overflow-hidden">
          <div
            className="h-full rounded-full bg-emerald-400 transition-all duration-500"
            style={{ width: `${ecoScores.overall}%` }}
          />
        </div>
      </div>
    </div>
  );

  const mobileTabs: NavItem[] = [NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], NAV_ITEMS[3]];

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-screen sticky top-0 no-print">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/50 backdrop-blur-[1px]"
          onClick={onCloseMobile}
        >
          <aside className="w-[260px] h-full" onClick={(e) => e.stopPropagation()}>
            {navContent}
          </aside>
        </div>
      )}

      {/* Mobile compact bottom tab bar (<= 15% mobile viewport height) */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[#0B2E24] dark:bg-[#071A14] border-t border-emerald-200/15 px-2 flex items-center justify-around no-print"
      >
        {mobileTabs.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                isActive ? "text-emerald-300" : "text-emerald-100/70"
              }`}
            >
              {item.icon}
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenMobile}
          className="flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-emerald-100/70 cursor-pointer"
          aria-label="Open all EcoSense pages"
        >
          <Menu className="w-[18px] h-[18px]" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
};
