import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Periksa pesanan" };

export default function Page() {
  return <UpcomingPage title="Periksa pesanan" description="Rincian pesanan untuk diperiksa belum tersedia." />;
}
