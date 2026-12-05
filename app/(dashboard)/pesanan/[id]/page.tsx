import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Detail pesanan" };

export default function Page() {
  return <UpcomingPage title="Detail pesanan" description="Rincian pesanan belum tersedia." />;
}
