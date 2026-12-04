"use client";

import { useEffect } from "react";
import { asset } from "@/lib/site";

export function Offline() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(asset("/sw.js")).catch(() => {});
  }, []);
  return null;
}
