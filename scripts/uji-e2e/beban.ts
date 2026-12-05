// Beban: banyak pesan berbeda bentuk dalam satu rentetan. Mengukur waktu dan kualitas, bukan lulus/gagal.
// Pakai: DATABASE_URL=<lokal> node --env-file-if-exists=.env.local --import tsx scripts/uji-e2e/beban.ts [jumlahTeks]
import { readFile } from "node:fs/promises";
import { sapuPesanMasuk } from "@/lib/proses/penyapu";
import { penanganWhatsApp } from "@/lib/proses/penangan-whatsapp";
import { getDb } from "@/lib/db";
import { idAkun, kartuDari, kueri, masuk, pasangWhatsAppTiruan, resetDemo, sapu, siapkanLingkungan, tulis, type Keluar } from "./alat";

siapkanLingkungan();
pasangWhatsAppTiruan();
const MEDIA = process.env.UJI_MEDIA ?? "";
const detik = (ms: number) => (ms / 1000).toFixed(1);

async function utama() {
  await resetDemo();
  const akun = await idAkun();
  const nTeks = Number(process.argv[2] ?? 8);
  const nama = ["Ani", "Budi", "Citra", "Dodi", "Eka", "Fajar", "Gita", "Hadi", "Indah", "Joko", "Kiki", "Lina"];
  const menu = ["Paket A", "Snack Box", "Nasi Ayam Bakar", "Tumpeng Mini"];

  tulis(`\n=== BEBAN 1: ${nTeks} pesanan teks + 1 suara + 1 foto + 1 pertanyaan dalam satu rentetan ===`);
  const nota = new Uint8Array(await readFile(`${MEDIA}/nota.png`));
  const suara = new Uint8Array(await readFile(`${MEDIA}/pesanan.wav`));
  for (let i = 0; i < nTeks; i++) {
    await masuk({ teks: `${i % 2 ? "Pak" : "Bu"} ${nama[i]} pesan ${menu[i % 4]} ${10 + i} box Selasa 15 Des jam ${7 + (i % 10)} ambil sendiri`, diteruskan: true });
  }
  await masuk({ suara, mime: "audio/wav", diteruskan: true });
  await masuk({ foto: nota, mime: "image/png", diteruskan: true });
  await masuk({ teks: "besok masak apa aja?" });

  const mulai = Date.now();
  const balasan: Keluar[] = [];
  const waktuKartu: number[] = [];
  for (let i = 0; i < 6; i++) {
    const sebelum = balasan.length;
    balasan.push(...await sapu());
    for (let j = sebelum; j < balasan.length; j++) waktuKartu.push(Date.now() - mulai);
    const [{ n }] = await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE sumber='whatsapp' AND status IN ('baru','diproses')");
    if (Number(n) === 0) break;
  }
  const total = Date.now() - mulai;
  const kartu = kartuDari(balasan);
  tulis(`  waktu pemrosesan setelah jendela tunggu: ${detik(total)} dtk untuk ${nTeks + 3} pesan`);
  tulis(`  kartu: ${kartu.length}, balasan lain: ${balasan.length - kartu.length}`);
  tulis(`  kartu pertama setelah ${detik(waktuKartu[0] ?? 0)} dtk, terakhir ${detik(waktuKartu.at(-1) ?? 0)} dtk`);
  const dipakai = nama.slice(0, nTeks);
  tulis(`  nama terbaca benar: ${dipakai.filter((n) => kartu.some((k) => new RegExp(`\\b${n}\\b`).test(k.teks))).length}/${nTeks}`);
  const [panggilan] = await kueri<{ n: string; rata: string }>("SELECT count(*) n, round(avg(latensi_ms)) rata FROM public.ai_calls WHERE created_at > now() - interval '10 minutes' AND account_id=$1", [akun]);
  tulis(`  panggilan AI: ${panggilan.n} (rata-rata ${panggilan.rata} ms)`);

  tulis("\n=== BEBAN 2: rentetan tanpa jeda 8 detik (pesan terus masuk tiap 5 detik) ===");
  await resetDemo();
  const { sequelize } = getDb();
  for (let i = 0; i < 4; i++) {
    await masuk({ teks: `Bu ${nama[i]} pesan Paket A 10 box Rabu 16 Des jam 9 ambil sendiri`, diteruskan: true });
    await new Promise((r) => setTimeout(r, 5000));
    const t0 = Date.now();
    await sapuPesanMasuk(penanganWhatsApp);
    const [{ n }] = await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE sumber='whatsapp' AND status='selesai'");
    tulis(`  t=${(i + 1) * 5} dtk: sapuan ${detik(Date.now() - t0)} dtk, pesan yang sudah diproses: ${n} dari ${i + 1}`);
  }
  await sequelize.close();
}
utama().catch((e) => { console.error("berhenti:", e instanceof Error ? e.stack : e); process.exitCode = 1; });
