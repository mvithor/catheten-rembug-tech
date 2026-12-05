"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DURASI_REKAM_MAKS, pilihFormatRekam, rekamanKeWav } from "@/lib/ui/media/suara";

export type GalatRekam = "ditolak" | "bukan_https" | "tidak_didukung" | "tanpa_mikrofon" | "gagal";

export type KeadaanRekam =
  | { tahap: "siap" }
  | { tahap: "meminta" }
  | { tahap: "merekam"; detik: number }
  | { tahap: "memproses"; detik: number }
  | { tahap: "selesai"; detik: number; wav: Blob; url: string }
  | { tahap: "galat"; galat: GalatRekam };

/**
 * Rekam suara dari mikrofon lalu ubah menjadi WAV mono 16 kHz.
 * Berhenti otomatis di 90 detik. Track mikrofon dan URL objek dilepas saat berhenti, rekam ulang, dan unmount.
 */
export function useRekamSuara() {
  const [keadaan, setKeadaan] = useState<KeadaanRekam>({ tahap: "siap" });
  const perekam = useRef<MediaRecorder | null>(null);
  const aliran = useRef<MediaStream | null>(null);
  const pewaktu = useRef<ReturnType<typeof setInterval> | null>(null);
  const urlHasil = useRef<string | null>(null);
  // Naik setiap rekaman baru atau unmount, agar hasil olahan yang telat diabaikan.
  const giliran = useRef(0);

  const lepasMikrofon = useCallback(() => {
    if (pewaktu.current) clearInterval(pewaktu.current);
    pewaktu.current = null;
    aliran.current?.getTracks().forEach((track) => track.stop());
    aliran.current = null;
  }, []);

  const lepasUrl = useCallback(() => {
    if (urlHasil.current) URL.revokeObjectURL(urlHasil.current);
    urlHasil.current = null;
  }, []);

  const berhenti = useCallback(() => {
    const aktif = perekam.current;
    lepasMikrofon();
    if (aktif && aktif.state !== "inactive") aktif.stop();
  }, [lepasMikrofon]);

  const mulai = useCallback(async () => {
    const nomor = ++giliran.current;
    lepasUrl();
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setKeadaan({ tahap: "galat", galat: "bukan_https" });
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setKeadaan({ tahap: "galat", galat: "tidak_didukung" });
      return;
    }

    setKeadaan({ tahap: "meminta" });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
      });
    } catch (sebab) {
      if (nomor !== giliran.current) return;
      const nama = sebab instanceof DOMException ? sebab.name : "";
      setKeadaan({
        tahap: "galat",
        galat: nama === "NotAllowedError" || nama === "SecurityError"
          ? "ditolak"
          : nama === "NotFoundError" || nama === "OverconstrainedError" ? "tanpa_mikrofon" : "gagal",
      });
      return;
    }
    if (nomor !== giliran.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    const format = pilihFormatRekam();
    let rekam: MediaRecorder;
    try {
      rekam = new MediaRecorder(stream, format ? { mimeType: format } : undefined);
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setKeadaan({ tahap: "galat", galat: "tidak_didukung" });
      return;
    }

    aliran.current = stream;
    perekam.current = rekam;
    const potongan: Blob[] = [];
    const mulaiPada = performance.now();
    let detik = 0;

    rekam.ondataavailable = (e) => {
      if (e.data.size > 0) potongan.push(e.data);
    };
    rekam.onerror = () => {
      lepasMikrofon();
      if (nomor === giliran.current) setKeadaan({ tahap: "galat", galat: "gagal" });
    };
    rekam.onstop = async () => {
      perekam.current = null;
      if (nomor !== giliran.current) return;
      detik = Math.min(DURASI_REKAM_MAKS, Math.round((performance.now() - mulaiPada) / 1000));
      setKeadaan({ tahap: "memproses", detik });
      try {
        const wav = await rekamanKeWav(new Blob(potongan, { type: rekam.mimeType || format || "audio/webm" }));
        if (nomor !== giliran.current) return;
        const url = URL.createObjectURL(wav);
        urlHasil.current = url;
        setKeadaan({ tahap: "selesai", detik, wav, url });
      } catch {
        if (nomor === giliran.current) setKeadaan({ tahap: "galat", galat: "gagal" });
      }
    };

    rekam.start();
    setKeadaan({ tahap: "merekam", detik: 0 });
    pewaktu.current = setInterval(() => {
      const lewat = (performance.now() - mulaiPada) / 1000;
      if (lewat >= DURASI_REKAM_MAKS) {
        setKeadaan({ tahap: "merekam", detik: DURASI_REKAM_MAKS });
        berhenti();
        return;
      }
      const baru = Math.floor(lewat);
      if (baru !== detik) {
        detik = baru;
        setKeadaan({ tahap: "merekam", detik: baru });
      }
    }, 200);
  }, [berhenti, lepasMikrofon, lepasUrl]);

  const aturUlang = useCallback(() => {
    giliran.current++;
    berhenti();
    lepasUrl();
    setKeadaan({ tahap: "siap" });
  }, [berhenti, lepasUrl]);

  useEffect(() => () => {
    giliran.current++;
    const aktif = perekam.current;
    lepasMikrofon();
    if (aktif && aktif.state !== "inactive") aktif.stop();
    lepasUrl();
  }, [lepasMikrofon, lepasUrl]);

  return { keadaan, mulai, berhenti, aturUlang };
}
