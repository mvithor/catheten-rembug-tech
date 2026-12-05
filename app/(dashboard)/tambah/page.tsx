import type { Metadata } from "next";
import { TambahPesanan } from "@/components/tambah/tambah-pesanan";

export const metadata: Metadata = { title: "Tambah pesanan" };

export default function Page() {
  return <TambahPesanan />;
}
