"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { SegmenTeks } from "./data-contoh";

export type StatusAnim = "awal" | "tunggu" | "tampil";

export type FaseHero = "awal" | "ketik" | "sorot" | "isi" | "siap" | "pudar";

export interface PotonganSegmenHero {
  indeks: number;
  teks: string;
  mulai: number;
  selesai: number;
  stabilo: boolean;
  indeksFrasa: number;
  kunciBaris?: string;
}

export interface FrasaKunciHero {
  indeksFrasa: number;
  selesai: number;
  kunciBaris?: string;
}

export interface RencanaKetikHero {
  totalKarakter: number;
  potongan: PotonganSegmenHero[];
  frasa: FrasaKunciHero[];
}

export interface KeadaanHero {
  fase: FaseHero;
  jumlahKetik: number;
  indeksFrasaAktif: number;
  jumlahBarisTerisi: number;
  siapSetujui: boolean;
  sedangPudar: boolean;
}

export const KECEPATAN_KETIK_MS = 31;
export const JEDA_AWAL_MS = 500;
export const JEDA_SOROT_MS = 540;
export const JEDA_ISI_MS = 260;
export const JEDA_SEBELUM_SIAP_MS = 200;
export const JEDA_TAHAN_AKHIR_MS = 3000;
export const JEDA_PUDAR_MS = 660;

export const KEADAAN_AWAL_HERO: KeadaanHero = {
  fase: "awal",
  jumlahKetik: 0,
  indeksFrasaAktif: -1,
  jumlahBarisTerisi: 0,
  siapSetujui: false,
  sedangPudar: false,
};

export function buatRencanaKetikHero(segmen: SegmenTeks[]): RencanaKetikHero {
  let posisi = 0;
  let indeksFrasa = 0;
  const potongan: PotonganSegmenHero[] = [];
  const frasa: FrasaKunciHero[] = [];

  segmen.forEach((seg, indeks) => {
    const mulai = posisi;
    const selesai = posisi + seg.teks.length;
    posisi = selesai;

    if (seg.stabilo) {
      potongan.push({
        indeks,
        teks: seg.teks,
        mulai,
        selesai,
        stabilo: true,
        indeksFrasa,
        kunciBaris: seg.kunciBaris,
      });
      frasa.push({
        indeksFrasa,
        selesai,
        kunciBaris: seg.kunciBaris,
      });
      indeksFrasa += 1;
    } else {
      potongan.push({
        indeks,
        teks: seg.teks,
        mulai,
        selesai,
        stabilo: false,
        indeksFrasa: -1,
      });
    }
  });

  return { totalKarakter: posisi, potongan, frasa };
}

export function buatKeadaanAkhirHero(rencana: RencanaKetikHero): KeadaanHero {
  return {
    fase: "siap",
    jumlahKetik: rencana.totalKarakter,
    indeksFrasaAktif: rencana.frasa.length - 1,
    jumlahBarisTerisi: rencana.frasa.length,
    siapSetujui: true,
    sedangPudar: false,
  };
}

export function langkahBerikutnyaHero(
  keadaan: KeadaanHero,
  rencana: RencanaKetikHero,
): { berikut: KeadaanHero; tundaMs: number } {
  switch (keadaan.fase) {
    case "awal":
      return {
        berikut: { ...keadaan, fase: "ketik" },
        tundaMs: JEDA_AWAL_MS,
      };
    case "ketik": {
      const jumlahBerikut = Math.min(keadaan.jumlahKetik + 1, rencana.totalKarakter);
      const frasaSelesai = rencana.frasa.find((item) => item.selesai === jumlahBerikut);
      if (frasaSelesai) {
        return {
          berikut: {
            ...keadaan,
            fase: "sorot",
            jumlahKetik: jumlahBerikut,
            indeksFrasaAktif: frasaSelesai.indeksFrasa,
          },
          tundaMs: KECEPATAN_KETIK_MS,
        };
      }
      if (jumlahBerikut >= rencana.totalKarakter) {
        return {
          berikut: {
            ...keadaan,
            fase: "siap",
            jumlahKetik: jumlahBerikut,
            siapSetujui: false,
          },
          tundaMs: KECEPATAN_KETIK_MS,
        };
      }
      return {
        berikut: {
          ...keadaan,
          jumlahKetik: jumlahBerikut,
        },
        tundaMs: KECEPATAN_KETIK_MS,
      };
    }
    case "sorot":
      return {
        berikut: {
          ...keadaan,
          fase: "isi",
          jumlahBarisTerisi: keadaan.indeksFrasaAktif + 1,
        },
        tundaMs: JEDA_SOROT_MS,
      };
    case "isi":
      return {
        berikut: {
          ...keadaan,
          fase: "ketik",
        },
        tundaMs: JEDA_ISI_MS,
      };
    case "siap":
      if (!keadaan.siapSetujui) {
        return {
          berikut: {
            ...keadaan,
            siapSetujui: true,
          },
          tundaMs: JEDA_SEBELUM_SIAP_MS,
        };
      }
      return {
        berikut: {
          ...keadaan,
          fase: "pudar",
          sedangPudar: true,
        },
        tundaMs: JEDA_TAHAN_AKHIR_MS,
      };
    case "pudar":
      return {
        berikut: KEADAAN_AWAL_HERO,
        tundaMs: JEDA_PUDAR_MS,
      };
  }
}

function langgananGerakTereduksi(onChange: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function bacaGerakTereduksi() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function langgananVisibilitasTab(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function bacaVisibilitasTab() {
  return document.visibilityState !== "hidden";
}

/**
 * Menjalankan simulasi hero berulang dengan satu timer ringan.
 * Berhenti otomatis saat hero keluar layar, tab tersembunyi, atau prefers-reduced-motion aktif.
 */
export function useAnimasiHero(
  targetRef: React.RefObject<HTMLElement | null>,
  rencana: RencanaKetikHero,
) {
  const kurangiGerak = useSyncExternalStore(langgananGerakTereduksi, bacaGerakTereduksi, () => false);
  const tabAktif = useSyncExternalStore(langgananVisibilitasTab, bacaVisibilitasTab, () => true);
  const [terlihat, setTerlihat] = useState(true);
  const [keadaan, setKeadaan] = useState<KeadaanHero>(KEADAAN_AWAL_HERO);

  useEffect(() => {
    const el = targetRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const adaYangTampak = entries.some((entry) => entry.isIntersecting);
        setTerlihat(adaYangTampak);
      },
      { threshold: 0.05 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [targetRef]);

  const bolehJalan = !kurangiGerak && tabAktif && terlihat;

  useEffect(() => {
    if (!bolehJalan) return;

    const { berikut, tundaMs } = langkahBerikutnyaHero(keadaan, rencana);
    const id = window.setTimeout(() => {
      setKeadaan(berikut);
    }, tundaMs);

    return () => window.clearTimeout(id);
  }, [bolehJalan, keadaan, rencana]);

  const keadaanTampil = kurangiGerak ? buatKeadaanAkhirHero(rencana) : keadaan;

  return {
    keadaan: keadaanTampil,
    kurangiGerak,
    sedangBerjalan: bolehJalan,
  };
}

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
