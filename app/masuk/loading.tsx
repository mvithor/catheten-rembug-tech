import { LoadingState } from "@/components/dashboard/states";
import { KerangkaMasuk } from "@/components/masuk/kerangka-masuk";

export default function Loading() {
  return (
    <KerangkaMasuk>
      <LoadingState message="Memuat halaman masuk…" className="mt-9 bg-muted" />
    </KerangkaMasuk>
  );
}
