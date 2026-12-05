"use client";

import { Camera, MessageCircle, Mic, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PageTitle } from "@/components/dashboard/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { HARIAN_MEMAKAI_CONTOH, kabariPerubahan } from "@/lib/ui/data/harian";
import { tambahPesanan, tambahPesananBerkas } from "@/lib/ui/data/pesanan";
import type { DrafDitambah } from "@/lib/kontrak";
import { FotoNota } from "./foto-nota";
import { BATAS_TEKS, galatTambah, teksSisa } from "./logika";
import { RekamSuara } from "./rekam-suara";

type Mode = "teks" | "suara" | "foto";

const CARA: { mode: Mode; label: string; icon: typeof Mic }[] = [
  { mode: "teks", label: "Tempel teks", icon: MessageCircle },
  { mode: "suara", label: "Rekam suara", icon: Mic },
  { mode: "foto", label: "Foto nota", icon: Camera },
];

const cara = "h-auto min-h-16 flex-col gap-1 rounded-tab px-1 py-2 whitespace-normal md:min-h-10 md:flex-row md:gap-2";

function CaraMasuk({ mode, onPilih, nonaktif }: { mode: Mode; onPilih: (mode: Mode) => void; nonaktif: boolean }) {
  return (
    <div role="group" aria-label="Cara memasukkan pesanan" className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
      {CARA.map(({ mode: pilihan, label, icon: Icon }) => {
        const aktif = pilihan === mode;
        return (
          <Button
            key={pilihan}
            type="button"
            variant="ghost"
            aria-pressed={aktif}
            disabled={nonaktif}
            onClick={() => onPilih(pilihan)}
            className={`${cara} ${aktif ? "bg-card font-bold shadow-current hover:bg-card" : "text-muted-foreground hover:bg-santan-50"}`}
          >
            <Icon aria-hidden="true" strokeWidth={1.75} className={aktif ? "text-primary" : undefined} />
            {label}
          </Button>
        );
      })}
    </div>
  );
}

const BANTUAN: Record<Mode, string> = {
  teks: "Salin isi chat dari WhatsApp lalu tempel di sini.",
  suara: "Hasilnya masuk ke Perlu dicek. Tidak ada yang tersimpan sebelum disetujui.",
  foto: "Hasilnya masuk ke Perlu dicek. Tidak ada yang tersimpan sebelum disetujui.",
};

