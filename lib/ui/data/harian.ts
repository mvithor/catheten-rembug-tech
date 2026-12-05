import {
  DaftarDrafSchema, DaftarMenuSchema, DaftarPesananSchema, DrafSchema, DrafDisetujuiSchema, DrafDitolakSchema,
  HariIniSchema, RingkasSchema, UbahDrafSchema,
  type DaftarDraf, type Draf, type DrafDisetujui, type DrafDitolak, type HariIni,
  type Menu, type PesananRingkas, type Ringkas, type TolakDraf, type UbahDraf,
} from "@/lib/kontrak";
import { satuanKapasitas } from "@/lib/periksa/kapasitas";
import { syaratSetujui } from "@/lib/periksa/setujui";
import drafJson from "@/mock/draf.json";
import hariJson from "@/mock/hari-ini.json";
import menuJson from "@/mock/menu.json";
import pesananJson from "@/mock/pesanan.json";
import { apiWeb, ApiWebError } from "../api";
import { formatJam, formatTanggal, formatUang } from "../format";
import { namaTampilDraf } from "./nama-draf";

const hariAwal = HariIniSchema.parse(hariJson);
const antrean = DaftarDrafSchema.parse(drafJson).draf;
const jadwal = DaftarPesananSchema.parse(pesananJson).baris;
const menu = DaftarMenuSchema.parse(menuJson).baris;
// Sama dengan profil akun demo (db/demo/data-demo.ts).
const KAPASITAS_CONTOH = 200;
const perubahan = [...hariAwal.perubahan];
const keputusan = new Map<string, { orderId?: string; alasan?: string; berlakuSampai?: number; kejadian?: HariIni["perubahan"][number] }>();
const pelangganDraf = (draf: Draf) => namaTampilDraf(draf);
const pendengar = new Set<() => void>();

export const tanggalDemo = hariAwal.tanggal;
export const HARIAN_MEMAKAI_CONTOH = process.env.NEXT_PUBLIC_HARIAN_CONTOH === "1";
export const labelSumber = { chat: "Chat", suara: "Voice note", foto: "Foto nota", web: "Web" } as const;

export function langgananHarian(callback: () => void) {
  pendengar.add(callback);
  return () => { pendengar.delete(callback); };
}

export function kabariPerubahan() {
  for (const callback of pendengar) callback();
}

export function geserTanggal(tanggal: string, jumlahHari: number) {
  const hari = new Date(tanggal + "T00:00:00Z");
  hari.setUTCDate(hari.getUTCDate() + jumlahHari);
  return hari.toISOString().slice(0, 10);
}

export async function ambilRingkas(signal?: AbortSignal): Promise<Ringkas> {
  if (!HARIAN_MEMAKAI_CONTOH) return RingkasSchema.parse(await apiWeb("ringkas", { signal }));
  signal?.throwIfAborted();
  return { menunggu: antrean.filter((draf) => draf.status === "menunggu").length };
}

export async function ambilDraf(signal?: AbortSignal): Promise<DaftarDraf> {
  if (!HARIAN_MEMAKAI_CONTOH) return DaftarDrafSchema.parse(await apiWeb("draf", { signal }));
  signal?.throwIfAborted();
  return { draf: structuredClone(antrean) };
}

export async function ambilMenuCek(signal?: AbortSignal): Promise<Menu[]> {
  signal?.throwIfAborted();
  const pilihan = HARIAN_MEMAKAI_CONTOH
    ? structuredClone(menu)
    : DaftarMenuSchema.parse(await apiWeb("menu", { signal })).baris;
  return pilihan;
}

export function kekuranganDraf(draf: Draf) {
  return syaratSetujui(draf.jenis, draf.data, draf.sasaran?.id ?? null).kurang;
}

function cariDraf(id: string) {
  const draf = antrean.find((baris) => baris.id === id);
  if (!draf) throw new ApiWebError("Pesanan yang perlu dicek tidak ditemukan.", 404);
  return draf;
}

function pastikanMenunggu(draf: Draf) {
  if (draf.status !== "menunggu") throw new ApiWebError("Pesanan ini sudah diputuskan.", 409);
}

function pastikanModeContoh() {
  if (!HARIAN_MEMAKAI_CONTOH) throw new ApiWebError("Aksi ini belum tersedia.", 503);
}

