import type { Metadata } from "next";
import { RingkasanPenjualan } from "@/components/penjualan/ringkasan-penjualan";

export const metadata: Metadata = { title: "Penjualan" };

export default function Page() {
  return <RingkasanPenjualan />;
}
