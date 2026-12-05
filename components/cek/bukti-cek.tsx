import { Check, TriangleAlert } from "lucide-react";
import type { Draf } from "@/lib/kontrak";
import { labelSumber } from "@/lib/ui/data/harian";
import { waktuWib } from "@/lib/ui/data/pesanan";
import { formatJam } from "@/lib/ui/format";

function kutipanDenganBukti(teks: string, bukti: (string | null)[]) {
  const rentang = bukti.flatMap((bukti) => {
    if (!bukti?.trim()) return [];
    const mulai = teks.indexOf(bukti);
    return mulai < 0 ? [] : [{ mulai, akhir: mulai + bukti.length }];
  }).sort((a, b) => a.mulai - b.mulai || b.akhir - a.akhir);
  const hasil = [];
  let posisi = 0;
  for (const { mulai, akhir } of rentang) {
    if (mulai < posisi) continue;
    hasil.push(teks.slice(posisi, mulai), <mark className="rounded-sm bg-pucuk-300 text-foreground" key={mulai}>{teks.slice(mulai, akhir)}</mark>);
    posisi = akhir;
  }
  hasil.push(teks.slice(posisi));
  return hasil;
}

export function KutipanDraf({ draf }: { draf: Draf }) {
  const teks = draf.teksAsli ?? draf.data.transkrip;
  const { pelanggan, kirim, bayar, item } = draf.data;
  const { jam } = waktuWib(draf.dibuatPada);
  return (
    <figure className="mb-5 rounded-xl bg-secondary px-4 py-3 md:mb-4">
      <figcaption className="mb-1 text-caption font-semibold text-muted-foreground">
        {labelSumber[draf.sumber]} · {formatJam(jam)}
      </figcaption>
      <blockquote className="text-tinta-700 wrap-anywhere">
        {teks
          ? <>“{kutipanDenganBukti(teks, [pelanggan.bukti, ...item.map(({ bukti }) => bukti), kirim.bukti, bayar.bukti])}”</>
          : "Kutipan pesan belum tersedia."}
      </blockquote>
    </figure>
  );
}

export function PemeriksaanDraf({ pemeriksaan }: { pemeriksaan: Draf["pemeriksaan"] }) {
  return (
    <aside aria-labelledby="judul-pemeriksaan" className="rounded-xl bg-muted p-4 text-caption">
      <h3 id="judul-pemeriksaan" className="text-section font-bold">Pemeriksaan program</h3>
      <p className="mt-1 text-muted-foreground">Kolom yang perlu diperiksa sebelum pesanan masuk jadwal.</p>
      {pemeriksaan.length > 0 ? (
        <ul className="mt-3 grid gap-2">
          {pemeriksaan.map(({ kolom, lulus, pesan }) => (
            <li key={kolom + pesan} className="flex items-start gap-2 wrap-anywhere">
              {lulus ? <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-lunas" />
                : <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-perlu-cek" />}
              <span><span className="sr-only">{lulus ? "Lulus. " : "Perlu dicek. "}</span>{pesan}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 flex items-center gap-2"><Check aria-hidden="true" className="size-4 shrink-0 text-lunas" /> Tidak ada kolom yang ditandai.</p>}
    </aside>
  );
}
