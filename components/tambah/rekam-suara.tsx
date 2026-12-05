"use client";

import { Mic, RotateCcw, Square, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useRekamSuara, type GalatRekam } from "@/hooks/use-rekam-suara";
import { DURASI_REKAM_MAKS, formatDurasi } from "@/lib/ui/media/suara";

const PESAN_GALAT: Record<GalatRekam, string> = {
  ditolak: "Izin mikrofon ditolak. Ketuk ikon gembok di samping alamat situs, izinkan Mikrofon, lalu ketuk Mulai rekam lagi.",
  bukan_https: "Rekam suara hanya jalan di alamat https. Buka CATHETEN lewat alamat https, atau pakai Tempel teks.",
  tidak_didukung: "Browser ini belum bisa merekam suara. Pakai Chrome atau Safari terbaru, atau pakai Tempel teks.",
  tanpa_mikrofon: "Mikrofon tidak ditemukan. Sambungkan mikrofon, lalu coba lagi.",
  gagal: "Rekaman belum berhasil diolah. Coba rekam lagi.",
};

const bulat = "size-18 rounded-full [&_svg:not([class*='size-'])]:size-7";

export function RekamSuara({ nonaktif, onBerkas }: { nonaktif: boolean; onBerkas: (wav: Blob | null) => void }) {
  const { keadaan, mulai, berhenti, aturUlang } = useRekamSuara();
  const wav = keadaan.tahap === "selesai" ? keadaan.wav : null;

  useEffect(() => {
    onBerkas(wav);
  }, [wav, onBerkas]);

  const detik = "detik" in keadaan ? keadaan.detik : 0;
  const merekam = keadaan.tahap === "merekam";

  return (
    <section aria-labelledby="judul-rekam" className="mt-5 rounded-2xl bg-card p-5 text-center md:rounded-xl md:bg-muted">
      <h2 id="judul-rekam" className="sr-only">Rekam suara</h2>
      <p className="text-4xl font-bold text-foreground tabular-nums">
        {formatDurasi(detik)}
        <span className="ml-2 text-base font-normal text-muted-foreground">/ {formatDurasi(DURASI_REKAM_MAKS)}</span>
      </p>

      {keadaan.tahap === "selesai" ? (
        <div className="mt-4 grid gap-3">
          <audio controls src={keadaan.url} className="w-full" aria-label="Putar ulang rekaman" />
          <Button type="button" variant="secondary" onClick={aturUlang} disabled={nonaktif} className="h-touch justify-self-center px-4 md:h-10 md:bg-card">
            <RotateCcw aria-hidden="true" strokeWidth={1.75} />
            Rekam ulang
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          onClick={merekam ? berhenti : () => void mulai()}
          disabled={nonaktif || keadaan.tahap === "meminta" || keadaan.tahap === "memproses"}
          aria-label={merekam ? "Berhenti rekam" : "Mulai rekam"}
          className={`${bulat} mt-4 ${merekam ? "bg-gagal text-white hover:bg-gagal/90 hover:text-white active:bg-gagal/85" : "bg-gagal-bg text-gagal hover:bg-gagal/15 hover:text-gagal active:bg-gagal/20"}`}
        >
          {merekam ? <Square aria-hidden="true" fill="currentColor" strokeWidth={1.75} /> : <Mic aria-hidden="true" strokeWidth={1.75} />}
        </Button>
      )}

      <p aria-live="polite" className="mt-3 font-bold">
        {keadaan.tahap === "siap" && "Ketuk untuk mulai merekam."}
        {keadaan.tahap === "meminta" && "Menunggu izin mikrofon…"}
        {merekam && "Merekam. Ketuk untuk berhenti."}
        {keadaan.tahap === "memproses" && "Menyiapkan rekaman…"}
        {keadaan.tahap === "selesai" && "Rekaman siap. Putar ulang untuk memeriksa, lalu baca pesanan."}
      </p>
      {keadaan.tahap === "galat" && (
        <p role="alert" className="mx-auto mt-3 flex max-w-md items-start gap-2 text-left text-caption text-gagal">
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" strokeWidth={1.75} />
          {PESAN_GALAT[keadaan.galat]}
        </p>
      )}
      <p className="mt-2 text-caption text-muted-foreground">
        Sebutkan nama, menu, jumlah, dan hari kirim. Berhenti sendiri di {formatDurasi(DURASI_REKAM_MAKS)}.
      </p>
    </section>
  );
}
