import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Pelanggan" };

export default function Page() {
  return <UpcomingPage title="Pelanggan" description="Daftar pelanggan belum tersedia." />;
}
