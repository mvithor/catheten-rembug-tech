import type { Metadata } from "next";
import { DetailPesanan } from "@/components/pesanan/detail-pesanan";

export const metadata: Metadata = { title: "Detail pesanan" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <DetailPesanan id={id} />;
}
