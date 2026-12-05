// Identitas usaha di rangka, dari GET /api/web/pengaturan.
import type { Pengaturan } from "@/lib/kontrak";

export type Identitas = { usaha: string; pemilik: string; inisial: string };

export function identitasAkun(
  akun: Pick<Pengaturan, "namaUsaha" | "namaPemilik"> | undefined,
): Identitas | undefined {
  if (!akun) return undefined;
  const [pertama, kedua] = akun.namaPemilik.trim().split(/\s+/);
  return {
    usaha: akun.namaUsaha,
    pemilik: akun.namaPemilik,
    inisial: `${pertama?.[0] ?? ""}${kedua?.[0] ?? ""}`.toUpperCase(),
  };
}

export function labelDataContoh(akunDemo?: boolean) {
  return akunDemo === true ? "Data contoh" : undefined;
}

export function teksIdentitas(teks: string | undefined, akunDemo?: boolean) {
  return [teks, labelDataContoh(akunDemo)].filter(Boolean).join(" · ");
}
