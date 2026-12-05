import type { Metadata } from "next";
import { UpcomingPage } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Menu dan harga" };

export default function Page() {
  return <UpcomingPage title="Menu dan harga" description="Daftar menu dan harga belum tersedia." />;
}
