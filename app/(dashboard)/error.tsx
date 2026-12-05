"use client";

import { ErrorState } from "@/components/dashboard/states";

export default function Error({ retry }: { retry: () => void }) {
  return (
    <ErrorState
      message="Halaman belum bisa dibuka karena terjadi gangguan."
      onRetry={retry}
    />
  );
}
