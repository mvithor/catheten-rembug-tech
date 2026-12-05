import { NextResponse } from "next/server";
import { NAMA_COOKIE_SESI, opsiCookieSesi } from "@/lib/layanan/sesi";

export async function POST() {
  const balasan = NextResponse.json({ ok: true });
  balasan.cookies.set(NAMA_COOKIE_SESI, "", { ...opsiCookieSesi(), maxAge: 0 });
  return balasan;
}