export function TambahPesanan() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("teks");
  const [teks, setTeks] = useState("");
  const [berkas, setBerkas] = useState<Blob | null>(null);
  const [galat, setGalat] = useState<string>();
  const [gagalBaca, setGagalBaca] = useState(0);
  const [membaca, setMembaca] = useState(false);
  const permintaan = useRef<AbortController>(null);
  const kolom = useRef<HTMLTextAreaElement>(null);

  useEffect(() => () => permintaan.current?.abort(), []);

  const gantiBerkas = useCallback((baru: Blob | null) => {
    setBerkas(baru);
    setGalat(undefined);
    setGagalBaca(0);
  }, []);

  function pilihMode(baru: Mode) {
    if (baru === mode) {
      if (baru === "teks") kolom.current?.focus();
      return;
    }
    setMode(baru);
    gantiBerkas(null);
  }

  async function kirim(aksi: (signal: AbortSignal) => Promise<DrafDitambah>) {
    const controller = new AbortController();
    permintaan.current = controller;
    setGalat(undefined);
    setMembaca(true);
    try {
      const { draftId } = await aksi(controller.signal);
      if (controller.signal.aborted) return;
      kabariPerubahan();
      router.push(`/cek/${draftId}`);
    } catch (sebab) {
      if (controller.signal.aborted) return;
      permintaan.current = null;
      const hasil = galatTambah(sebab, gagalBaca);
      setGagalBaca(hasil.gagalBaca);
      setGalat(hasil.pesan);
      setMembaca(false);
    }
  }

  function baca(e: FormEvent) {
    e.preventDefault();
    if (permintaan.current || HARIAN_MEMAKAI_CONTOH) return;
    if (mode === "teks") {
      if (!teks.trim()) {
        setGalat("Isi teks pesanan dulu.");
        kolom.current?.focus();
        return;
      }
      void kirim((signal) => tambahPesanan(teks, signal));
      return;
    }
    if (!berkas) {
      setGalat(mode === "suara" ? "Rekam pesanan dulu, lalu ketuk tombol berhenti." : "Ambil atau pilih foto nota dulu.");
      return;
    }
    void kirim((signal) => tambahPesananBerkas(berkas, signal));
  }

  const nonaktif = membaca || HARIAN_MEMAKAI_CONTOH;
  const sisa = teksSisa(teks.length);
  const galatTampil = galat && (
    <p id="galat-tambah" role="alert" className="mt-2 flex items-start gap-2 text-caption text-gagal">
      <TriangleAlert className="size-4 shrink-0" aria-hidden="true" strokeWidth={1.75} />
      {galat}
    </p>
  );

  return (
    <>
      <PageTitle>Tambah pesanan</PageTitle>
      <p className="mb-5 text-muted-foreground md:-mt-3">
        Cadangan bila WhatsApp bermasalah. Hasilnya tetap lewat Perlu dicek.
      </p>
      <div className="grid min-w-0 gap-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
        <form onSubmit={baca} noValidate aria-busy={membaca} className="min-w-0">
          <CaraMasuk mode={mode} onPilih={pilihMode} nonaktif={membaca} />

          {mode === "teks" && (
            <>
              <label htmlFor="isi-chat" className="mt-5 mb-2 block font-bold">Isi chat pesanan</label>
              <Textarea
                ref={kolom}
                id="isi-chat"
                value={teks}
                maxLength={BATAS_TEKS}
                onChange={(e) => {
                  setTeks(e.target.value);
                  setGalat(undefined);
                  setGagalBaca(0);
                }}
                readOnly={nonaktif}
                aria-invalid={Boolean(galat)}
                aria-describedby={`${galat ? "galat-tambah " : ""}bantuan-tambah sisa-tambah`}
                className="min-h-52 bg-card md:min-h-60 md:text-base"
              />
            </>
          )}
          {mode === "suara" && <RekamSuara nonaktif={nonaktif} onBerkas={gantiBerkas} />}
          {mode === "foto" && <FotoNota nonaktif={nonaktif} onBerkas={gantiBerkas} />}

          {galatTampil}
          <div className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-1 text-caption text-muted-foreground">
            <p id="bantuan-tambah">
              {HARIAN_MEMAKAI_CONTOH ? "Buka draf contoh untuk mencoba pemeriksaan pesanan." : BANTUAN[mode]}
            </p>
            {mode === "teks" && (
              <p id="sisa-tambah" aria-live="polite" className="tabular-nums empty:hidden">
                {sisa}
              </p>
            )}
          </div>
          <div className="mt-4 md:flex md:justify-end">
            {HARIAN_MEMAKAI_CONTOH ? (
              <Button asChild variant="secondary" className="h-touch w-full md:h-10 md:w-auto">
                <Link href="/cek">Lihat draf contoh</Link>
              </Button>
            ) : (
              <Button type="submit" disabled={membaca} className="h-touch w-full px-5 font-bold md:h-10 md:w-auto">
                {membaca ? "Membaca…" : gagalBaca >= 3 ? "Coba kirim ulang" : "Baca pesanan"}
              </Button>
            )}
          </div>
        </form>

        <div aria-live="polite">
          {membaca && (
            <section className="rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted">
              <h2 className="text-section font-bold">Sedang membaca pesanan…</h2>
              <p className="mt-1 text-muted-foreground">Kartunya akan dibuka di Perlu dicek.</p>
              <div aria-hidden="true" className="mt-4 grid gap-3">
                <Skeleton className="h-10 w-full animate-none bg-background" />
                <Skeleton className="h-10 w-full animate-none bg-background" />
                <Skeleton className="h-10 w-2/3 animate-none bg-background" />
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
