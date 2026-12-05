import { Ban, Check, CircleX, Contrast, PackageCheck, TriangleAlert } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";

const statuses = {
  menunggu: { label: "Perlu dicek", icon: TriangleAlert, colors: "bg-perlu-cek-bg text-perlu-cek" },
  disetujui: { label: "Disetujui", icon: Check, colors: "bg-lunas-bg text-lunas" },
  ditolak: { label: "Ditolak", icon: Ban, colors: "bg-ditolak-bg text-ditolak" },
  digantikan: { label: "Digantikan", icon: Ban, colors: "bg-ditolak-bg text-ditolak" },
  belum_bayar: { label: "Belum bayar", icon: CircleX, colors: "bg-gagal-bg text-gagal" },
  dp: { label: "DP", icon: Contrast, colors: "bg-dp-bg text-dp" },
  lunas: { label: "Lunas", icon: Check, colors: "bg-lunas-bg text-lunas" },
  // Abu netral: pesanan sudah diantar atau diambil, tidak menunggu tindakan selain pembayaran.
  selesai: { label: "Selesai", icon: PackageCheck, colors: "bg-ditolak-bg text-ditolak" },
};

export function StatusChip({ status }: { status: keyof typeof statuses }) {
  const { label, icon: Icon, colors } = statuses[status];
  return (
    <Badge className={cn("h-auto rounded-sm border-0 px-2 py-0.5 font-semibold md:text-caption", colors)}>
      <Icon aria-hidden="true" strokeWidth={1.75} />
      {label}
    </Badge>
  );
}
