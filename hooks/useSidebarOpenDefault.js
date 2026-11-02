"use client";

import { useState, useEffect } from "react";

/** Desktop: sidebar expanded; mobile: collapsed until user opens menu */
export function useSidebarOpenDefault() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const apply = () => setSidebarOpen(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  return [sidebarOpen, setSidebarOpen];
}
