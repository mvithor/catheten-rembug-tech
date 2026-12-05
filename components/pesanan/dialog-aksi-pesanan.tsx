"use client";

import { Banknote, Pencil } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { DatePicker } from "@/components/dashboard/date-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CaraBayarSchema, CaraKirimSchema, type CaraBayar, type PesananDetail } from "@/lib/kontrak";
import { formatTanggal, formatUang } from "@/lib/format";
import { catatPembayaran, tanggalAcuanPesanan, ubahPesanan } from "@/lib/ui/data/pesanan";
import { JendelaKerja, tombolKedua, tombolUtama } from "./bersama";
import { alasanKunciItem, bacaPerubahanItem, IsianItemPesanan, siapkanItemPesanan } from "./isian-item-pesanan";
import { LABEL_CARA } from "./logika";

export const LABEL_BAYAR: Record<CaraBayar, string> = { tunai: "Tunai", transfer: "Transfer", qris: "QRIS" };
const kelasIsian = "h-touch w-full min-w-0 border-input bg-card text-base md:h-10 md:text-sm";
const kelasPilih = cn(kelasIsian, "data-[size=default]:h-touch md:data-[size=default]:h-10");

type AksiProps = { pesanan: PesananDetail; menunggu: boolean; onTersimpan: () => void; className?: string };

