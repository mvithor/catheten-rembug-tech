import { NextResponse, type NextRequest } from "next/server";
import { QueryMasukTautanSchema } from "@/lib/kontrak";
import { akunDariTautan, pemilikTautan, tujuanMasuk } from "@/lib/layanan/masuk";
import { balasGalat, buatTokenSesi, NAMA_COOKIE_SESI, opsiCookieSesi, sesiPermintaan } from "@/lib/layanan/sesi";

export async function GET(permintaan: NextRequest) {
  const { searchParams } = permintaan.nextUrl;
  const isi = QueryMasukTautanSchema.safeParse({ t: searchParams.get("t") });
  // Hanya jalur internal yang dikenal; nilai lain menjadi "/".
  const ke = tujuanMasuk(searchParams.get("ke"));
  try {
    const token = isi.success ? isi.data.t : null;
    const accountId = token ? await akunDariTautan(token, ke) : null;
    // Token kedaluwarsa tetapi sesi masih berlaku: ke tujuan hanya bila token itu milik akun sesi.
    const sesi = token && !accountId ? sesiPermintaan(permintaan) : null;
    const sudahMasuk = token !== null && sesi !== null && (await pemilikTautan(token, ke)) === sesi.accountId;
    // Di belakang nginx alamat permintaan adalah alamat lokal, jadi APP_URL didahulukan.
    const tujuan = new URL(accountId || sudahMasuk ? ke : "/masuk?galat=tautan", process.env.APP_URL || permintaan.url);
    const balasan = NextResponse.redirect(tujuan, 303);
    balasan.headers.set("Cache-Control", "no-store");
    balasan.headers.set("Referrer-Policy", "no-referrer");
    if (accountId) balasan.cookies.set(NAMA_COOKIE_SESI, buatTokenSesi(accountId), opsiCookieSesi());
    return balasan;
  } catch (galat) {
    console.error("masuk tautan gagal:", galat instanceof Error ? galat.name : "tidak dikenal");
    return balasGalat(500, "galat_server", "Masuk belum berhasil. Coba lagi.");
  }
}
