import type { Metadata } from "next";
import { DaftarPesanan } from "@/components/pesanan/daftar-pesanan";

export const metadata: Metadata = { title: "Pesanan" };

export default function Page() {
  return <DaftarPesanan />;
}