function useAksiPesanan(onTersimpan: () => void) {
  const [buka, setBuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const kunci = useRef(false);

  function gantiBuka(bukaBaru: boolean) {
    if (kunci.current) return;
    setGalat("");
    setBuka(bukaBaru);
  }

  async function simpan(aksi: () => Promise<unknown>, pesan: string) {
    if (kunci.current) return;
    kunci.current = true;
    setSibuk(true);
    setGalat("");
    try {
      await aksi();
      setBuka(false);
      onTersimpan();
      toast.success(pesan);
    } catch (sebab) {
      setGalat(sebab instanceof Error ? sebab.message : "Perubahan belum tersimpan. Coba lagi.");
    } finally {
      kunci.current = false;
      setSibuk(false);
    }
  }

  return { buka, sibuk, galat, gantiBuka, setGalat, simpan };
}

function KakiAksi({ form, sibuk, label, tutup }: { form: string; sibuk: boolean; label: string; tutup: () => void }) {
  return (
    <>
      <Button type="button" variant="ghost" className={tombolKedua} disabled={sibuk} onClick={tutup}>Batal</Button>
      <Button type="submit" form={form} className={tombolUtama} disabled={sibuk}>{sibuk ? "Menyimpan…" : label}</Button>
    </>
  );
}

function GalatAksi({ pesan }: { pesan: string }) {
  return pesan ? <p role="alert" className="rounded-lg bg-gagal-bg p-3 text-gagal">{pesan}</p> : null;
}

export function DialogPembayaran({ pesanan, menunggu, onTersimpan, className }: AksiProps) {
  const id = useId();
  const aksi = useAksiPesanan(onTersimpan);
  const [jumlah, setJumlah] = useState("");
  const [cara, setCara] = useState<CaraBayar | null>(null);
  const [tanggal, setTanggal] = useState("");
  const [catatan, setCatatan] = useState("");

  function buka(bukaBaru: boolean) {
    if (bukaBaru) {
      setJumlah("");
      setCara(null);
      setTanggal(tanggalAcuanPesanan());
      setCatatan("");
    }
    aksi.gantiBuka(bukaBaru);
  }

  function kirim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nominal = Number(jumlah);
    if (!Number.isSafeInteger(nominal) || nominal <= 0 || nominal > pesanan.sisa) {
      aksi.setGalat(`Isi jumlah antara ${formatUang(1)} dan ${formatUang(pesanan.sisa)}.`);
      return;
    }
    void aksi.simpan(
      () => catatPembayaran(pesanan.id, { jumlah: nominal, tanggal, cara, catatan: catatan.trim() || null }),
      "Pembayaran dicatat.",
    );
  }

  return (
    <JendelaKerja open={aksi.buka} onOpenChange={buka} judul="Catat pembayaran" keterangan={pesanan.namaTampil}
      pemicu={<Button type="button" className={cn(tombolUtama, className)} disabled={menunggu}>
        <Banknote aria-hidden="true" strokeWidth={1.75} /> Catat pembayaran
      </Button>}
      kaki={<KakiAksi form={id} sibuk={aksi.sibuk} label="Simpan pembayaran" tutup={() => buka(false)} />}
    >
      <form id={id} onSubmit={kirim} aria-busy={aksi.sibuk}>
        <fieldset disabled={aksi.sibuk} className="grid min-w-0 gap-4">
          <p className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted p-3">
            <span>Sisa sebelum dicatat</span><strong>{formatUang(pesanan.sisa)}</strong>
          </p>
          <div className="grid gap-2">
            <Label htmlFor={id + "-jumlah"}>Jumlah dibayar (Rp)</Label>
            <Input id={id + "-jumlah"} inputMode="numeric" value={jumlah} className={kelasIsian}
              onChange={(event) => setJumlah(event.target.value.replace(/\D/g, ""))} />
            <Button type="button" variant="secondary" className={cn(tombolKedua, "justify-self-start")}
              onClick={() => setJumlah(String(pesanan.sisa))}>Lunasi {formatUang(pesanan.sisa)}</Button>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={id + "-cara"}>Cara bayar</Label>
            <Select value={cara ?? "kosong"} onValueChange={(nilai) => setCara(CaraBayarSchema.safeParse(nilai).data ?? null)}>
              <SelectTrigger id={id + "-cara"} className={kelasPilih}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="kosong" className="min-h-touch md:min-h-9">Tidak dicatat</SelectItem>
                {Object.entries(LABEL_BAYAR).map(([nilai, label]) =>
                  <SelectItem key={nilai} value={nilai} className="min-h-touch md:min-h-9">{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={id + "-tanggal"}>Tanggal bayar</Label>
            <DatePicker id={id + "-tanggal"} label="Tanggal bayar" value={tanggal || null} onChange={setTanggal} className={kelasIsian}>
              {tanggal ? formatTanggal(tanggal) : "Pilih tanggal"}
            </DatePicker>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={id + "-catatan"}>Catatan (opsional)</Label>
            <Input id={id + "-catatan"} value={catatan} maxLength={255} className={kelasIsian}
              onChange={(event) => setCatatan(event.target.value)} />
          </div>
          <GalatAksi pesan={aksi.galat} />
        </fieldset>
      </form>
    </JendelaKerja>
  );
}

function isianPesanan(pesanan: PesananDetail) {
  return {
    namaPelanggan: pesanan.namaTampil, tanggalKirim: pesanan.tanggalKirim, jamKirim: pesanan.jamKirim ?? "",
    cara: pesanan.cara, alamat: pesanan.alamat ?? "", alasan: "",
  };
}

export function DialogUbahPesanan({ pesanan, menunggu, onTersimpan, className }: AksiProps) {
  const id = useId();
  const aksi = useAksiPesanan(onTersimpan);
  const awal = isianPesanan(pesanan);
  const [isi, setIsi] = useState(awal);
  const [item, setItem] = useState(() => siapkanItemPesanan(pesanan.item));
  const alasanTerkunci = alasanKunciItem(pesanan.item);

  function ubah(perubahan: Partial<typeof isi>) {
    setIsi((sebelum) => ({ ...sebelum, ...perubahan }));
  }

  function buka(bukaBaru: boolean) {
    if (bukaBaru) {
      setIsi(awal);
      setItem(siapkanItemPesanan(pesanan.item));
    }
    aksi.gantiBuka(bukaBaru);
  }

  function kirim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hasilItem = bacaPerubahanItem(pesanan.item, item);
    if (hasilItem.galat) {
      aksi.setGalat(hasilItem.galat);
      return;
    }
    const perubahan = {
      ...(isi.namaPelanggan.trim() !== awal.namaPelanggan && { namaPelanggan: isi.namaPelanggan.trim() }),
      ...(isi.tanggalKirim !== awal.tanggalKirim && { tanggalKirim: isi.tanggalKirim }),
      ...(isi.jamKirim !== awal.jamKirim && { jamKirim: isi.jamKirim || null }),
      ...(isi.cara !== awal.cara && { cara: isi.cara }),
      ...(isi.alamat.trim() !== awal.alamat && { alamat: isi.alamat.trim() || null }),
      ...(hasilItem.item && { item: hasilItem.item }),
    };
    if (!isi.alasan.trim()) {
      aksi.setGalat("Isi alasan perubahan sebelum menyimpan.");
      return;
    }
    if (Object.keys(perubahan).length === 0) {
      aksi.setGalat("Ubah setidaknya satu isian pesanan sebelum menyimpan.");
      return;
    }
    void aksi.simpan(() => ubahPesanan(pesanan.id, { ...perubahan, alasan: isi.alasan }), "Perubahan pesanan disimpan.");
  }

  return (
    <JendelaKerja samping open={aksi.buka} onOpenChange={buka} judul="Ubah pesanan"
      keterangan={`${pesanan.namaTampil}. Perubahan dicatat di riwayat.`}
      pemicu={<Button type="button" variant="ghost" className={cn(tombolKedua, className)} disabled={menunggu}>
        <Pencil aria-hidden="true" strokeWidth={1.75} /> Ubah pesanan
      </Button>}
      kaki={<KakiAksi form={id} sibuk={aksi.sibuk} label="Simpan perubahan" tutup={() => buka(false)} />}
    >
      <form id={id} onSubmit={kirim} aria-busy={aksi.sibuk}>
        <fieldset disabled={aksi.sibuk} className="grid min-w-0 gap-4">
          <div className="grid gap-2">
            <Label htmlFor={id + "-nama"}>Nama pelanggan</Label>
            <Input id={id + "-nama"} value={isi.namaPelanggan} maxLength={255} required className={kelasIsian}
              onChange={(event) => ubah({ namaPelanggan: event.target.value })} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor={id + "-tanggal"}>Tanggal kirim</Label>
              <DatePicker id={id + "-tanggal"} label="Tanggal kirim" value={isi.tanggalKirim}
                onChange={(tanggalKirim) => ubah({ tanggalKirim })} className={kelasIsian}>
                {formatTanggal(isi.tanggalKirim)}
              </DatePicker>
            </div>
            <div className="grid gap-2">
              <Label htmlFor={id + "-jam"}>Jam kirim</Label>
              <Input id={id + "-jam"} type="time" value={isi.jamKirim} className={kelasIsian}
                onChange={(event) => ubah({ jamKirim: event.target.value })} />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={id + "-cara"}>Cara kirim</Label>
            <Select value={isi.cara ?? "kosong"} onValueChange={(nilai) => ubah({
              cara: CaraKirimSchema.safeParse(nilai).data ?? null,
              ...(nilai === "diambil" && { alamat: "" }),
            })}>
              <SelectTrigger id={id + "-cara"} className={kelasPilih}><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="kosong" className="min-h-touch md:min-h-9">Belum disebut</SelectItem>
                {Object.entries(LABEL_CARA).map(([nilai, label]) =>
                  <SelectItem key={nilai} value={nilai} className="min-h-touch md:min-h-9">{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {isi.cara !== "diambil" && (
            <div className="grid gap-2">
              <Label htmlFor={id + "-alamat"}>Alamat kirim</Label>
              <Input id={id + "-alamat"} value={isi.alamat} className={kelasIsian}
                onChange={(event) => ubah({ alamat: event.target.value })} />
            </div>
          )}
          <section aria-labelledby={id + "-item"} className="grid min-w-0 gap-2">
            <h3 id={id + "-item"} className="font-semibold">Isi pesanan</h3>
            {alasanTerkunci ? (
              <p className="text-caption text-muted-foreground">
                {alasanTerkunci} Daftar menu belum bisa diubah. Rincian lain tetap bisa diubah.
              </p>
            ) : aksi.buka && (
              <IsianItemPesanan riwayat={pesanan.item} item={item} onUbah={setItem} sibuk={aksi.sibuk} />
            )}
          </section>
          <div className="grid gap-2">
            <Label htmlFor={id + "-alasan"}>Alasan perubahan (wajib)</Label>
            <Textarea id={id + "-alasan"} value={isi.alasan} maxLength={233} className="min-h-20 border-input bg-card text-base md:text-sm"
              onChange={(event) => ubah({ alasan: event.target.value })} />
          </div>
          <GalatAksi pesan={aksi.galat} />
        </fieldset>
      </form>
    </JendelaKerja>
  );
}
