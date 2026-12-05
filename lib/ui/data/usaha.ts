import type { ZodType } from "zod";
import {
  DaftarMenuSchema,
  DaftarPelangganSchema,
  MenuSchema,
  PelangganSchema,
  PengaturanSchema,
  type DaftarMenu,
  type DaftarPelanggan,
  type Menu,
  type Pelanggan,
  type Pengaturan,
  type QueryPelanggan,
  type SimpanMenu,
  type UbahPelanggan,
  type UbahPengaturan,
} from "@/lib/kontrak";
import { apiWeb, ApiWebError } from "../api";

export type FilterStatusPelanggan = "semua" | "belum_lunas";
export type KolomUrutPelanggan = "nama" | "nilai" | "belumLunas";
export type ArahUrut = "asc" | "desc";

type OpsiAmbil = {
  signal?: AbortSignal;
};

/** Balasan di luar kontrak menjadi kalimat biasa, bukan rincian zod di layar. */
export function bacaBalasan<T>(skema: ZodType<T>, muatan: unknown): T {
  const hasil = skema.safeParse(muatan);
  if (hasil.success) return hasil.data;
  throw new ApiWebError("Balasan server tidak bisa dibaca.", 502);
}

export async function ambilPelanggan(
  { cari }: QueryPelanggan = {},
  { signal }: OpsiAmbil = {},
): Promise<DaftarPelanggan> {
  const jalur = cari ? `pelanggan?${new URLSearchParams({ cari })}` : "pelanggan";
  return bacaBalasan(DaftarPelangganSchema, await apiWeb(jalur, { signal }));
}

export async function ubahPelanggan(id: string, isi: UbahPelanggan): Promise<Pelanggan> {
  const jalur = `pelanggan/${encodeURIComponent(id)}`;
  return bacaBalasan(PelangganSchema, await apiWeb(jalur, { metode: "PATCH", isi }));
}

export async function ambilMenu({ signal }: OpsiAmbil = {}): Promise<DaftarMenu> {
  return bacaBalasan(DaftarMenuSchema, await apiWeb("menu", { signal }));
}

export async function tambahMenu(isi: SimpanMenu): Promise<Menu> {
  return bacaBalasan(MenuSchema, await apiWeb("menu", { metode: "POST", isi }));
}

export async function ubahMenu(id: string, isi: SimpanMenu): Promise<Menu> {
  return bacaBalasan(MenuSchema, await apiWeb(`menu/${encodeURIComponent(id)}`, { metode: "PATCH", isi }));
}

export async function ambilPengaturan({ signal }: OpsiAmbil = {}): Promise<Pengaturan> {
  return bacaBalasan(PengaturanSchema, await apiWeb("pengaturan", { signal }));
}

export async function ubahPengaturan(isi: UbahPengaturan): Promise<Pengaturan> {
  return bacaBalasan(PengaturanSchema, await apiWeb("pengaturan", { metode: "PATCH", isi }));
}

export function hitungRingkasanPelanggan(baris: readonly Pelanggan[]) {
  let belumLunas = 0;
  for (const item of baris) {
    if (item.belumLunas > 0) belumLunas += 1;
  }
  return { semua: baris.length, belumLunas };
}

export function olahPelanggan(
  baris: readonly Pelanggan[],
  {
    status,
    urut,
    arah,
  }: {
    status: FilterStatusPelanggan;
    urut: KolomUrutPelanggan;
    arah: ArahUrut;
  },
): Pelanggan[] {
  const tersaring = status === "belum_lunas"
    ? baris.filter((item) => item.belumLunas > 0)
    : [...baris];

  const faktor = arah === "asc" ? 1 : -1;
  return tersaring.sort((a, b) => {
    if (urut === "nama") {
      return a.nama.localeCompare(b.nama, "id") * faktor;
    }
    const selisih = (a[urut] - b[urut]) * faktor;
    if (selisih !== 0) return selisih;
    return a.nama.localeCompare(b.nama, "id");
  });
}

export function paginasiPelanggan(
  baris: readonly Pelanggan[],
  halamanDiminta: number,
  perHalaman: number,
) {
  const ukuran = perHalaman > 0 ? perHalaman : 10;
  const total = baris.length;
  const totalHalaman = Math.max(1, Math.ceil(total / ukuran));
  const halaman = Math.min(Math.max(1, halamanDiminta), totalHalaman);
  const indeksAwal = (halaman - 1) * ukuran;
  const potong = baris.slice(indeksAwal, indeksAwal + ukuran);

  return {
    baris: potong,
    halaman,
    totalHalaman,
    total,
    mulai: total === 0 ? 0 : indeksAwal + 1,
    selesai: indeksAwal + potong.length,
  };
}
