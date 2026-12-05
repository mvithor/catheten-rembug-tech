"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiWebError } from "@/lib/ui/api";
import { HARIAN_MEMAKAI_CONTOH, setujuiDraf, tolakDraf, urungkanPersetujuan } from "@/lib/ui/data/harian";

export type PutusanDraf = "disetujui" | "ditolak";

export function usePutusanDraf(
  id: string,
  nama: string,
  selesai: (status: PutusanDraf) => void,
  onUrungkan: (id: string) => void,
) {
  const [sibuk, setSibuk] = useState(false);
  const terkunci = useRef(false);
  const aktif = useRef(false);
  const notifikasi = "putusan-" + id;

  useEffect(() => {
    aktif.current = true;
    return () => {
      aktif.current = false;
      toast.dismiss(notifikasi);
    };
  }, [notifikasi]);

  async function putuskan(alasan?: string, angkaDiperiksa?: string) {
    if (terkunci.current || !aktif.current) return;
    terkunci.current = true;
    setSibuk(true);
    toast.dismiss(notifikasi);

    const status = alasan ? "ditolak" : "disetujui";
    try {
      if (alasan) await tolakDraf(id, { alasan });
      else await setujuiDraf(id, angkaDiperiksa);
      const bisaUrungkan = !alasan && HARIAN_MEMAKAI_CONTOH;
      toast.success("Pesanan " + nama + " " + status, {
        duration: 5_000,
        action: bisaUrungkan ? {
          label: "Urungkan",
          onClick: async () => {
            try {
              await urungkanPersetujuan(id);
              onUrungkan(id);
              toast.success("Persetujuan diurungkan", { description: "Pesanan kembali ke Perlu dicek." });
            } catch (sebab) {
              toast.error(sebab instanceof ApiWebError ? sebab.message : "Persetujuan belum bisa diurungkan.");
            }
          },
        } : undefined,
      });
      if (aktif.current) selesai(status);
    } catch (sebab) {
      if (!aktif.current) return;
      terkunci.current = false;
      setSibuk(false);
      toast.error(alasan ? "Pesanan belum bisa ditolak" : "Pesanan belum bisa disetujui", {
        id: notifikasi,
        description: sebab instanceof ApiWebError ? sebab.message : "Periksa sambungan lalu coba lagi.",
        duration: Infinity,
        closeButton: true,
        action: { label: "Coba lagi", onClick: () => { void putuskan(alasan, angkaDiperiksa); } },
      });
    }
  }

  return { sibuk, putuskan };
}
