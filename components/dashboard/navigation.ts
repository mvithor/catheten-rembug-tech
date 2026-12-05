import {
  ChartNoAxesColumn,
  ClipboardCheck,
  House,
  List,
  MessageCircle,
  Plus,
  SlidersHorizontal,
  Users,
  Utensils,
} from "lucide-react";

export const hariIni = { href: "/", label: "Hari ini", icon: House };
export const perluDicek = { href: "/cek", label: "Perlu dicek", icon: ClipboardCheck };
export const pesanan = { href: "/pesanan", label: "Pesanan", icon: List };
export const tambah = { href: "/tambah", label: "Tambah pesanan", icon: Plus };
export const penjualan = { href: "/penjualan", label: "Penjualan", icon: ChartNoAxesColumn };
export const pelanggan = { href: "/pelanggan", label: "Pelanggan", icon: Users };
export const menu = { href: "/menu", label: "Menu dan harga", icon: Utensils };
export const pengaturan = { href: "/pengaturan", label: "Pengaturan", icon: SlidersHorizontal };
export const sambunganWhatsApp = {
  href: "/pengaturan#sambungan-whatsapp",
  label: "Sambungan WhatsApp",
  icon: MessageCircle,
};

export const harian = [hariIni, perluDicek, pesanan];
export const usaha = [penjualan, pelanggan, menu];

// Profil dan jumlah pada contoh navigasi DESIGN.md, sampai ringkasan demo tersedia.
export const demo = { usaha: "Dapur Bu Sari", pemilik: "Bu Sari", inisial: "BS", menunggu: 2 };

export function halamanAktif(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

export function judulHalaman(pathname: string) {
  const halaman = [...harian, tambah, ...usaha, pengaturan].find(({ href }) =>
    halamanAktif(pathname, href),
  ) ?? hariIni;

  if (halaman === perluDicek && pathname !== halaman.href) {
    return { judul: "Periksa pesanan", induk: perluDicek };
  }

  if (halaman === pesanan && pathname !== halaman.href) {
    return { judul: "Detail pesanan", induk: pesanan };
  }

  return {
    judul: halaman.label,
    induk: harian.includes(halaman) ? null : hariIni,
  };
}
