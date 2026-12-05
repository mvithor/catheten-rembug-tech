import type { Menu, SatuanMenu, SimpanMenu } from "@/lib/kontrak";

export type IsianMenu = {
  nama: string;
  harga: string;
  satuan: SatuanMenu;
  alias: string[];
  /** Sebutan yang diketik tetapi belum ditambahkan. */
  sebutanBaru: string;
  isi: string;
  aktif: boolean;
};

export type GalatIsianMenu = { nama?: string; harga?: string };

export function isianAwalMenu(menu?: Menu): IsianMenu {
  return {
    nama: menu?.nama ?? "",
    harga: menu ? String(menu.harga) : "",
    satuan: menu?.satuan ?? "box",
    alias: menu?.alias ?? [],
    sebutanBaru: "",
    isi: menu?.isi ?? "",
    aktif: menu?.aktif ?? true,
  };
}

export function tambahSebutan(daftar: string[], teks: string): string[] {
  const hasil = [...daftar];
  for (const potongan of teks.split(",")) {
    const sebutan = potongan.trim();
    if (sebutan && !hasil.some((ada) => ada.toLowerCase() === sebutan.toLowerCase())) hasil.push(sebutan);
  }
  return hasil;
}

export function bacaIsianMenu(isian: IsianMenu): { data: SimpanMenu } | { galat: GalatIsianMenu } {
  const nama = isian.nama.trim();
  const harga = isian.harga.replace(/[.\s]/g, "");
  const galat: GalatIsianMenu = {};
  if (!nama) galat.nama = "Nama menu wajib diisi";
  if (!harga) galat.harga = "Harga wajib diisi";
  else if (!/^\d+$/.test(harga)) galat.harga = "Isi harga dengan angka bulat";
  if (galat.nama || galat.harga) return { galat };

  return {
    data: {
      nama,
      harga: Number(harga),
      satuan: isian.satuan,
      alias: tambahSebutan(isian.alias, isian.sebutanBaru),
      isi: isian.isi.trim() || null,
      aktif: isian.aktif,
    },
  };
}
