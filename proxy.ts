// Pelindung rute (Spek 05, K5). Selain daftar terbuka, semua jalur butuh sesi.
import { NextResponse, type NextRequest } from "next/server";
import { balasBelumMasuk, sesiPermintaan } from "@/lib/layanan/sesi";

const ASET_STATIS = /\.(?:avif|css|gif|ico|jpe?g|js|png|svg|txt|webmanifest|webp|woff2?)$/;

function terbuka(jalur: string) {
  if (jalur === "/beranda" || jalur === "/masuk" || jalur === "/privasi" || jalur === "/api/sehat") return true;
  if (jalur.startsWith("/api/masuk/") || jalur.startsWith("/api/webhooks/")) return true;
  if (jalur.startsWith("/api/")) return false;
  return jalur.startsWith("/_next/") || ASET_STATIS.test(jalur);
}

export function proxy(permintaan: NextRequest) {
  const { pathname, searchParams } = permintaan.nextUrl;

  const token = pathname === "/masuk" ? searchParams.get("t") : null;
  if (token) {
    const tautan = new URL("/api/masuk/tautan", permintaan.url);
    tautan.searchParams.set("t", token);
    // Tujuan diteruskan apa adanya; route tautan yang memeriksanya.
    const ke = searchParams.get("ke");
    if (ke) tautan.searchParams.set("ke", ke);
    const balasan = NextResponse.redirect(tautan);
    balasan.headers.set("Cache-Control", "no-store");
    balasan.headers.set("Referrer-Policy", "no-referrer");
    return balasan;
  }

  if (pathname === "/" && permintaan.method === "GET" && !sesiPermintaan(permintaan)) {
    const tujuan = permintaan.nextUrl.clone();
    tujuan.protocol = "http:";
    tujuan.pathname = "/beranda";
    return NextResponse.rewrite(tujuan);
  }

  if (terbuka(pathname) || sesiPermintaan(permintaan)) return NextResponse.next();
  if (pathname.startsWith("/api/")) return balasBelumMasuk();
  return NextResponse.redirect(new URL("/masuk", permintaan.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image).*)"],
};
