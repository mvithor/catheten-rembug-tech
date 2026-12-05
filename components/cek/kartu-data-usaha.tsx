"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { usePutusanDraf, type PutusanDraf } from "@/hooks/use-putusan-draf";
import type { Draf } from "@/lib/kontrak";
import { ringkasPerubahanUsaha } from "@/lib/ui/data/perubahan-usaha";
import { kelasFokusPutusan, KonfirmasiSetujui, KonfirmasiTolak } from "./konfirmasi-cek";
import { KutipanIsian } from "./kutipan-isian";

export function KartuDataUsaha({ draf, deskripsi, selesai, onUrungkan }: {
  draf: Draf;
  deskripsi: string;
  selesai: (status: PutusanDraf) => void;
  onUrungkan: (id: string) => void;
}) {
  const perubahan = draf.data.perubahanUsaha;
  const nama = perubahan?.nama ?? "";
  const ringkasan = perubahan ? ringkasPerubahanUsaha(perubahan) : null;
  const { sibuk, putuskan } = usePutusanDraf(draf.id, nama, selesai, onUrungkan, "Perubahan data");
  const [konfirmasi, setKonfirmasi] = useState(false);
  const peringatan = draf.pemeriksaan.filter(({ kolom }) => kolom === "media").map(({ pesan }) => pesan);

  return (
    <article aria-labelledby="judul-keputusan" className="min-w-0">
      <h2 id="judul-keputusan" className="mb-3 text-card-title font-bold wrap-anywhere">
        {ringkasan?.judul ?? "Perubahan data usaha"}
      </h2>
      {ringkasan ? (
        <div className="grid min-w-0 gap-3 rounded-xl bg-muted p-4 md:p-5">
          <h3 className="font-semibold">{ringkasan.label}</h3>
          <dl className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-caption text-muted-foreground">Lama</dt>
              <dd className="wrap-anywhere">{ringkasan.lama}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-caption text-muted-foreground">Baru</dt>
              <dd className="font-semibold wrap-anywhere">{ringkasan.baru}</dd>
            </div>
          </dl>
          <KutipanIsian bukti={draf.data.perubahan_usaha?.bukti} />
          {ringkasan.catatan && <p className="text-caption text-muted-foreground">{ringkasan.catatan}</p>}
          {peringatan.map((pesan) => (
            <p key={pesan} className="flex items-start gap-2 text-caption font-semibold text-perlu-cek">
              <TriangleAlert aria-hidden="true" className="size-4 shrink-0" /> {pesan}
            </p>
          ))}
        </div>
      ) : (
        <p role="alert" className="text-gagal">Perubahan data tidak tersedia. Tolak kartu ini lalu kirim ulang pesannya.</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3 md:justify-end">
        <KonfirmasiTolak nama={nama || null} onTolak={putuskan} sibuk={sibuk} perubahanUsaha />
        <Button id="setujui-draf" type="button" disabled={sibuk || !ringkasan} className={`h-touch md:h-9 ${kelasFokusPutusan}`}
          onClick={() => peringatan.length ? setKonfirmasi(true) : void putuskan()}>
          <Check aria-hidden="true" /> Setujui
        </Button>
      </div>
      <KonfirmasiSetujui pesan={peringatan} deskripsi={deskripsi} open={konfirmasi} onOpenChange={setKonfirmasi} perubahanUsaha
        onSetujui={() => void putuskan()} />
    </article>
  );
}