function cekNominal(status: PesananRingkas["statusBayar"] | null, nominal: number | null, nilai: number) {
  if (status === "dp" && (!nominal || nominal >= nilai)) {
    throw new ApiWebError("Jumlah DP harus lebih dari nol dan kurang dari total pesanan.", 400);
  }
}

export async function ubahDraf(id: string, perubahan: UbahDraf): Promise<Draf> {
  const hasil = UbahDrafSchema.safeParse(perubahan);
  if (!hasil.success) throw new ApiWebError("Periksa kembali isian pesanan.", 400);
  const isi = hasil.data;
  if (!HARIAN_MEMAKAI_CONTOH) {
    const respons = DrafSchema.safeParse(await apiWeb(`draf/${encodeURIComponent(id)}`, { metode: "PATCH", isi }));
    if (!respons.success) throw new Error("Balasan perubahan pesanan tidak bisa dibaca.");
    kabariPerubahan();
    return respons.data;
  }

  const asal = cariDraf(id);
  pastikanMenunggu(asal);
  const draf = structuredClone(asal);
  const diperiksa = new Set<string>();
  const { pelanggan, kirim, bayar } = draf.data;

  if (isi.namaPelanggan !== undefined) {
    pelanggan.nama = isi.namaPelanggan;
    diperiksa.add("pelanggan.nama");
  }
  if (isi.item !== undefined) {
    draf.data.item = isi.item.map(({ menuItemId, jumlah }, indeks) => {
      const pilihan = menu.find(({ id, aktif }) => aktif && id === menuItemId);
      if (!pilihan) throw new ApiWebError("Pilih menu yang masih aktif.", 400);
      const asal = draf.data.item[indeks];
      return { menu: pilihan.nama, teks: asal?.teks ?? null, jumlah, selisih: null, bukti: asal?.bukti ?? null };
    });
    if (isi.item.length) diperiksa.add("item");
  }
  if (isi.tanggalKirim !== undefined) {
    kirim.tanggal = isi.tanggalKirim;
    diperiksa.add("kirim.tanggal");
  }
  if (isi.jamKirim !== undefined) {
    kirim.jam = isi.jamKirim;
    if (isi.jamKirim) diperiksa.add("kirim.jam");
  }
  if (isi.cara !== undefined) {
    kirim.cara = isi.cara;
    if (isi.cara) diperiksa.add("kirim.cara");
  }
  if (isi.alamat !== undefined) kirim.alamat = isi.alamat?.trim() || null;
  if (kirim.cara === "diambil" || kirim.alamat) diperiksa.add("kirim.alamat");
  if (isi.statusBayar !== undefined) {
    bayar.status = isi.statusBayar;
    if (isi.statusBayar) diperiksa.add("bayar.status");
  }
  if (isi.nominal !== undefined) {
    bayar.nominal = isi.nominal;
    if (isi.nominal !== null) diperiksa.add("bayar.nominal");
  }
  if (isi.orderId !== undefined) {
    draf.sasaran = jadwal.find(({ id }) => id === isi.orderId) ?? null;
    if (draf.sasaran) diperiksa.add("sasaran");
  }

  const total = itemPesanan(draf).reduce((nilai, item) => nilai + item.jumlah * item.hargaSatuan, 0);
  if (isi.statusBayar !== undefined || isi.nominal !== undefined || isi.item !== undefined) {
    cekNominal(bayar.status, bayar.nominal, total);
  }

  const masihRagu = ({ kolom }: { kolom: string }) => !diperiksa.has(kolom) && !(diperiksa.has("item") && /^item\W/.test(kolom));
  draf.pemeriksaan = draf.pemeriksaan.filter((cek) => cek.lulus || masihRagu(cek));
  draf.data.ragu = draf.data.ragu.filter(masihRagu);
  antrean[antrean.indexOf(asal)] = draf;
  kabariPerubahan();
  return structuredClone(draf);
}

function itemPesanan(draf: Draf): PesananRingkas["item"] {
  return draf.data.item.flatMap((item) => {
    if (!item.jumlah || item.jumlah < 0) return [];
    const pilihan = menu.find(({ nama }) => nama === item.menu);
    return [{
      namaMenu: pilihan?.nama ?? item.menu ?? item.teks ?? "Menu",
      jumlah: item.jumlah,
      hargaSatuan: pilihan?.harga ?? 0,
    }];
  });
}

