"use client";

import { useEffect } from "react";
import { langgananHarian } from "@/lib/ui/data/harian";

export const INTERVAL_HARIAN_MS = 10_000;

export function usePerubahanHarian(muatUlang: () => void) {
  useEffect(() => langgananHarian(muatUlang), [muatUlang]);
}
