"use client";

import PatientSidebar from "@/components/PatientSidebar";
import { MenuIcon } from "@/components/Icons";

/**
 * Shared patient shell: locked-height row, mobile drawer backdrop, optional menu FAB.
 * Mobile = max-width 767px in globals (Tailwind md = 768px).
 */
export default function PatientPortalLayout({
  patient,
  activePage,
  sidebarOpen,
  setSidebarOpen,
  children,
  showMobileMenuButton = true,
}) {
  return (
    <div className="page-wrapper with-sidebar">
      <div
        className={`sidebar-overlay ${sidebarOpen ? "active" : ""}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden={!sidebarOpen}
      />
      <PatientSidebar
        patient={patient}
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        activePage={activePage}
      />
      {showMobileMenuButton ? (
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="md:hidden fixed left-4 z-[110] p-2 bg-teal-600 text-white rounded-lg shadow-lg top-[max(1rem,env(safe-area-inset-top,0px))]"
          aria-label="Open menu"
        >
          <MenuIcon />
        </button>
      ) : null}
      {children}
    </div>
  );
}
