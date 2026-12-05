"use client";

import { Camera, Images, RotateCcw, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button } from "@/components/ui/button";
import { periksaBerkas } from "@/lib/ui/media/berkas";
import { kecilkanFoto } from "@/lib/ui/media/foto";

type Pratinjau = { url: string; lebar: number; tinggi: number };

const pilihan = "h-touch w-full px-4 md:h-10 md:bg-card";

export function FotoNota({ nonaktif, onBerkas }: { nonaktif: boolean; onBerkas: (foto: Blob | null) => void }) {
  const [pratinjau, setPratinjau] = useState<Pratinjau | null>(null);
  const [memproses, setMemproses] = useState(false);
  const [galat, setGalat] = useState<string>();
  const kamera = useRef<HTMLInputElement>(null);
  const galeri = useRef<HTMLInputElement>(null);
  const giliran = useRef(0);

  useEffect(() => () => {
    giliran.current++;
  }, []);
  useEffect(() => () => {
    if (pratinjau) URL.revokeObjectURL(pratinjau.url);
  }, [pratinjau]);

  async function pilih(e: ChangeEvent<HTMLInputElement>) {
    const berkas = e.target.files?.[0];
    e.target.value = ""; // agar foto yang sama bisa dipilih lagi
    if (!berkas) return;
    const nomor = ++giliran.current;
    setGalat(undefined);
    if (!berkas.type.startsWith("image/")) {
      setGalat("Berkas ini bukan gambar. Pilih foto nota.");
      return;
    }
    setMemproses(true);
    try {
      const hasil = await kecilkanFoto(berkas);
      if (nomor !== giliran.current) return;
      const salah = periksaBerkas(hasil.berkas);
      if (salah) {
        setGalat(salah);
        return;
      }
      setPratinjau({ url: URL.createObjectURL(hasil.berkas), lebar: hasil.lebar, tinggi: hasil.tinggi });
      onBerkas(hasil.berkas);
    } catch (sebab) {
      if (nomor === giliran.current) setGalat(sebab instanceof Error ? sebab.message : "Foto belum bisa diproses. Coba foto lain.");
    } finally {
      if (nomor === giliran.current) setMemproses(false);
    }
  }

  function ganti() {
    setPratinjau(null);
    setGalat(undefined);
    onBerkas(null);
  }

  return (
    <section aria-labelledby="judul-foto" className="mt-5 rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted">
      <h2 id="judul-foto" className="sr-only">Foto nota</h2>
      <input ref={kamera} type="file" accept="image/*" capture="environment" hidden onChange={pilih} />
      <input ref={galeri} type="file" accept="image/*" hidden onChange={pilih} />

      {pratinjau ? (
        <div className="grid gap-3">
          {/* Pratinjau dari URL objek lokal; next/image tidak dipakai untuk blob. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={pratinjau.url}
            width={pratinjau.lebar}
            height={pratinjau.tinggi}
            alt="Pratinjau foto nota yang akan dibaca"
            className="mx-auto max-h-96 w-auto max-w-full rounded-xl bg-muted object-contain"
          />
          <Button type="button" variant="secondary" onClick={ganti} disabled={nonaktif} className="h-touch justify-self-center px-4 md:h-10 md:bg-card">
            <RotateCcw aria-hidden="true" strokeWidth={1.75} />
            Ganti foto
          </Button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Button type="button" variant="secondary" onClick={() => kamera.current?.click()} disabled={nonaktif || memproses} className={pilihan}>
            <Camera aria-hidden="true" strokeWidth={1.75} />
            Ambil foto
          </Button>
          <Button type="button" variant="secondary" onClick={() => galeri.current?.click()} disabled={nonaktif || memproses} className={pilihan}>
            <Images aria-hidden="true" strokeWidth={1.75} />
            Pilih dari galeri
          </Button>
        </div>
      )}

      <p aria-live="polite" className="mt-3 text-center font-bold empty:hidden">
        {memproses ? "Menyiapkan foto…" : ""}
      </p>
      {galat && (
        <p role="alert" className="mt-3 flex items-start gap-2 text-caption text-gagal">
          <TriangleAlert className="size-4 shrink-0" aria-hidden="true" strokeWidth={1.75} />
          {galat}
        </p>
      )}
      <p className="mt-3 text-caption text-muted-foreground">
        Foto nota tulisan tangan atau cetak. Pastikan semua baris terbaca dan tidak terpotong.
      </p>
    </section>
  );
}
