"use client";

import { useSyncExternalStore } from "react";

function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function subscribe(cb: () => void) {
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** true inside the installed Home Screen app, false in a browser tab, null during SSR. */
export function useStandalone(): boolean | null {
  return useSyncExternalStore(subscribe, isStandalone, () => null);
}
