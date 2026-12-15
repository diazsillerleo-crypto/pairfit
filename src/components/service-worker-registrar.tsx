"use client";

import { useEffect } from "react";

/** Registers /sw.js once. Permission prompts are never triggered here. */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {
      /* offline or blocked: try again next launch */
    });
  }, []);
  return null;
}