function pesananDariDraf(draf: Draf, id: string, tanggalKirim: string): PesananRingkas {
  const { kirim, bayar } = draf.data;
  const item = itemPesanan(draf);
  const total = item.reduce((nilai, baris) => nilai + baris.hargaSatuan * baris.jumlah, 0);
  cekNominal(bayar.status, bayar.nominal, total);
  const dibayar = bayar.status === "lunas" ? total : bayar.status === "dp" ? bayar.nominal ?? 0 : 0;
  return {
    id, namaTampil: pelangganDraf(draf), tanggalKirim,
    jamKirim: kirim.jam ?? draf.saran.jamKirim ?? null,
    cara: kirim.cara, alamat: kirim.cara === "diambil" ? null : kirim.alamat,
    status: "aktif", sumber: draf.sumber, item,
    totalBox: item.reduce((jumlah, baris) => jumlah + baris.jumlah, 0),
    total, dibayar, sisa: total - dibayar, statusBayar: bayar.status ?? "belum_bayar",
  };
}

export async function setujuiDraf(id: string, angkaDiperiksa?: string, versiMenu?: string): Promise<DrafDisetujui> {
  if (!HARIAN_MEMAKAI_CONTOH) {
    const hasil = DrafDisetujuiSchema.parse(await apiWeb(`draf/${encodeURIComponent(id)}/setujui`, {
      metode: "POST", isi: angkaDiperiksa || versiMenu ? { angkaDiperiksa, versiMenu } : undefined,
    }));
    kabariPerubahan();
    return hasil;
  }
  const draf = cariDraf(id);
  const tersimpan = keputusan.get(id)?.orderId;
  if (tersimpan) return { orderId: tersimpan };
  pastikanMenunggu(draf);
  if (kekuranganDraf(draf).length) throw new ApiWebError("Lengkapi syarat pesanan sebelum menyetujui.", 409);
  const tanggal = draf.data.kirim.tanggal;
  if (draf.jenis !== "pesanan_baru" || !tanggal) {
    throw new ApiWebError("Aksi ini belum tersedia untuk data contoh.", 409);
  }
  const orderId = crypto.randomUUID();
  jadwal.push(pesananDariDraf(draf, orderId, tanggal));
  const kejadian = { keterangan: "Pesanan " + pelangganDraf(draf) + " disetujui.", waktu: new Date().toISOString() };
  keputusan.set(id, { orderId, berlakuSampai: Date.now() + 5_000, kejadian });
  draf.status = "disetujui";
  perubahan.unshift(kejadian);
  kabariPerubahan();
  return { orderId };
}

export async function urungkanPersetujuan(id: string) {
  pastikanModeContoh();
  const hasil = keputusan.get(id);
  if (!hasil?.orderId || !hasil.berlakuSampai || Date.now() > hasil.berlakuSampai) {
    throw new ApiWebError("Persetujuan sudah lewat batas waktu untuk diurungkan.", 409);
  }
  const draf = cariDraf(id);
  const indeks = jadwal.findIndex(({ id }) => id === hasil.orderId);
  if (indeks >= 0) jadwal.splice(indeks, 1);
  if (hasil.kejadian) {
    const posisi = perubahan.indexOf(hasil.kejadian);
    if (posisi >= 0) perubahan.splice(posisi, 1);
  }
  draf.status = "menunggu";
  keputusan.delete(id);
  kabariPerubahan();
}

export async function tolakDraf(id: string, { alasan }: TolakDraf): Promise<DrafDitolak> {
  if (!HARIAN_MEMAKAI_CONTOH) {
    const hasil = DrafDitolakSchema.parse(await apiWeb(`draf/${encodeURIComponent(id)}/tolak`, { metode: "POST", isi: { alasan } }));
    kabariPerubahan();
    return hasil;
  }
  const draf = cariDraf(id);
  if (draf.status === "ditolak") return { ok: true };
  pastikanMenunggu(draf);
  draf.status = "ditolak";
  keputusan.set(id, { alasan });
  kabariPerubahan();
  return { ok: true };
}

function jadwalTanggal(tanggal: string) {
  return jadwal.filter((baris) => baris.tanggalKirim === tanggal && baris.status !== "batal")
    .sort((a, b) => (a.jamKirim ?? "99").localeCompare(b.jamKirim ?? "99"));
}

