import type { Metadata } from "next";
import { PengaturanView } from "@/components/pengaturan/pengaturan-view";

export const metadata: Metadata = { title: "Pengaturan" };

export default function Page() {
  return <PengaturanView />;
}
