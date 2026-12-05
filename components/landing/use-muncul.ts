"use client";

import { useEffect, useRef, useState } from "react";

export type StatusAnim = "awal" | "tunggu" | "tampil";

/**
 * Mengamati kapan bagian masuk layar sekali jalan.
 * Bila JS mati, status tetap "awal" sehingga semua isi tampil utuh.
 * Bila prefers-reduced-motion: reduce aktif, langsung "tampil" tanpa animasi.
 */
export function useMunculSaatGulir(ambang = 0.14) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<StatusAnim>("awal");
  const [kurangiGerak, setKurangiGerak] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Sinkronisasi preferensi aksesibilitas browser saat mount
      setKurangiGerak(true);
      setStatus("tampil");
      return;
    }

    const el = ref.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight + 80) {
      setStatus("tampil");
      return;
    }

    setStatus("tunggu");

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setStatus("tampil");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: Math.min(ambang, 0.05), rootMargin: "0px 0px 80px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [ambang]);

  return { ref, status, kurangiGerak };
}
