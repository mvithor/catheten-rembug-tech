import type { Metadata } from "next";
import { PelangganView } from "@/components/pelanggan/pelanggan-view";

export const metadata: Metadata = { title: "Pelanggan" };

export default function Page() {
  return <PelangganView />;
}
