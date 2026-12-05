"use client";

import { Camera, MessageCircle, Mic, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { PageTitle } from "@/components/dashboard/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiWebError } from "@/lib/ui/api";
import { HARIAN_MEMAKAI_CONTOH, kabariPerubahan } from "@/lib/ui/data/harian";
import { tambahPesanan } from "@/lib/ui/data/pesanan";

const CARA_SEGERA = [
  { label: "Rekam suara", icon: Mic },
  { label: "Foto nota", icon: Camera },
];

const cara = "h-auto min-h-16 flex-col gap-1 rounded-tab px-1 py-2 whitespace-normal md:min-h-10 md:flex-row md:gap-2";

function CaraMasuk({ onTempel }: { onTempel: () => void }) {
  return (
    <div role="group" aria-label="Cara memasukkan pesanan" className="grid grid-cols-3 gap-1 rounded-xl bg-card p-1 md:bg-muted">
      <Button type="button" variant="ghost" onClick={onTempel} aria-pressed="true" disabled={HARIAN_MEMAKAI_CONTOH} className={`${cara} bg-accent font-bold shadow-current md:bg-card`}>
        <MessageCircle aria-hidden="true" strokeWidth={1.75} />
        Tempel teks
      </Button>
      {CARA_SEGERA.map(({ label, icon: Icon }) => (
        <Button
          key={label}
          type="button"
          variant="ghost"
          disabled
          className={`${cara} text-muted-foreground disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100 disabled:hover:bg-transparent`}
        >
          <Icon aria-hidden="true" strokeWidth={1.75} />
          <span>{label}</span>
          <span className="text-xs font-normal">Segera</span>
        </Button>
      ))}
    </div>
  );
}

export function TambahPesanan() {
  const router = useRouter();
  const [teks, setTeks] = useState("");
  const [galat, setGalat] = useState<string>();
  const [gagalBaca, setGagalBaca] = useState(0);
  const [membaca, setMembaca] = useState(false);
  const permintaan = useRef<AbortController>(null);
  const kolom = useRef<HTMLTextAreaElement>(null);

  useEffect(() => () => permintaan.current?.abort(), []);

  async function baca(e: FormEvent) {
    e.preventDefault();
    if (permintaan.current || HARIAN_MEMAKAI_CONTOH) return;
    if (!teks.trim()) {
      setGalat("Isi teks pesanan dulu.");
      kolom.current?.focus();
      return;
    }

    const controller = new AbortController();
    permintaan.current = controller;
    setGalat(undefined);
    setMembaca(true);
    try {
      const { draftId } = await tambahPesanan(teks, controller.signal);
      if (controller.signal.aborted) return;
      kabariPerubahan();
      router.push(`/cek/${draftId}`);
    } catch (sebab) {
      if (controller.signal.aborted) return;
      permintaan.current = null;
      if (sebab instanceof ApiWebError && sebab.galat === "gagal_baca") {
        const jumlah = gagalBaca + 1;
        setGagalBaca(jumlah);
        setGalat(jumlah >= 3 ? "Pesanan belum berhasil dibaca. Coba kirim ulang." : sebab.message);
      } else {
        setGalat(sebab instanceof Error ? sebab.message : "Pesanan belum bisa dibaca. Coba lagi.");
      }
      setMembaca(false);
    }
  }

  return (
    <>
      <PageTitle>Tambah pesanan</PageTitle>
      <p className="mb-5 text-muted-foreground md:-mt-3">
        Cadangan bila WhatsApp bermasalah. Hasilnya tetap lewat Perlu dicek.
      </p>
      <div className="grid gap-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start lg:gap-10">
        <form onSubmit={baca} noValidate aria-busy={membaca}>
          <CaraMasuk onTempel={() => kolom.current?.focus()} />
          <label htmlFor="isi-chat" className="mt-5 mb-2 block font-bold">Isi chat pesanan</label>
          <Textarea
            ref={kolom}
            id="isi-chat"
            value={teks}
            onChange={(e) => {
              setTeks(e.target.value);
              setGalat(undefined);
              setGagalBaca(0);
            }}
            readOnly={membaca || HARIAN_MEMAKAI_CONTOH}
            aria-invalid={Boolean(galat)}
            aria-describedby={galat ? "galat-chat bantuan-chat" : "bantuan-chat"}
            className="min-h-52 bg-card md:min-h-60 md:text-base"
          />
          {galat && (
            <p id="galat-chat" role="alert" className="mt-2 flex items-start gap-2 text-caption text-gagal">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" strokeWidth={1.75} />
              {galat}
            </p>
          )}
          <p id="bantuan-chat" className="mt-2 text-caption text-muted-foreground">
            Salin isi chat dari WhatsApp lalu tempel di sini.
          </p>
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

        <section aria-live="polite" className="rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted">
          <h2 className="text-section font-bold">{membaca ? "Sedang membaca pesanan…" : "Setelah dibaca"}</h2>
          <p className="mt-1 text-muted-foreground">
            {membaca
              ? "Kartunya lalu dibuka di Perlu dicek."
              : "Periksa kartu hasil baca di Perlu dicek sebelum menyetujui pesanan."}
          </p>
          {membaca && (
            <div aria-hidden="true" className="mt-4 grid gap-3">
              <Skeleton className="h-10 w-full animate-none bg-background" />
              <Skeleton className="h-10 w-full animate-none bg-background" />
              <Skeleton className="h-10 w-2/3 animate-none bg-background" />
            </div>
          )}
        </section>
      </div>
    </>
  );
}
