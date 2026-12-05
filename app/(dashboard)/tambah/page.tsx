import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Tambah pesanan" };

export default function Page() {
  return <UpcomingPage title="Tambah pesanan" description="Tambah pesanan lewat web belum tersedia." />;
}
