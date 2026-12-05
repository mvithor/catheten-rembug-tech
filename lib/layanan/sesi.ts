// Sesi web (Spek 05, K5): cookie bertanda tangan HMAC.
// Tanpa impor database: berkas ini dipakai proxy.ts.
import { createHmac, timingSafeEqual } from "node:crypto";
import type { GalatApi, StatusGalatApi } from "@/lib/kontrak";

export const NAMA_COOKIE_SESI = "catheten_sesi";
export const UMUR_SESI_DETIK = 7 * 24 * 60 * 60;

export type Sesi = { accountId: string; habis: number };

function tandaTangan(muatan: string, rahasia: string) {
  return createHmac("sha256", rahasia).update(`sesi.${muatan}`).digest("base64url");
}

/** Melempar galat bila SESSION_SECRET kosong: tidak ada nilai bawaan. */
export function buatTokenSesi(accountId: string, sekarang = new Date()): string {
  const rahasia = process.env.SESSION_SECRET;
  if (!rahasia) throw new Error("SESSION_SECRET wajib diisi.");
  if (!accountId) throw new Error("accountId wajib diisi.");

  const sesi: Sesi = { accountId, habis: Math.floor(sekarang.getTime() / 1000) + UMUR_SESI_DETIK };
  const muatan = Buffer.from(JSON.stringify(sesi)).toString("base64url");
  return `${muatan}.${tandaTangan(muatan, rahasia)}`;
}

export function bacaTokenSesi(token: string | undefined, sekarang = new Date()): Sesi | null {
  const rahasia = process.env.SESSION_SECRET;
  if (!rahasia || !token) return null;

  const [muatan, tanda, ...lebih] = token.split(".");
  if (!muatan || !tanda || lebih.length) return null;

  const diterima = Buffer.from(tanda);
  const harapan = Buffer.from(tandaTangan(muatan, rahasia));
  if (diterima.length !== harapan.length || !timingSafeEqual(diterima, harapan)) return null;

  try {
    const { accountId, habis } = JSON.parse(Buffer.from(muatan, "base64url").toString()) as Partial<Sesi>;
    if (typeof accountId !== "string" || !accountId || typeof habis !== "number") return null;
    return habis * 1000 > sekarang.getTime() ? { accountId, habis } : null;
  } catch {
    return null;
  }
}

export function opsiCookieSesi() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: UMUR_SESI_DETIK,
  };
}

export function balasGalat(status: StatusGalatApi, galat: string, pesan: string) {
  return Response.json({ galat, pesan } satisfies GalatApi, { status });
}

export const balasBelumMasuk = () => balasGalat(401, "belum_masuk", "Sesi berakhir. Masuk lagi untuk melanjutkan.");

type PembawaAsal = { headers: Headers; nextUrl: URL };

const nilaiPertama = (nilai: string | null) => nilai?.split(",")[0]?.trim() || null;

/**
 * Multipart bisa dikirim lintas situs tanpa preflight. Header Origin wajib sama dengan
 * origin permintaan: dari URL, Host, atau X-Forwarded-Host + X-Forwarded-Proto (nginx).
 */
export function asalSama(permintaan: PembawaAsal): boolean {
  const asal = permintaan.headers.get("origin");
  if (!asal || asal === "null") return false;
  const { headers, nextUrl } = permintaan;
  const protokol = nilaiPertama(headers.get("x-forwarded-proto"))?.replace(/:$/, "") ?? nextUrl.protocol.replace(/:$/, "");
  const sah = new Set([nextUrl.origin]);
  for (const host of [nilaiPertama(headers.get("x-forwarded-host")), nilaiPertama(headers.get("host"))]) {
    if (host) sah.add(`${protokol}://${host}`.toLowerCase());
  }
  return sah.has(asal.toLowerCase());
}

export const balasAsalDitolak = () => balasGalat(403, "asal_ditolak", "Permintaan ditolak. Buka CATHETEN dari alamat resminya.");

type PembawaCookie ={ cookies: { get(nama: string): { value: string } | undefined } };

export function sesiPermintaan(permintaan: PembawaCookie) {
  return bacaTokenSesi(permintaan.cookies.get(NAMA_COOKIE_SESI)?.value);
}

/** Kerangka route baca /api/web: accountId hanya dari sesi, galat tanpa isi data. */
export async function layaniWeb(permintaan: PembawaCookie, ambil: (accountId: string) => Promise<unknown>) {
  const sesi = sesiPermintaan(permintaan);
  if (!sesi) return balasBelumMasuk();
  try {
    const hasil = await ambil(sesi.accountId);
    // Galat isian dari route diteruskan apa adanya.
    if (hasil instanceof Response) return hasil;
    return Response.json(hasil, { headers: { "Cache-Control": "no-store" } });
  } catch (galat) {
    console.error("api web gagal:", galat instanceof Error ? galat.name : "tidak dikenal");
    return balasGalat(500, "galat_server", "Data belum bisa dimuat. Coba lagi.");
  }
}
