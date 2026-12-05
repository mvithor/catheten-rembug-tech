import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Pesanan" };

export default function Page() {
  return <UpcomingPage title="Pesanan" description="Daftar pesanan belum tersedia." />;
}
