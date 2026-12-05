import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Penjualan" };

export default function Page() {
  return <UpcomingPage title="Penjualan" description="Rekap penjualan belum tersedia." />;
}
