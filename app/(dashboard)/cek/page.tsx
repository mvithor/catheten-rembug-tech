import type { Metadata } from "next";
import { CekScreen } from "@/components/cek/cek-screen";

export const metadata: Metadata = { title: "Perlu dicek" };

export default function Page() {
  return <CekScreen />;
}
