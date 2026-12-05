import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Hari ini" };

export default function Page() {
  return <UpcomingPage title="Hari ini" description="Jadwal kirim dan daftar masak belum tersedia." />;
}
