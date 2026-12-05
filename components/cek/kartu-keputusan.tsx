"use client";

import { Ban, Check, Plus, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { cn } from "cn";
import { DatePicker } from "@/components/dashboard/date-picker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { HARIAN_MEMAKAI_CONTOH, tanggalDemo, kekuranganDraf, ubahDraf } from "@/lib/ui/data/harian";
import { ringkasPerubahanDraf } from "@/lib/ui/data/perubahan-draf";
import { KOLOM_ANGKA_BELUM_DIPAKAI, pesanAngkaBelumDipakai } from "@/lib/periksa/batas";
import { KOLOM_KAPASITAS } from "@/lib/periksa/kapasitas";
import { KOLOM_MENU_LAIN } from "@/lib/periksa/menu-lain";
import { KOLOM_SARAN_PELANGGAN } from "@/lib/periksa/pelanggan-sama";
import {
  cariMenu, gabungItem, kunciMenu, menuUntukDraf, samakan, sebutanMenu, TEKS_MENU_DRAF_DIPERBARUI,
  terapkanPerubahan, versiMenuDraf,
} from "@/lib/periksa/perubahan";
import { rencanaBayarDraf } from "@/lib/periksa/rencana-bayar";
import { judulKartuDraf, namaDitandai, namaTampilDraf, namaUntukKalimat } from "@/lib/ui/data/nama-draf";
import { tanggalAcuanPesanan } from "@/lib/ui/data/pesanan";
import { usePutusanDraf, type PutusanDraf } from "@/hooks/use-putusan-draf";
import {
  CaraKirimSchema, jenisDrafUsaha, MAKS_HARGA_MENU_LAIN, MAKS_NAMA_MENU_LAIN, type Draf, type Menu, type UbahDraf,
} from "@/lib/kontrak";
import { formatTanggal, formatUang } from "@/lib/ui/format";
import { toast } from "sonner";
import { KutipanDraf, PemeriksaanDraf } from "./bukti-cek";
import { bukanGanda, PeringatanGanda, SalinTeksTanya } from "./ganda-tanya";
import { KonfirmasiSetujui, KonfirmasiTolak } from "./konfirmasi-cek";
import { KutipanIsian } from "./kutipan-isian";
import { kelasIsian, kelasRagu, PilihanBayar, PilihanJam } from "./pilihan-cek";
import { KartuDataUsaha } from "./kartu-data-usaha";
import { KartuSelesai } from "./kartu-selesai";

/** Nilai pilihan untuk menu di luar daftar; nama dan harganya diisi pemilik. */
export const MENU_LAIN = "menu-lain";
type IsianItem = { id: number; menuItemId: string; jumlah: string; namaLain?: string; hargaLain?: string };

const hargaLainSah = (harga?: string) => {
  const nilai = Number(harga);
  return Number.isSafeInteger(nilai) && nilai >= 1000 && nilai <= MAKS_HARGA_MENU_LAIN;
};
export const itemLainSah = ({ menuItemId, namaLain, hargaLain }: IsianItem) =>
  menuItemId === MENU_LAIN && Boolean(namaLain?.trim()) && (namaLain?.trim().length ?? 0) <= MAKS_NAMA_MENU_LAIN && hargaLainSah(hargaLain);

export function isianItem(draf: Draf, katalog: Menu[]): IsianItem[] {
  const sasaran = draf.jenis === "ubah" ? draf.sasaran : null;
  const menu = menuUntukDraf(katalog, draf.data, sasaran?.item);
  const hasilUbah = sasaran ? terapkanPerubahan(sasaran.item, draf.data.item, menu) : [];
  const lamaGabung = sasaran ? gabungItem(sasaran.item) : [];
  const tunggal = lamaGabung.length === 1 ? lamaGabung[0] : null;
  const item = draf.data.item.map((baris, id) => {
    // Aturan cocok sama dengan terapkanPerubahan: ID menu dulu, nama hanya bila tidak ada ID.
    const pilihan = cariMenu(baris.menu, menu) ?? cariMenu(baris.teks, menu)
      ?? (tunggal && !sebutanMenu(baris)
        ? tunggal.menuItemId ? menu.find((satu) => satu.id === tunggal.menuItemId) : cariMenu(tunggal.namaMenu, menu)
        : undefined);
    const diusulkan = pilihan && hasilUbah.find((satu) =>
      kunciMenu(satu) === (satu.menuItemId ? pilihan.id : samakan(pilihan.nama)));
    const jumlah = baris.jumlah ?? (diusulkan ? diusulkan.jumlah : null);
    // Pesanan baru dengan sebutan yang tidak ada di daftar menjadi "Menu lain".
    if (!pilihan && !sasaran && draf.jenis === "pesanan_baru" && baris.teks && !cariMenu(baris.teks, katalog)) {
      return { id, menuItemId: MENU_LAIN, jumlah: jumlah !== null ? String(jumlah) : "",
        namaLain: baris.teks, hargaLain: baris.harga_satuan != null ? String(baris.harga_satuan) : "" };
    }
    return { id, menuItemId: pilihan?.id ?? "", jumlah: jumlah !== null ? String(jumlah) : "" };
  });
  if (sasaran) return item;
  return item.length > 0 ? item : [{ id: 0, menuItemId: "", jumlah: "" }];
}

function raguPada(draf: Draf, kolom: string) {
  return draf.pemeriksaan.find((cek) => cek.kolom === kolom && !cek.lulus)?.pesan
    ?? draf.data.ragu.find((item) => item.kolom === kolom)?.alasan;
}

export function pesanRagu(draf: Draf) {
  const cek = new Map(draf.data.ragu.map(({ kolom, alasan }) => [kolom, alasan]));
  for (const { kolom, lulus, pesan } of draf.pemeriksaan.filter(bukanGanda)) {
    if (!lulus) cek.set(kolom, pesan);
  }
  return [...cek.values()];
}

function Kolom({ id, label, ragu, bukti, children, className }: {
  id: string;
  label: string;
  ragu?: string;
  bukti?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("grid min-w-0 content-start gap-1.5", className)}>
      <Label className="font-semibold" htmlFor={id}>{label}</Label>
      {children}
      <KutipanIsian bukti={bukti} />
      {ragu && (
        <p id={id + "-ragu"} className="flex items-start gap-1.5 text-caption font-semibold text-perlu-cek">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />{ragu}
        </p>
      )}
    </div>
  );
}

