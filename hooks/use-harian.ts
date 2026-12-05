"use client";

import { useEffect } from "react";
import { langgananHarian } from "@/lib/ui/data/harian";

export function usePerubahanHarian(muatUlang: () => void) {
  useEffect(() => langgananHarian(muatUlang), [muatUlang]);
}
