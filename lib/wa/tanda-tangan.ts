// Verifikasi X-Kirim-Signature (Spek 04). Pakai body mentah, sebelum JSON di-parse.
import { createHmac, timingSafeEqual } from "node:crypto";

export function verifikasiTandaTangan(masukan: {
  bodyMentah: string;
  header: string | null | undefined;
  secret: string | undefined;
  sekarang: Date;
  toleransiDetik?: number;
}): boolean {
  const { bodyMentah, header, secret, sekarang, toleransiDetik = 300 } = masukan;
  if (!header || !secret) return false;

  let t: string | undefined;
  const v1: string[] = [];
  for (const bagian of header.split(",")) {
    const [kunci, nilai] = bagian.trim().split("=");
    if (kunci === "t") t = nilai;
    else if (kunci === "v1" && nilai) v1.push(nilai);
  }
  if (!t || !/^\d+$/.test(t)) return false;
  if (Math.abs(Math.floor(sekarang.getTime() / 1000) - Number(t)) > toleransiDetik) return false;

  const harapan = createHmac("sha256", secret).update(`${t}.${bodyMentah}`).digest();
  let cocok = false;
  for (const tanda of v1) {
    if (!/^[0-9a-f]{64}$/i.test(tanda)) continue;
    if (timingSafeEqual(harapan, Buffer.from(tanda, "hex"))) cocok = true;
  }
  return cocok;
}

/** Verifikasi X-Hub-Signature-256 Meta: "sha256=" + HMAC-SHA256(app secret, body mentah) heksa. */
export function verifikasiTandaTanganMeta(masukan: {
  bodyMentah: string;
  header: string | null | undefined;
  secret: string | undefined;
}): boolean {
  const { bodyMentah, header, secret } = masukan;
  if (!header || !secret) return false;
  const cocok = /^sha256=([0-9a-f]{64})$/i.exec(header.trim());
  if (!cocok) return false;
  const harapan = createHmac("sha256", secret).update(bodyMentah, "utf8").digest();
  return timingSafeEqual(harapan, Buffer.from(cocok[1], "hex"));
}

/** Membandingkan dua teks rahasia tanpa membocorkan panjang awalan yang cocok lewat waktu. */
export function samaWaktuKonstan(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ha = createHmac("sha256", "banding").update(a).digest();
  const hb = createHmac("sha256", "banding").update(b).digest();
  return timingSafeEqual(ha, hb);
}
