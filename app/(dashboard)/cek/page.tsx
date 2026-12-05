import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Perlu dicek" };

export default function Page() {
  return <UpcomingPage title="Perlu dicek" description="Antrean pesanan untuk diperiksa belum tersedia." />;
}
