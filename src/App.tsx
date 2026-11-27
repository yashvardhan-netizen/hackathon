import React, { useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { EcoSenseProvider, useEcoSense } from "./context/EcoSenseContext";
import { AnomalyDrawer } from "./components/AnomalyDrawer";
import { GuidedDemoOverlay } from "./components/GuidedDemoOverlay";
import { SettingsModal } from "./components/SettingsModal";
import { ToastContainer } from "./components/ToastContainer";
import { Sidebar } from "./components/layout/Sidebar";
import { TopBar } from "./components/layout/TopBar";
import { ActionPlanPage } from "./pages/ActionPlanPage";
import { AIInsightsPage } from "./pages/AIInsightsPage";
import { AirQualityPage } from "./pages/AirQualityPage";
import { AskEcoSensePage } from "./pages/AskEcoSensePage";
import { DashboardPage } from "./pages/DashboardPage";
import { EnergyPage } from "./pages/EnergyPage";
import { ReportsPage } from "./pages/ReportsPage";
import { UploadDataPage } from "./pages/UploadDataPage";
import { WaterPage } from "./pages/WaterPage";

const EcoSenseShell: React.FC = () => {
  const { activePage, liveAirFallbackNotice, dismissLiveNotice } = useEcoSense();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderPage = () => {
    switch (activePage) {
      case "dashboard":
        return <DashboardPage />;
      case "air":
        return <AirQualityPage />;
      case "water":
        return <WaterPage />;
      case "energy":
        return <EnergyPage />;
      case "upload":
        return <UploadDataPage />;
      case "insights":
        return <AIInsightsPage />;
      case "actions":
        return <ActionPlanPage />;
      case "reports":
        return <ReportsPage />;
      case "chat":
        return <AskEcoSensePage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="min-h-screen flex bg-[#F4FAF7] dark:bg-[#0A1411] text-[#0F241D] dark:text-[#E6F2ED]">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenMobile={() => setMobileMenuOpen(true)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar onOpenMobileMenu={() => setMobileMenuOpen(true)} />

        <main className="flex-1 px-4 lg:px-7 pt-6 pb-20 lg:pb-8">
          <div className="max-w-[1380px] mx-auto space-y-5">
            {liveAirFallbackNotice && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-xs text-amber-900 dark:text-amber-200 no-print"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{liveAirFallbackNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={dismissLiveNotice}
                  aria-label="Dismiss live data notice"
                  className="p-1 rounded-lg hover:bg-amber-200/40 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={activePage}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              >
                {renderPage()}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        <footer className="app-footer no-print px-4 lg:px-7 py-4 pb-20 lg:pb-5 border-t border-emerald-950/[0.06] dark:border-emerald-200/[0.08] text-center text-xs text-[#567469] dark:text-[#86A498]">
          EcoSense provides AI-generated insights from the data supplied. It is advisory, not a certified measurement or medical advice.
        </footer>
      </div>

      <AnomalyDrawer />
      <SettingsModal />
      <GuidedDemoOverlay />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <EcoSenseProvider>
      <EcoSenseShell />
    </EcoSenseProvider>
  );
}
