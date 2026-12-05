"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ApiWebError } from "@/lib/ui/api";
import { HARIAN_MEMAKAI_CONTOH, kabariPerubahan, setujuiDraf, tolakDraf, urungkanPersetujuan } from "@/lib/ui/data/harian";

export type PutusanDraf = "disetujui" | "ditolak";

export function usePutusanDraf(
  id: string,
  nama: string,
  selesai: (status: PutusanDraf) => void,
  onUrungkan: (id: string) => void,
  subjek = "Pesanan",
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

  async function putuskan(alasan?: string, angkaDiperiksa?: string, versiMenu?: string) {
    if (terkunci.current || !aktif.current) return;
    terkunci.current = true;
    setSibuk(true);
    toast.dismiss(notifikasi);

    const status = alasan ? "ditolak" : "disetujui";
    try {
      if (alasan) await tolakDraf(id, { alasan });
      else await setujuiDraf(id, angkaDiperiksa, versiMenu);
      const bisaUrungkan = !alasan && subjek === "Pesanan" && HARIAN_MEMAKAI_CONTOH;
      toast.success([subjek, nama, status].filter(Boolean).join(" "), {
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
      const kartuUsahaSudahBerubah = subjek !== "Pesanan" && sebab instanceof ApiWebError && sebab.status === 409;
      const kartuDiperbarui = sebab instanceof ApiWebError && sebab.galat === "kartu_diperbarui";
      if (kartuDiperbarui) kabariPerubahan();
      toast.error(subjek + (alasan ? " belum bisa ditolak" : " belum bisa disetujui"), {
        id: notifikasi,
        description: sebab instanceof ApiWebError ? sebab.message : "Periksa sambungan lalu coba lagi.",
        duration: Infinity,
        closeButton: true,
        action: kartuUsahaSudahBerubah || kartuDiperbarui ? undefined
          : { label: "Coba lagi", onClick: () => { void putuskan(alasan, angkaDiperiksa, versiMenu); } },
      });
    }
  }

  return { sibuk, putuskan };
}
