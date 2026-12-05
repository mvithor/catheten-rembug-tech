import type { Metadata } from "next";
import { HariIniScreen } from "@/components/hari-ini/hari-ini-screen";

export const metadata: Metadata = { title: "Hari ini" };

export default function Page() {
  return <HariIniScreen />;
}
