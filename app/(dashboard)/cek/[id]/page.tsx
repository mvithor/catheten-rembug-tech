import type { Metadata } from "next";
import { CekScreen } from "@/components/cek/cek-screen";

export const metadata: Metadata = { title: "Periksa pesanan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CekScreen id={id} />;
}
