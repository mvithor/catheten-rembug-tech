import {
  DaftarMenuSchema,
  DaftarPelangganSchema,
  PengaturanSchema,
  type DaftarMenu,
  type DaftarPelanggan,
  type Pelanggan,
  type Pengaturan,
  type QueryPelanggan,
} from "@/lib/kontrak";
import menuMock from "@/mock/menu.json";
import pelangganMock from "@/mock/pelanggan.json";
import pengaturanMock from "@/mock/pengaturan.json";

export type FilterStatusPelanggan = "semua" | "belum_lunas";
export type KolomUrutPelanggan = "nama" | "nilai" | "belumLunas";
export type ArahUrut = "asc" | "desc";

type OpsiAmbil = {
  signal?: AbortSignal;
};

// TODO(API): ganti pembacaan mock dengan apiWeb setelah rute /api/web tersedia.
export async function ambilPelanggan(
  query: QueryPelanggan = {},
  { signal }: OpsiAmbil = {},
): Promise<DaftarPelanggan> {
  signal?.throwIfAborted();
  const data = DaftarPelangganSchema.parse(pelangganMock);
  const kataKunci = query.cari?.trim().toLowerCase();
  if (!kataKunci) return data;

  return {
    baris: data.baris.filter((pelanggan) => {
      const cocokNama = pelanggan.nama.toLowerCase().includes(kataKunci);
      const cocokAlamat = pelanggan.alamat?.toLowerCase().includes(kataKunci) ?? false;
      const cocokTelepon = pelanggan.telepon?.toLowerCase().includes(kataKunci) ?? false;
      return cocokNama || cocokAlamat || cocokTelepon;
    }),
  };
}

export async function ambilMenu({ signal }: OpsiAmbil = {}): Promise<DaftarMenu> {
  signal?.throwIfAborted();
  return DaftarMenuSchema.parse(menuMock);
}

export async function ambilPengaturan({ signal }: OpsiAmbil = {}): Promise<Pengaturan> {
  signal?.throwIfAborted();
  return PengaturanSchema.parse(pengaturanMock);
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