export async function ambilHariIni(tanggal?: string, signal?: AbortSignal): Promise<HariIni> {
  if (!HARIAN_MEMAKAI_CONTOH) {
    const jalur = tanggal ? "hari-ini?" + new URLSearchParams({ tanggal }) : "hari-ini";
    const data = HariIniSchema.parse(await apiWeb(jalur, { signal }));
    return { ...data, daftarMasak: [...data.daftarMasak].sort((a, b) => b.jumlah - a.jumlah) };
  }
  tanggal ??= tanggalDemo;
  signal?.throwIfAborted();
  const daftar = jadwalTanggal(tanggal);
  const menunggu = antrean.filter((draf) => draf.status === "menunggu");
  const perluTindakan: HariIni["perluTindakan"] = menunggu.map((draf) => {
    const asli = hariAwal.perluTindakan.find(({ draftId }) => draftId === draf.id);
    const ragu = draf.pemeriksaan.filter((cek) => !cek.lulus).map((cek) => cek.pesan).join(" ");
    return { jenis: "cek", judul: asli?.judul ?? "Cek pesanan " + pelangganDraf(draf), keterangan: ragu, draftId: draf.id };
  });
  for (const pesanan of daftar.filter(({ sisa }) => sisa > 0)) {
    const pengiriman = pesanan.cara === "diantar" ? "Kirim" : "Ambil sendiri";
    perluTindakan.push({
      jenis: "tagih", judul: "Tagih " + pesanan.namaTampil + ", " + formatUang(pesanan.sisa),
      keterangan: [pengiriman, pesanan.jamKirim ? formatJam(pesanan.jamKirim) : null, pesanan.dibayar ? "· " + formatUang(pesanan.dibayar) + " sudah masuk" : "· belum bayar"].filter(Boolean).join(" "),
      orderId: pesanan.id,
    });
  }
  const besok = jadwalTanggal(geserTanggal(tanggal, 1));
  if (besok.length) {
    const totalBox = besok.reduce((jumlah, baris) => jumlah + baris.totalBox, 0);
    const pertama = besok[0];
    perluTindakan.push({
      jenis: "besok", judul: "Besok " + totalBox + " box, " + besok.length + " pesanan",
      keterangan: "Pesanan pertama untuk " + pertama.namaTampil + (pertama.jamKirim ? " pukul " + formatJam(pertama.jamKirim) : "") + ".",
    });
  }
  const masak = new Map<string, number>();
  const pembayaran = { nilai: 0, masuk: 0, belum: 0 };
  for (const baris of daftar) {
    pembayaran.nilai += baris.total;
    pembayaran.masuk += baris.dibayar;
    pembayaran.belum += baris.sisa;
    for (const { namaMenu, jumlah } of baris.item) masak.set(namaMenu, (masak.get(namaMenu) ?? 0) + jumlah);
  }
  const tanggalPita = new Set([...hariAwal.pita.map((hari) => hari.tanggal), tanggal]);
  const pita = [...tanggalPita].sort().map((tanggal) => ({
    tanggal,
    totalBox: jadwalTanggal(tanggal).reduce((jumlah, baris) => jumlah + baris.totalBox, 0),
    menunggu: menunggu.filter(({ data }) => data.kirim.tanggal === tanggal).length,
  }));
  // Sama dengan akun demo: kapasitas 200, label "box/porsi" bila ada menu bersatuan selain box hari itu.
  const satuanMenu = (nama: string) => menu.find((satu) => satu.nama === nama)?.satuan ?? "box";
  const satuanLain = daftar.some((baris) => baris.item.some(({ namaMenu }) => satuanMenu(namaMenu) !== "box"));
  return structuredClone({
    tanggal, pita, perluTindakan, jadwal: daftar, pembayaran, perubahan,
    daftarMasak: [...masak].map(([namaMenu, jumlah]) => ({ namaMenu, jumlah })).sort((a, b) => b.jumlah - a.jumlah),
    kapasitasBoxHarian: KAPASITAS_CONTOH,
    kapasitasSatuan: satuanKapasitas(satuanLain),
  });
}

export function ambilTeksTagihan(pesanan: PesananRingkas) {
  if (!pesanan.sisa) throw new ApiWebError("Sisa pembayaran tidak ditemukan.", 404);
  return "Halo " + pesanan.namaTampil + ", sisa pembayaran pesanan untuk " +
    formatTanggal(pesanan.tanggalKirim) + " sebesar " + formatUang(pesanan.sisa) + ". Terima kasih.";
}
