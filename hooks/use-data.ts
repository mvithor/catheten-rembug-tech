"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type OpsiUseData = {
  kunci: string;
  segarkanMs?: number;
};

type Keadaan<T> = {
  kunci: string;
  data: T | undefined;
  galat: Error | undefined;
  memuat: boolean;
};

function keadaanAwal<T>(kunci: string): Keadaan<T> {
  return { kunci, data: undefined, galat: undefined, memuat: true };
}

export function useData<T>(
  pemuat: (signal: AbortSignal) => Promise<T>,
  { kunci, segarkanMs }: OpsiUseData,
) {
  const [keadaan, setKeadaan] = useState(() => keadaanAwal<T>(kunci));
  const pemuatRef = useRef(pemuat);
  const muatRef = useRef<() => void>(null);

  // Ganti keadaan sebelum React menampilkan data dari kunci sebelumnya.
  if (keadaan.kunci !== kunci) setKeadaan(keadaanAwal<T>(kunci));

  useEffect(() => {
    pemuatRef.current = pemuat;
  }, [pemuat]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let sedangBerjalan = false;
    let muatUlangTertunda = false;

    function ubah(perbarui: (sebelum: Keadaan<T>) => Keadaan<T>) {
      setKeadaan((sebelum) => (signal.aborted || sebelum.kunci !== kunci ? sebelum : perbarui(sebelum)));
    }

    async function muat(manual = false) {
      if (sedangBerjalan) {
        if (manual) muatUlangTertunda = true;
        return;
      }

      sedangBerjalan = true;
      if (manual) {
        ubah((sebelum) => (sebelum.data === undefined ? keadaanAwal<T>(kunci) : sebelum));
      }

      try {
        const data = await pemuatRef.current(signal);
        // Permintaan yang dimulai sebelum penyegaran manual bisa membawa data lama.
        if (!muatUlangTertunda) ubah(() => ({ kunci, data, galat: undefined, memuat: false }));
      } catch (sebab) {
        if (!muatUlangTertunda) {
          const galat = sebab instanceof Error ? sebab : new Error("Data belum bisa dimuat.");
          ubah((sebelum) => ({ ...sebelum, galat, memuat: false }));
        }
      } finally {
        sedangBerjalan = false;
        if (muatUlangTertunda && !signal.aborted) {
          muatUlangTertunda = false;
          void muat(true);
        }
      }
    }

    muatRef.current = () => { void muat(true); };
    void muat();

    const interval = segarkanMs !== undefined && segarkanMs > 0 && Number.isFinite(segarkanMs)
      ? setInterval(() => { void muat(); }, segarkanMs)
      : undefined;

    return () => {
      controller.abort();
      clearInterval(interval);
      muatRef.current = null;
    };
  }, [kunci, segarkanMs]);

  const muatUlang = useCallback(() => muatRef.current?.(), []);
  const { data, galat, memuat } = keadaan;
  return { data, galat, memuat, muatUlang };
}
