"use client";

import { ErrorState } from "@/components/dashboard/states";
import { KerangkaMasuk } from "@/components/masuk/kerangka-masuk";

export default function Error({ retry }: { retry: () => void }) {
  return (
    <KerangkaMasuk>
      <div className="mt-9">
        <ErrorState message="Halaman masuk belum bisa dibuka karena terjadi gangguan." onRetry={retry} />
      </div>
    </KerangkaMasuk>
  );
}
