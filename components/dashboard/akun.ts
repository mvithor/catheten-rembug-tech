// Identitas usaha di rangka, dari GET /api/web/pengaturan.
import type { Pengaturan } from "@/lib/kontrak";
import { demo } from "./navigation";

export type Identitas = { usaha: string; pemilik: string; inisial: string };

export function identitasAkun(
  akun: Pick<Pengaturan, "namaUsaha" | "namaPemilik"> | undefined,
  contohLokal: boolean,
): Identitas | undefined {
  if (!akun) return contohLokal ? demo : undefined;
  const [pertama, kedua] = akun.namaPemilik.trim().split(/\s+/);
  return {
    usaha: akun.namaUsaha,
    pemilik: akun.namaPemilik,
    inisial: `${pertama?.[0] ?? ""}${kedua?.[0] ?? ""}`.toUpperCase(),
  };
}

/** `bawaan` dipakai hanya selama penanda `demo` dari server belum ada. */
export function tampilDataContoh({ akunDemo, contohLokal, bawaan }: {
  akunDemo: boolean | undefined;
  contohLokal: boolean;
  bawaan: boolean;
}) {
  return contohLokal || (akunDemo ?? bawaan);
}
