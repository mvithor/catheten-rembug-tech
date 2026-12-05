import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { ambilPengaturan, ubahPengaturan } from "@/lib/layanan/pengaturan";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { bacaIsi, tangkapGalat } from "../pesanan/balas";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, (accountId) => tangkapGalat(() => ambilPengaturan(accountId)));
}

export function PATCH(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const isi = kontrakWeb["PATCH pengaturan"].body.safeParse(await bacaIsi(permintaan));
    if (!isi.success) return balasGalat(400, "isian_salah", "Isi nama usaha dan nama pemilik.");
    return tangkapGalat(() => ubahPengaturan(accountId, isi.data));
  });
}