type PropertiKartu = {
  draf: Draf;
  menu: Menu[];
  judul: string;
  deskripsi: string;
  posisi: string;
  selesai: (status: PutusanDraf) => void;
  onUrungkan: (id: string) => void;
};

export function KartuKeputusan(properti: PropertiKartu) {
  if (properti.draf.jenis === "selesai") return <KartuSelesai {...properti} />;
  return jenisDrafUsaha(properti.draf.jenis) ? <KartuDataUsaha {...properti} /> : <KartuPesanan {...properti} />;
}

function KartuPesanan({ draf, menu: katalog, judul, deskripsi, posisi, selesai, onUrungkan }: PropertiKartu) {
  const [asal, setAsal] = useState(draf);
  const [drafTerakhir, setDrafTerakhir] = useState(draf);
  const [ubah, setUbah] = useState<UbahDraf>({});
  const [itemDiubah, setItemDiubah] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);
  const kunciSimpan = useRef(false);
  const [galat, setGalat] = useState("");
  const [konfirmasi, setKonfirmasi] = useState<{
    buka: boolean; pesan: string[]; angkaDiperiksa?: string; versiMenu?: string; menuDiperbarui?: boolean;
  }>({ buka: false, pesan: [] });
  const [items, setItems] = useState(() => isianItem(draf, katalog));
  const [suntingUsulan, setSuntingUsulan] = useState(false);

  const adaPerubahan = itemDiubah || Object.keys(ubah).length > 0;
  if (draf !== drafTerakhir && !adaPerubahan && !menyimpan) {
    setDrafTerakhir(draf);
    setAsal(draf);
    setItems(isianItem(draf, katalog));
  }
  const { data, saran } = asal;
  const menu = menuUntukDraf(katalog, data, asal.sasaran?.item);
  const ringkasan = asal.jenis === "ubah" && asal.sasaran
    ? ringkasPerubahanDraf(data, asal.sasaran, menu, saran.jamKirim) : null;
  const nama = ubah.namaPelanggan ?? data.pelanggan.nama ?? "";
  // Nama yang ditandai program tidak menjadi judul sampai pemilik membetulkannya.
  const namaBelumJelas = ubah.namaPelanggan === undefined && namaDitandai(asal.pemeriksaan);
  const namaTampil = ubah.namaPelanggan === undefined
    ? namaTampilDraf(asal, "pelanggan")
    : nama.trim() || asal.sasaran?.namaTampil || "pelanggan";
  // Nama untuk kalimat tanya (Tolak pesanan ...?); null bila belum jelas atau kosong.
  const namaKalimat = namaBelumJelas ? null
    : (ubah.namaPelanggan === undefined ? namaTampilDraf(asal, "") : nama.trim() || asal.sasaran?.namaTampil || "") || null;
  const sasaranBatal = asal.sasaran?.status === "batal";
  const { sibuk, putuskan } = usePutusanDraf(draf.id, namaTampil, selesai, onUrungkan);
  const memuat = menyimpan || sibuk;
  const jadwalLama = ringkasan ? asal.sasaran : null;
  const tanggal = ubah.tanggalKirim ?? data.kirim.tanggal ?? jadwalLama?.tanggalKirim ?? null;
  const jam = ubah.jamKirim ?? data.kirim.jam ?? (data.kirim.bagian_hari ? null : jadwalLama?.jamKirim ?? null);
  const cara = ubah.cara ?? data.kirim.cara ?? jadwalLama?.cara ?? null;
  const alamat = ubah.alamat ?? data.kirim.alamat ?? jadwalLama?.alamat ?? "";
  const statusBayar = ubah.statusBayar ?? data.bayar.status;
  const nominal = ubah.nominal === undefined ? data.bayar.nominal : ubah.nominal;
  const itemsValid = items.length > 0 && items.every((baris) => {
    const banyak = Number(baris.jumlah);
    return (menu.some(({ id }) => id === baris.menuItemId) || itemLainSah(baris)) && Number.isSafeInteger(banyak) && banyak > 0;
  });
  function hargaSatuan(id: number, menuTerpilih?: Menu) {
    if (!menuTerpilih) return undefined;
    const itemUsulan = data.item[id];
    if (itemUsulan?.menu === menuTerpilih.nama && itemUsulan.harga_satuan != null) return itemUsulan.harga_satuan;
    const itemAwal = asal.sasaran?.item.find((satu) => satu.menuItemId === menuTerpilih.id
      || (!satu.menuItemId && samakan(satu.namaMenu) === samakan(menuTerpilih.nama)));
    return itemAwal?.hargaSatuan ?? menuTerpilih.harga;
  }
  const totalItem = items.reduce((subtotal, { id, menuItemId, jumlah, hargaLain }) => {
    if (menuItemId === MENU_LAIN) return subtotal + (hargaLainSah(hargaLain) ? Number(hargaLain) : 0) * Number(jumlah);
    const menuTerpilih = menu.find((satu) => satu.id === menuItemId);
    return subtotal + (hargaSatuan(id, menuTerpilih) ?? 0) * Number(jumlah);
  }, 0);
  const total = !itemDiubah && asal.sasaran ? ringkasan?.total ?? asal.sasaran.total : totalItem;
  const dibayar = jadwalLama?.dibayar ?? 0;
  const jumlahBayar = ringkasan ? rencanaBayarDraf({ intent: data.intent, bayar: { ...data.bayar, status: statusBayar, nominal } }, total, dibayar).jumlah : nominal ?? 0;
  const dpValid = statusBayar !== "dp" || Boolean(nominal && nominal > 0 &&
    (ringkasan ? jumlahBayar >= 0 && jumlahBayar + dibayar <= total : total === 0 || nominal < total));
  const kurangAsal = kekuranganDraf(asal);
  const isiKurang = (!itemsValid && (asal.jenis === "pesanan_baru" || itemDiubah || kurangAsal.includes("item")))
    || (asal.jenis === "pesanan_baru" && !tanggal);
  const namaValid = ubah.namaPelanggan === undefined || ubah.namaPelanggan.trim().length > 0;
  const pesan = pesanRagu(asal);
  const angkaTertinggal = pesanAngkaBelumDipakai(asal.pemeriksaan);
  const lewatKapasitas = raguPada(asal, KOLOM_KAPASITAS);
  const cekTampil = asal.pemeriksaan.filter((cek) => bukanGanda(cek)
    && cek.kolom !== KOLOM_ANGKA_BELUM_DIPAKAI && (!ringkasan || cek.kolom !== "bayar.rencana"));

  function kolomDiubah(isi: UbahDraf) {
    setUbah((sebelum) => ({ ...sebelum, ...isi }));
    setGalat("");
  }

  function itemBerubah(itemsBaru: IsianItem[]) {
    setItems(itemsBaru);
    setItemDiubah(true);
    setGalat("");
  }

  async function simpan() {
    if (!adaPerubahan) return asal;
    const patch: UbahDraf = { ...ubah };
    if (itemDiubah) patch.item = items.map(({ menuItemId, jumlah, namaLain, hargaLain }) => menuItemId === MENU_LAIN
      ? { menuItemId: null, namaMenu: namaLain?.trim() ?? "", hargaSatuan: Number(hargaLain), jumlah: Number(jumlah) }
      : { menuItemId, jumlah: Number(jumlah) });
    const tersimpan = await ubahDraf(asal.id, patch);
    setAsal(tersimpan);
    setDrafTerakhir(draf);
    setItems(isianItem(tersimpan, katalog));
    setUbah({});
    setItemDiubah(false);
    return tersimpan;
  }

  async function kerjakan(aksi: () => Promise<void>) {
    if (kunciSimpan.current || sibuk) return;
    kunciSimpan.current = true;
    setGalat("");
    setMenyimpan(true);
    try {
      await aksi();
    } catch (sebab) {
      setGalat(sebab instanceof Error ? sebab.message : "Perubahan belum tersimpan. Coba lagi.");
    } finally {
      kunciSimpan.current = false;
      setMenyimpan(false);
    }
  }

  function mintaPersetujuan() {
    void kerjakan(async () => {
      const simpanan = await simpan();
      if (kekuranganDraf(simpanan).length) {
        setGalat("Lengkapi menu, harga menu di luar daftar, jumlah, dan tanggal kirim sebelum menyetujui.");
        return;
      }
      const masihRagu = pesanRagu(simpanan);
      const versiMenu = versiMenuDraf(simpanan.data, katalog);
      const menuDiperbarui = Boolean(simpanan.data.menuDiperbarui);
      if (menuDiperbarui) masihRagu.unshift(TEKS_MENU_DRAF_DIPERBARUI);
      if (masihRagu.length > 0) {
        const angkaDiperiksa = pesanAngkaBelumDipakai(simpanan.pemeriksaan);
        setKonfirmasi({ buka: true, pesan: masihRagu, angkaDiperiksa, versiMenu, menuDiperbarui });
      }
      else await putuskan(undefined, undefined, versiMenu);
    });
  }

  const kirimDiubah = [ubah.tanggalKirim, ubah.jamKirim, ubah.cara, ubah.alamat].some((isi) => isi !== undefined);
  const bayarDiubah = ubah.statusBayar !== undefined || ubah.nominal !== undefined;
  const raguNama = ubah.namaPelanggan === undefined ? raguPada(asal, "pelanggan.nama") : undefined;
  // Nama sama dengan pelanggan lama, alamat/telepon beda: pemilik memilih sama atau baru.
  const saranPelanggan = raguPada(asal, KOLOM_SARAN_PELANGGAN);
  const pilihanPelanggan = ubah.pelangganPilihan ?? data.pelanggan.pilihan;
  const raguTanggal = ubah.tanggalKirim === undefined ? raguPada(asal, "kirim.tanggal") : undefined;
  const raguJam = ubah.jamKirim === undefined ? raguPada(asal, "kirim.jam") : undefined;
  const raguCara = ubah.cara === undefined ? raguPada(asal, "kirim.cara") : undefined;
  const raguAlamat = !alamat.trim() ? raguPada(asal, "kirim.alamat") : undefined;
  const raguBayar = ubah.statusBayar === undefined ? raguPada(asal, "bayar.status") : undefined;
  const jamPetunjuk = raguJam ? "jam-cek-ragu" : undefined;
  const bayarPetunjuk = raguBayar ? "bayar-cek-ragu" : undefined;
  const pesanTerkunci = sasaranBatal ? "Pesanan terkait sudah dibatalkan."
    : kurangAsal.includes("sasaran") ? "Pesanan terkait belum ditemukan."
    : isiKurang ? "Isi menu, jumlah, dan tanggal kirim sebelum menyetujui."
    : !namaValid ? "Isi nama pelanggan sebelum menyimpan."
    : !dpValid ? "Periksa jumlah DP sebelum menyetujui." : "";

  return (
    <article aria-labelledby="judul-keputusan" className="min-w-0 pb-24 md:pb-0">
      <div className="md:mb-4 md:flex md:items-baseline md:justify-between md:gap-3">
        <h2 id="judul-keputusan" className={cn("text-card-title font-bold wrap-anywhere", ringkasan ? "mb-3 md:mb-0" : "sr-only md:not-sr-only")}>
          {ringkasan ? `Perubahan pesanan ${asal.sasaran?.namaTampil}` : judulKartuDraf(judul, namaTampil, namaBelumJelas)}
        </h2>
        <span className="hidden shrink-0 text-caption text-muted-foreground md:block">{posisi}</span>
      </div>
      <PeringatanGanda pemeriksaan={asal.pemeriksaan} />
      {data.menuDiperbarui && (
        <p role="note" className="mb-4 flex items-start gap-2 rounded-lg bg-perlu-cek-bg px-3 py-2 font-semibold text-perlu-cek wrap-anywhere">
          <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
          <span>{TEKS_MENU_DRAF_DIPERBARUI}</span>
        </p>
      )}
      {lewatKapasitas && (
        <p role="note" className="mb-4 flex items-start gap-2 rounded-lg bg-perlu-cek-bg px-3 py-2 font-semibold text-perlu-cek wrap-anywhere">
          <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
          <span><span className="sr-only">Perlu dicek. </span>Lewat kapasitas: {lewatKapasitas}</span>
        </p>
      )}
      {angkaTertinggal && (
        <p role="note" className="mb-4 flex items-start gap-2 rounded-lg bg-perlu-cek-bg px-3 py-2 font-semibold text-perlu-cek wrap-anywhere">
          <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
          <span><span className="sr-only">Perlu dicek. </span>{angkaTertinggal}</span>
        </p>
      )}
      {sasaranBatal && asal.sasaran && (
        <p role="note" className="mb-4 flex items-start gap-2 rounded-lg bg-gagal-bg px-3 py-2 font-semibold text-gagal wrap-anywhere">
          <Ban aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
          <span>Pesanan {namaUntukKalimat(asal.sasaran.namaTampil) ?? "terkait"} sudah dibatalkan. Kartu ini tidak bisa disetujui. Tolak bila sudah tidak diperlukan.</span>
        </p>
      )}
      <div className="grid items-start gap-4 min-[1320px]:grid-cols-[minmax(0,1fr)_minmax(11.5rem,.4fr)]">
        <div className="min-w-0 rounded-2xl bg-card p-5 md:p-0">
          <KutipanDraf draf={asal} />
          {(asal.sasaran || asal.teksTanya?.trim()) && (
            <div className="mb-4 flex flex-wrap gap-2">
              {asal.sasaran && (
                <Button asChild variant="secondary" className="h-touch md:h-9">
                  <Link href={`/pesanan/${asal.sasaran.id}`}>Buka pesanan terkait</Link>
                </Button>
              )}
              <SalinTeksTanya teksTanya={asal.teksTanya} />
            </div>
          )}
          {ringkasan && (
            <>
              <dl className="divide-y text-sm">
                {ringkasan.baris.map(({ label, lama, baru }, indeks) => (
                  <div key={`${label}-${indeks}`} className="grid min-w-0 gap-1 py-2 wrap-anywhere sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:gap-4">
                    <dt className="font-semibold">{label}</dt>
                    <dd>{lama === baru
                      ? <>{lama} <span className="text-muted-foreground">(tidak berubah)</span></>
                      : <><span>{lama}</span>{" "}<span aria-hidden="true">→</span><span className="sr-only">menjadi</span>{" "}<strong>{baru}</strong></>}
                    </dd>
                  </div>
                ))}
              </dl>
              {ringkasan.catatanBayar && <p className="mt-2 text-sm wrap-anywhere">{ringkasan.catatanBayar}</p>}
              <Button type="button" variant="secondary" className="my-4 h-touch md:h-9" aria-expanded={suntingUsulan}
                aria-controls="isian-keputusan" onClick={() => setSuntingUsulan(!suntingUsulan)}>
                {suntingUsulan ? "Tutup isian" : "Ubah usulan"}
              </Button>
            </>
          )}
          <fieldset id="isian-keputusan" disabled={memuat} hidden={Boolean(ringkasan && !suntingUsulan)}
            className={cn("grid min-w-0 grid-cols-2 gap-x-3 gap-y-5 md:gap-x-4", ringkasan && !suntingUsulan && "hidden")}>
            <legend className="sr-only">Kolom pesanan</legend>
            {!ringkasan && <Kolom id="nama-cek" label="Nama pelanggan" ragu={raguNama} bukti={ubah.namaPelanggan === undefined ? data.pelanggan.bukti : null} className="order-1 col-span-2 md:col-span-1">
              <Input id="nama-cek" className={cn(kelasIsian, raguNama && kelasRagu)} value={nama}
                aria-describedby={raguNama ? "nama-cek-ragu" : undefined}
                onChange={(event) => kolomDiubah({ namaPelanggan: event.target.value })} />
              {(saranPelanggan || pilihanPelanggan) && (
                <div role="group" aria-labelledby="pilihan-pelanggan-cek" className="grid gap-2">
                  <p id="pilihan-pelanggan-cek" className="text-caption wrap-anywhere">
                    {saranPelanggan ?? (pilihanPelanggan === "baru" ? "Dicatat sebagai pelanggan baru." : "Dicatat sebagai pelanggan yang sama.")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" variant={pilihanPelanggan === "sama" ? "default" : "secondary"} aria-pressed={pilihanPelanggan === "sama"}
                      className="h-touch md:h-9" onClick={() => kolomDiubah({ pelangganPilihan: "sama" })}>Pelanggan yang sama</Button>
                    <Button type="button" variant={pilihanPelanggan === "baru" ? "default" : "secondary"} aria-pressed={pilihanPelanggan === "baru"}
                      className="h-touch md:h-9" onClick={() => kolomDiubah({ pelangganPilihan: "baru" })}>Pelanggan baru</Button>
                  </div>
                  {pilihanPelanggan === "baru" && (
                    <p className="text-caption text-muted-foreground">Tambahkan pembeda pada nama di atas agar mudah dibedakan.</p>
                  )}
                </div>
              )}
            </Kolom>}
            {items.map((item, indeks) => {
              const pilihan = menu.find(({ id }) => id === item.menuItemId);
              const raguMenu = !itemDiubah ? raguPada(asal, "item") ?? raguPada(asal, "item." + indeks + ".menu")
                ?? raguPada(asal, KOLOM_MENU_LAIN + "." + indeks) : undefined;
              const lain = item.menuItemId === MENU_LAIN;
              const ubahBaris = (isi: Partial<IsianItem>) => itemBerubah(items.map((baris) => baris.id === item.id ? { ...baris, ...isi } : baris));
              const raguJumlah = !itemDiubah ? raguPada(asal, "item." + indeks + ".jumlah") : undefined;
              const namaMenu = "menu-cek-" + item.id;
              const idJumlah = "jumlah-cek-" + item.id;
              return (
                <div className="contents" key={item.id}>
                  <Kolom id={namaMenu} label={indeks ? "Menu " + (indeks + 1) : "Menu"} ragu={raguMenu} className="order-2">
                    <Select value={item.menuItemId} onValueChange={(menuItemId) => itemBerubah(items.map((baris) => baris.id === item.id ? { ...baris, menuItemId } : baris))}>
                      <SelectTrigger id={namaMenu} className={cn(kelasIsian, "data-[size=default]:h-touch md:data-[size=default]:h-10", raguMenu && kelasRagu)}
                        aria-describedby={raguMenu ? namaMenu + "-ragu" : undefined}><SelectValue placeholder="Pilih menu" /></SelectTrigger>
                      <SelectContent>
                        {menu.map(({ id, nama, aktif }) => (
                          <SelectItem value={id} key={id} className="min-h-touch md:min-h-9">
                            {nama}{aktif ? "" : " (nonaktif)"}
                          </SelectItem>
                        ))}
                        {asal.jenis === "pesanan_baru" && <SelectItem value={MENU_LAIN} className="min-h-touch md:min-h-9">Menu lain (di luar daftar)</SelectItem>}
                      </SelectContent>
                    </Select>
                    {lain && (
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem]">
                        <div className="grid min-w-0 gap-1">
                          <Label htmlFor={namaMenu + "-nama"}>Nama menu</Label>
                          <Input id={namaMenu + "-nama"} className={kelasIsian} maxLength={MAKS_NAMA_MENU_LAIN} value={item.namaLain ?? ""}
                            placeholder="Misalnya Nasi Liwet" onChange={(event) => ubahBaris({ namaLain: event.target.value })} />
                        </div>
                        <div className="grid min-w-0 gap-1">
                          <Label htmlFor={namaMenu + "-harga"}>Harga per satuan</Label>
                          <Input id={namaMenu + "-harga"} className={kelasIsian} inputMode="numeric" value={item.hargaLain ?? ""}
                            aria-describedby={namaMenu + "-harga-petunjuk"}
                            onChange={(event) => ubahBaris({ hargaLain: event.target.value.replace(/\D/g, "") })} />
                          <p id={namaMenu + "-harga-petunjuk"} className="text-caption text-muted-foreground">Minimal Rp1.000.</p>
                        </div>
                      </div>
                    )}
                  </Kolom>
                  <Kolom id={idJumlah} label="Jumlah" ragu={raguJumlah} className={cn("order-2", indeks === 0 && "md:order-3")}>
                    <div className="relative">
                      <Input id={idJumlah} className={cn(kelasIsian, "pr-14", raguJumlah && kelasRagu)} inputMode="numeric" value={item.jumlah}
                        aria-describedby={raguJumlah ? idJumlah + "-ragu" : undefined}
                        onChange={(event) => itemBerubah(items.map((baris) => baris.id === item.id ? { ...baris, jumlah: event.target.value.replace(/\D/g, "") } : baris))} />
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-caption text-muted-foreground">{pilihan?.satuan ?? "box"}</span>
                    </div>
                    {!itemDiubah && <KutipanIsian bukti={data.item[item.id]?.bukti} />}
                    {pilihan && (
                      <p className="text-caption">Harga satuan {formatUang(hargaSatuan(item.id, pilihan) ?? pilihan.harga)}</p>
                    )}
                    {items.length > 1 && (
                      <Button variant="ghost" type="button" className="h-touch justify-self-start px-1 text-gagal md:h-9"
                        onClick={() => itemBerubah(items.filter(({ id }) => id !== item.id))}>
                        <X aria-hidden="true" /> {ringkasan ? "Hapus usulan menu" : "Hapus menu"}
                      </Button>
                    )}
                  </Kolom>
                </div>
              );
            })}
            <Kolom id="tanggal-cek" label="Tanggal kirim" ragu={raguTanggal} className="order-3 col-span-2 md:col-span-1">
              <DatePicker id="tanggal-cek" label="Tanggal kirim" value={tanggal} min={HARIAN_MEMAKAI_CONTOH ? tanggalDemo : tanggalAcuanPesanan()} onChange={(tanggalKirim) => kolomDiubah({ tanggalKirim })}
                petunjuk={raguTanggal ? "tanggal-cek-ragu" : undefined} className={cn(kelasIsian, raguTanggal && kelasRagu)}>{tanggal ? formatTanggal(tanggal) : "Pilih tanggal"}</DatePicker>
            </Kolom>
            <Kolom id="jam-cek" label="Jam kirim" ragu={raguJam} className="order-5">
              <PilihanJam id="jam-cek" jam={jam} saran={saran.jamKirim} bagianAwal={data.kirim.bagian_hari}
                ragu={Boolean(raguJam)} petunjuk={jamPetunjuk} onChange={(jamKirim) => kolomDiubah({ jamKirim })} />
            </Kolom>
            <Kolom id="cara-cek" label="Cara" ragu={raguCara} className="order-5">
              <Select value={cara ?? ""} onValueChange={(value) => {
                const hasil = CaraKirimSchema.safeParse(value);
                if (hasil.success) kolomDiubah({ cara: hasil.data });
              }}>
                <SelectTrigger id="cara-cek" className={cn(kelasIsian, "data-[size=default]:h-touch md:data-[size=default]:h-10", raguCara && kelasRagu)}
                  aria-describedby={raguCara ? "cara-cek-ragu" : undefined}><SelectValue placeholder="Pilih cara" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="diantar" className="min-h-touch md:min-h-9">Kirim</SelectItem>
                  <SelectItem value="diambil" className="min-h-touch md:min-h-9">Ambil sendiri</SelectItem>
                </SelectContent>
              </Select>
            </Kolom>
            {cara === "diantar" && (
              <Kolom id="alamat-cek" label="Alamat kirim" ragu={raguAlamat} className="order-6 col-span-2">
                <Input id="alamat-cek" className={cn(kelasIsian, raguAlamat && kelasRagu)} placeholder="Isi alamat kirim" value={alamat}
                  aria-describedby={raguAlamat ? "alamat-cek-ragu" : undefined}
                  onChange={(event) => kolomDiubah({ alamat: event.target.value })} />
              </Kolom>
            )}
            {!kirimDiubah && <KutipanIsian bukti={data.kirim.bukti} className="order-6 col-span-2 -mt-3" />}
            <Kolom id="bayar-cek" label={ringkasan ? "Usulan pembayaran" : "Pembayaran"} ragu={raguBayar} bukti={bayarDiubah ? null : data.bayar.bukti} className="order-7 col-span-2 md:col-span-1">
              <PilihanBayar id="bayar-cek" bayar={statusBayar} nominal={nominal}
                total={ringkasan && data.bayar.tambahan ? Math.max(total - dibayar, 0) : total} bolehSamaTotal={Boolean(ringkasan)} ragu={Boolean(raguBayar)}
                tanpaStatus={ringkasan ? "Tidak berubah" : undefined} petunjuk={bayarPetunjuk}
                onChange={(statusBayar, nominal) => kolomDiubah({ statusBayar, nominal })} />
            </Kolom>
            {!ringkasan && statusBayar === "dp" && nominal !== null && (
              <div className="order-7 col-span-2 self-center md:col-span-1">
                <p className="font-semibold">Jumlah DP</p>
                <p>{formatUang(nominal)} · sisa {formatUang(total - nominal)}</p>
              </div>
            )}
            <div className="order-8 col-span-2">
              <Button type="button" variant="ghost" className="h-touch text-primary md:h-9"
                onClick={() => itemBerubah([...items, { id: Math.max(-1, ...items.map(({ id }) => id)) + 1, menuItemId: "", jumlah: "" }])}>
                <Plus aria-hidden="true" /> Tambah menu
              </Button>
            </div>
          </fieldset>
          {galat && <p role="alert" className="mt-4 rounded-lg bg-gagal-bg px-3 py-2 text-gagal">{galat}</p>}
          {adaPerubahan && (
            <Button type="button" variant="secondary" disabled={memuat || (itemDiubah && !itemsValid) || !dpValid || !namaValid}
              className="mt-4 h-touch md:h-9" onClick={() => void kerjakan(async () => { await simpan(); toast.success("Perubahan pesanan disimpan"); })}>
              Simpan perubahan
            </Button>
          )}
        </div>
        {(!angkaTertinggal || cekTampil.length > 0) && <PemeriksaanDraf pemeriksaan={cekTampil} />}
      </div>
      <div className="fixed inset-x-0 bottom-(--bottom-bar-height) z-30 flex items-center gap-3 border-t bg-card px-5 py-3 md:static md:mt-5 md:px-0">
        <KonfirmasiTolak nama={namaKalimat} sibuk={memuat} onTolak={putuskan} />
        <div className="flex min-w-0 flex-1 flex-col items-stretch gap-1 md:flex-row md:items-center md:justify-end md:gap-3">
          {pesanTerkunci || pesan.length > 0 ? <p id="pesan-setujui" className={cn("text-caption", pesanTerkunci ? "text-perlu-cek" : "hidden text-muted-foreground md:block")}>
            {pesanTerkunci || pesan.length + " kolom belum dicek."}
          </p> : null}
          <Button type="button" id="setujui-draf" disabled={memuat || Boolean(pesanTerkunci)} onClick={mintaPersetujuan}
            aria-describedby={pesanTerkunci || pesan.length > 0 ? "pesan-setujui" : undefined} className="h-touch md:h-9">
            <Check aria-hidden="true" /> Setujui
          </Button>
        </div>
      </div>
      <KonfirmasiSetujui pesan={konfirmasi.pesan} deskripsi={deskripsi} judul={konfirmasi.menuDiperbarui ? "Setujui kartu terbaru?" : undefined}
        open={konfirmasi.buka} onOpenChange={(buka) => setKonfirmasi((sebelum) => ({ ...sebelum, buka }))}
        onSetujui={() => void putuskan(undefined, konfirmasi.angkaDiperiksa, konfirmasi.versiMenu)} />
    </article>
  );
}
