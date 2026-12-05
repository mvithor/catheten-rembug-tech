import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { daftarMenu, tambahMenu } from "@/lib/layanan/menu";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { bacaIsi, tangkapGalat } from "../pesanan/balas";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => ({ baris: await daftarMenu(accountId) }));
}

export function POST(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const isi = kontrakWeb["POST menu"].body.safeParse(await bacaIsi(permintaan));
    if (!isi.success) return balasGalat(400, "isian_salah", "Isi nama, harga, dan satuan menu dengan benar.");
    return tangkapGalat(() => tambahMenu(accountId, isi.data));
  });
}
