import { NextResponse, type NextRequest } from "next/server";
import { MasukDemoSchema, type GalatApi } from "@/lib/kontrak";
import { cobaKodeDemo, masukDenganKodeDemo } from "@/lib/layanan/masuk";
import { balasGalat, buatTokenSesi, NAMA_COOKIE_SESI, opsiCookieSesi } from "@/lib/layanan/sesi";

export async function POST(permintaan: NextRequest) {
  const tunggu = cobaKodeDemo(permintaan.headers);
  if (tunggu !== null) {
    return Response.json({
      galat: "terlalu_banyak_percobaan",
      pesan: "Terlalu banyak percobaan. Coba lagi sebentar.",
    } satisfies GalatApi, { status: 429, headers: { "Retry-After": String(tunggu) } });
  }
  const isi = MasukDemoSchema.safeParse(await permintaan.json().catch(() => null));
  if (!isi.success) return balasGalat(400, "isian_salah", "Isi kode akun demo.");

  try {
    const hasil = await masukDenganKodeDemo(isi.data.kode);
    if (hasil.status === "salah") return balasGalat(401, "kode_salah", "Kode akun demo tidak cocok.");
    if (hasil.status === "belum_siap") return balasGalat(500, "demo_belum_siap", "Akun demo belum tersedia.");

    const balasan = NextResponse.json({ ok: true });
    balasan.cookies.set(NAMA_COOKIE_SESI, buatTokenSesi(hasil.accountId), opsiCookieSesi());
    return balasan;
  } catch (galat) {
    console.error("masuk demo gagal:", galat instanceof Error ? galat.name : "tidak dikenal");
    return balasGalat(500, "galat_server", "Masuk belum berhasil. Coba lagi.");
  }
}
