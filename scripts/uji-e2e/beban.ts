// Beban: banyak pesan berbeda bentuk dalam satu rentetan, rentetan tanpa jeda, dan "ya" segar saat batas
// tunggu maksimal memicu klaim. Keluar nol hanya bila semua pemeriksaan lulus.
// Pakai: DATABASE_URL=<lokal> UJI_MEDIA=<folder> node --env-file-if-exists=.env.local --import tsx scripts/uji-e2e/beban.ts
import { readFile } from "node:fs/promises";
import { sapuPesanMasuk } from "@/lib/proses/penyapu";
import { penanganWhatsApp } from "@/lib/proses/penangan-whatsapp";
import { getDb } from "@/lib/db";
import { cek, kartuDari, kueri, masuk, pasangWhatsAppTiruan, resetDemo, sapu, siapkanLingkungan, skenario, tulis, tutup, type Keluar } from "./alat";

siapkanLingkungan();
pasangWhatsAppTiruan();
const MEDIA = process.env.UJI_MEDIA ?? "";
const detik = (ms: number) => (ms / 1000).toFixed(1);
const geser = async (dtk: number) => {
  await getDb().sequelize.query(
    `UPDATE public.inbox_messages SET created_at = created_at - make_interval(secs => ${dtk}), diterima_pada = diterima_pada - make_interval(secs => ${dtk})
     WHERE sumber = 'whatsapp' AND status IN ('baru', 'diproses')`,
  );
  // Kartu menunggu ikut mundur agar urutan pesan terhadap kartunya tetap.
  await getDb().sequelize.query(`
    UPDATE public.drafts SET created_at = created_at - make_interval(secs => ${dtk}), updated_at = updated_at - make_interval(secs => ${dtk}) WHERE status = 'menunggu';
    UPDATE public.orders SET updated_at = updated_at - make_interval(secs => ${dtk});
    UPDATE public.order_events SET created_at = created_at - make_interval(secs => ${dtk});`);
};
const menunggu = async () => Number((await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE sumber='whatsapp' AND status IN ('baru','diproses')"))[0].n);
const jumlahPesanan = async () => Number((await kueri<{ n: string }>("SELECT count(*) n FROM public.orders"))[0].n);

type Harapan = { nama: string; menu: string; jumlah: number };
const NAMA_SEMUA = ["Ani", "Budi", "Citra", "Dodi", "Eka", "Fajar", "Gita", "Hadi", "Marni", "Heru"];

/** Tiap pelanggan tepat satu kartu, jumlah pada baris menunya benar, tidak ada dua nama dalam satu kartu atau kartu tanpa nama. */
function periksaKartu(label: string, kartu: Keluar[], harapan: Harapan[]) {
  const namaDi = (k: Keluar) => NAMA_SEMUA.filter((n) => new RegExp(`\\b${n}\\b`).test(k.teks));
  cek(`${label}: tidak ada dua nama dalam satu kartu`, kartu.every((k) => namaDi(k).length <= 1), kartu.filter((k) => namaDi(k).length > 1).map((k) => namaDi(k).join("+")).join(", "));
  cek(`${label}: tidak ada kartu tanpa nama`, kartu.every((k) => namaDi(k).length === 1), `${kartu.filter((k) => !namaDi(k).length).length} kartu tanpa nama`);
  for (const h of harapan) {
    const milik = kartu.filter((k) => namaDi(k)[0] === h.nama);
    const baris = milik[0]?.teks.split("\n").find((b) => b.includes(h.menu) && b.includes("×"));
    const angka = baris ? Number(/×\s*(\d+)/.exec(baris)?.[1]) : NaN;
    cek(`${label}: ${h.nama} tepat satu kartu, ${h.menu} × ${h.jumlah}`, milik.length === 1 && angka === h.jumlah, `kartu=${milik.length} baris="${baris ?? "-"}"`);
  }
}

async function beban1() {
  skenario("BEBAN 1: 8 teks + 1 suara + 1 foto + 1 pertanyaan dalam satu rentetan");
  await resetDemo();
  const nama = NAMA_SEMUA.slice(0, 8);
  const menu = ["Paket A", "Snack Box", "Nasi Ayam Bakar", "Tumpeng Mini"];
  const harapan: Harapan[] = nama.map((n, i) => ({ nama: n, menu: menu[i % 4], jumlah: 10 + i }));
  const nota = new Uint8Array(await readFile(`${MEDIA}/nota.png`));
  const suara = new Uint8Array(await readFile(`${MEDIA}/pesanan.wav`));
  const wamid: string[] = [];
  for (const [i, h] of harapan.entries()) {
    wamid.push(...await masuk({ teks: `${i % 2 ? "Pak" : "Bu"} ${h.nama} pesan ${h.menu} ${h.jumlah} box Selasa 15 Des jam ${7 + (i % 10)} ambil sendiri`, diteruskan: true }).then((h) => h.wamid));
  }
  wamid.push(...await masuk({ suara, mime: "audio/wav", diteruskan: true }).then((h) => h.wamid));
  wamid.push(...await masuk({ foto: nota, mime: "image/png", diteruskan: true }).then((h) => h.wamid));
  wamid.push(...await masuk({ teks: "besok masak apa aja?" }).then((h) => h.wamid));

  const mulai = Date.now();
  const balasan: Keluar[] = [];
  for (let i = 0; i < 6 && await menunggu(); i++) balasan.push(...await sapu());
  const total = Date.now() - mulai;
  const kartu = kartuDari(balasan);
  const [panggilan] = await kueri<{ n: string; rata: string }>("SELECT count(*) n, round(avg(latensi_ms)) rata FROM public.ai_calls WHERE created_at > now() - interval '10 minutes'");
  tulis(`  waktu pemrosesan setelah jendela tunggu: ${detik(total)} dtk untuk ${wamid.length} pesan; kartu=${kartu.length}; balasan lain=${balasan.length - kartu.length}; panggilan AI=${panggilan.n} (rata ${panggilan.rata} ms)`);
  cek("11 pesan selesai < 35 dtk setelah jendela tunggu", total < 35_000, `${detik(total)} dtk`);
  const status = await kueri<{ wa_message_id: string; status: string }>("SELECT wa_message_id, status FROM public.inbox_messages WHERE wa_message_id = ANY($1)", [wamid]);
  cek("semua wamid berstatus selesai", status.length === wamid.length && status.every((s) => s.status === "selesai"), status.filter((s) => s.status !== "selesai").map((s) => s.status).join(",") || `${status.length}/${wamid.length}`);
  periksaKartu("B1", kartu, [...harapan, { nama: "Marni", menu: "Nasi Ayam Bakar", jumlah: 35 }, { nama: "Heru", menu: "Nasi Ayam Bakar", jumlah: 25 }]);
  return total;
}

async function beban2() {
  skenario("BEBAN 2: rentetan tiap 5 dtk tanpa jeda 8 dtk");
  await resetDemo();
  const nama = NAMA_SEMUA.slice(0, 6);
  let mulaiDiproses: number | null = null;
  const dasar = Number((await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE sumber='whatsapp' AND status='selesai'"))[0].n);
  for (const [i, n] of nama.entries()) {
    await masuk({ teks: `Bu ${n} pesan Paket A ${20 + i} box Rabu 16 Des jam 9 ambil sendiri`, diteruskan: true });
    await geser(5); // waktu berjalan 5 dtk tanpa menunggu sungguhan
    await sapuPesanMasuk(penanganWhatsApp);
    const [{ n: semua }] = await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE sumber='whatsapp' AND status='selesai'");
    const selesai = Number(semua) - dasar;
    tulis(`  t=${(i + 1) * 5} dtk: pesan selesai ${selesai} dari ${i + 1}`);
    if (mulaiDiproses === null && selesai > 0) mulaiDiproses = (i + 1) * 5;
  }
  for (let i = 0; i < 6 && await menunggu(); i++) await sapu();
  cek("rentetan mulai diproses sebelum 25 dtk", mulaiDiproses !== null && mulaiDiproses < 25, `mulai=${mulaiDiproses}`);
  cek("rentetan akhirnya selesai semua", await menunggu() === 0 && Number((await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE status <> 'selesai'"))[0].n) === 0);
  const draf = await kueri<{ nama: string | null }>("SELECT data->'pelanggan'->>'nama' nama FROM public.drafts WHERE status='menunggu'");
  const per = nama.map((n) => draf.filter((d) => d.nama && new RegExp(`\\b${n}\\b`).test(d.nama)).length);
  cek("tiap pelanggan rentetan tepat satu kartu (tanpa kartu ganda)", per.every((x) => x === 1), nama.map((n, i) => `${n}=${per[i]}`).join(" "));
}

async function beban3() {
  skenario("BEBAN 3: \"ya\" segar saat batas tunggu maksimal memicu klaim");
  await resetDemo();
  const sebelum = await jumlahPesanan();
  await masuk({ teks: "Bu Ani pesan Paket A 15 box Rabu 16 Des jam 9 ambil sendiri", diteruskan: true });
  await geser(21);
  await masuk({ teks: "ya" });
  await sapuPesanMasuk(penanganWhatsApp); // batas maksimal: pesanan (21 dtk) diklaim, "ya" (0 dtk) menunggu
  const [ya] = await kueri<{ status: string }>("SELECT status FROM public.inbox_messages WHERE isi='ya'");
  cek("\"ya\" segar tidak ikut diklaim", ya?.status === "baru", ya?.status);
  for (let i = 0; i < 4 && await menunggu(); i++) await sapu();
  cek("\"ya\" segar tidak menyimpan pesanan", await jumlahPesanan() === sebelum, `pesanan ${sebelum} -> ${await jumlahPesanan()}`);
  const [akhir] = await kueri<{ status: string }>("SELECT status FROM public.inbox_messages WHERE isi='ya'");
  cek("\"ya\" tetap dibalas (selesai, tidak diam)", akhir?.status === "selesai", akhir?.status);
}

async function utama() {
  if (!MEDIA) {
    tulis("DILEWATI: UJI_MEDIA kosong, beban tidak dapat dijalankan.");
    process.exitCode = 1;
    return;
  }
  await beban1();
  await beban2();
  await beban3();
  await tutup();
}
utama().catch((e) => { console.error("berhenti:", e instanceof Error ? e.stack : e); process.exitCode = 1; });
