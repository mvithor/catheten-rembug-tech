import type { Metadata } from "next";
import { RingkasanPenjualan } from "@/components/penjualan/ringkasan-penjualan";

export const metadata: Metadata = { title: "Penjualan" };
// Bulan berjalan dibaca saat diminta, bukan dibekukan saat build.
export const dynamic = "force-dynamic";

export default function Page() {
  return <RingkasanPenjualan />;
}
