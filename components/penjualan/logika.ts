import { formatTanggal } from "@/lib/format";

/** "Des" dari "2026-12", dipotong dari format K6. */
export const namaBulan = (bulan: string) => formatTanggal(`${bulan}-01`).split(" ").at(-1)!;

/** "Des 2026". */
export const bulanTahun = (bulan: string) => `${namaBulan(bulan)} ${bulan.slice(0, 4)}`;
