// Tiga pesan beruntun dengan bentuk berbeda (suara, foto nota, teks terusan) pada kode yang tayang.
// Mengukur: tiga kartu terpisah, tidak ada galat, tidak ada yang diam, dan waktu pemrosesan.
import { readFile } from "node:fs/promises";
import {
  bersihkanDraf, cek, idAkun, kartuDari, kueri, masuk, pasangWhatsAppTiruan, resetDemo, sapu, siapkanLingkungan, skenario, tulis, tutup, type Keluar,
} from "./alat";

siapkanLingkungan();
pasangWhatsAppTiruan();
const MEDIA = process.env.UJI_MEDIA ?? "";
const detik = (ms: number) => (ms / 1000).toFixed(1);

async function ronde(urutan: ("suara" | "foto" | "teks")[], label: string, akun: string) {
  skenario(label);
  await bersihkanDraf(akun);
  const suara = new Uint8Array(await readFile(`${MEDIA}/pesanan.wav`));
  const foto = new Uint8Array(await readFile(`${MEDIA}/nota.png`));
  for (const bentuk of urutan) {
    if (bentuk === "suara") await masuk({ suara, mime: "audio/wav", diteruskan: true });
    if (bentuk === "foto") await masuk({ foto, mime: "image/png", diteruskan: true });
    if (bentuk === "teks") await masuk({ teks: "Bu Retno pesan Snack Box 40 box Kamis 17 Des jam 8 ambil sendiri", diteruskan: true });
  }
  const mulai = Date.now();
  const balasan: Keluar[] = [];
  for (let i = 0; i < 5; i++) {
    balasan.push(...await sapu());
    const [{ n }] = await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE sumber='whatsapp' AND status IN ('baru','diproses')");
    if (Number(n) === 0) break;
  }
  const lama = Date.now() - mulai;
  const kartu = kartuDari(balasan);
  const [gagal] = await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE sumber='whatsapp' AND status='gagal'");
  tulis(`  pemrosesan ${detik(lama)} dtk (belum termasuk jendela tunggu 8 dtk); kartu=${kartu.length}; balasan lain=${balasan.length - kartu.length}`);
  for (const k of kartu) tulis(`  kartu: ${k.teks.split("\n").slice(0, 6).join(" | ")}`);
  cek(`${label}: tiga kartu terpisah`, kartu.length === 3, `kartu=${kartu.length}`);
  cek(`${label}: tiga pelanggan berbeda`, new Set(kartu.map((k) => /Marni|Heru|Retno/.exec(k.teks)?.[0] ?? "?")).size === 3 && !kartu.some((k) => /\?$/m.test(k.teks.split("\n")[2] ?? "")), kartu.map((k) => k.teks.slice(0, 80)).join(" || "));
  cek(`${label}: tidak ada pesan gagal dan tidak ada yang diam`, Number(gagal.n) === 0 && balasan.length >= 3, `gagal=${gagal.n} balasan=${balasan.length}`);
  cek(`${label}: kartu suara dan foto memberi catatan sumber`, kartu.filter((k) => /suara|foto/i.test(k.teks)).length === urutan.filter((b) => b !== "teks").length);
  cek(`${label}: tiga pesan selesai < 20 dtk setelah jendela tunggu`, lama < 20_000, `${detik(lama)} dtk`);
  return lama;
}

async function utama() {
  await resetDemo();
  const akun = await idAkun();
  const waktu: number[] = [];
  waktu.push(await ronde(["suara", "foto", "teks"], "R1 suara, foto, teks", akun));
  waktu.push(await ronde(["teks", "foto", "suara"], "R2 teks, foto, suara", akun));
  waktu.push(await ronde(["foto", "teks", "suara"], "R3 foto, teks, suara", akun));
  tulis(`\nWaktu pemrosesan tiga ronde: ${waktu.map(detik).join(" / ")} dtk`);
  await tutup();
}
utama().catch((e) => { console.error("berhenti:", e instanceof Error ? e.stack : e); process.exitCode = 1; });
