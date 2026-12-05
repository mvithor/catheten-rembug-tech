// Bantuan route tulis dasbor: badan JSON dan galat usaha menjadi balasan.
import { GalatLayanan } from "@/lib/layanan/pembayaran";
import { balasGalat } from "@/lib/layanan/sesi";

export const bacaIsi = (permintaan: Request): Promise<unknown> => permintaan.json().catch(() => null);

export async function tangkapGalat<T>(kerja: () => Promise<T>): Promise<T | Response> {
  try {
    return await kerja();
  } catch (galat) {
    if (galat instanceof GalatLayanan) return balasGalat(galat.status, galat.galat, galat.message);
    throw galat;
  }
}
