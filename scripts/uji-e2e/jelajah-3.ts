// Jelajah 3: kata aksi, media, data usaha, kapasitas, tanya, gangguan kirim, tanggal, ganda, reset demo.
import { readFile } from "node:fs/promises";
import { ambilHariIni } from "@/lib/layanan/hari-ini";
import { daftarDraf } from "@/lib/layanan/draf";
import {
  cek, cetakBalasan, gangguan, idAkun, idDraf, kartuDari, kueri, masuk, pasangWhatsAppTiruan, resetDemo, sapu,
  siapkanLingkungan, skenario, tukar, tulis, tutup, type Keluar,
} from "./alat";

siapkanLingkungan();
pasangWhatsAppTiruan();
const pilih = process.argv.slice(2);
const jalan = (kode: string) => !pilih.length || pilih.includes(kode);
const MEDIA = process.env.UJI_MEDIA ?? "";

type Pesanan = { id: string; nama_tampil: string; tanggal_kirim: string; jam_kirim: string | null; status: string; total: number; bayar: number; item: string };
const pesanan = (akun: string, nama: string, tanggal?: string) => kueri<Pesanan>(
  `SELECT o.id, o.nama_tampil, o.tanggal_kirim::text, o.jam_kirim::text, o.status, o.total,
     COALESCE((SELECT sum(jumlah) FROM public.payments p WHERE p.order_id=o.id),0)::int bayar,
     (SELECT string_agg(nama_menu||' '||jumlah||'@'||harga_satuan, ' + ' ORDER BY nama_menu) FROM public.order_items i WHERE i.order_id=o.id) item
   FROM public.orders o WHERE account_id=$1 AND nama_tampil ILIKE $2 AND ($3::text IS NULL OR tanggal_kirim::text=$3) ORDER BY created_at`,
  [akun, `%${nama}%`, tanggal ?? null]);
const menunggu = (akun: string) => kueri<{ id: string; jenis: string; nama: string | null }>(
  "SELECT id, jenis, data->'pelanggan'->>'nama' nama FROM public.drafts WHERE account_id=$1 AND status='menunggu' AND nomor_wa IS NOT NULL ORDER BY created_at", [akun]);
const setujui = (kartu: Keluar | undefined, label = "ketuk Setujui") => tukar({ tombol: `setujui:${idDraf(kartu)}`, balasKe: kartu?.wamid }, label);
const adaTeks = (balasan: Keluar[], pola: RegExp) => balasan.some((b) => pola.test(b.teks));
const ringkas = (balasan: Keluar[]) => balasan.map((b) => b.teks.replace(/\n/g, " / ").slice(0, 110)).join(" | ");

async function utama() {
  await resetDemo();
  const akun = await idAkun();

  if (jalan("J1")) {
    skenario("J1 Koreksi bernama saat beberapa kartu menunggu");
    const e = await tukar({ teks: "saya Bu Endang pesan Nasi Ayam Bakar 40 box untuk Rabu 9 Des jam 10, diambil sendiri", diteruskan: true });
    const h = await tukar({ teks: "Pak Hendro pesen Snack Box 60 box buat Kamis 10 Des jam 8 pagi, antar ke kantor kelurahan Condongcatur", diteruskan: true });
    const t = await tukar({ teks: "mbak Tika mau Paket A 15 box, Jumat 11 Des jam 12, ambil sendiri", diteruskan: true });
    const [kE, kH, kT] = [e, h, t].map((x) => kartuDari(x.balasan)[0]);
    const r = await tukar({ teks: "pak hendro jadinya 80 box" }, "tanpa swipe, kartu terbaru milik Tika");
    const [dH] = await kueri<{ item: string }>("SELECT data->>'item' item FROM public.drafts WHERE id=$1", [idDraf(kH)]);
    cek("kartu Pak Hendro jadi 80 box", /"jumlah":\s*80/.test(dH?.item ?? ""), ringkas(r.balasan));
    cek("tetap tiga kartu, tidak ada kartu baru", (await menunggu(akun)).length === 3);
    const ya = await tukar({ teks: "ya", balasKe: kE?.wamid }, "ketik ya sambil membalas kartu Bu Endang");
    cek("hanya Bu Endang yang tersimpan", (await pesanan(akun, "Endang")).length === 1 && (await menunggu(akun)).length === 2, ringkas(ya.balasan));
    const lama = await tukar({ teks: "alamatnya ganti ke balai desa Maguwoharjo", balasKe: kH?.wamid }, "membalas kartu Pak Hendro versi LAMA");
    const [dH2] = await kueri<{ alamat: string | null }>("SELECT data->'kirim'->>'alamat' alamat FROM public.drafts WHERE id=$1", [idDraf(kH)]);
    cek("balasan ke versi lama kartu tetap mengenai Pak Hendro", /Maguwoharjo/i.test(dH2?.alamat ?? ""), `alamat=${dH2?.alamat}; ${ringkas(lama.balasan)}`);
    void kT;
  }

  if (jalan("J2")) {
    skenario("J2 Kata aksi: terusan, tanda tanya, ketikan");
    const r = await tukar({ teks: "Bu Ratna pesan Paket A 18 box Sabtu 12 Des jam 10 ambil sendiri", diteruskan: true });
    const kartu = kartuDari(r.balasan)[0];
    for (const d of await menunggu(akun)) if (d.id !== idDraf(kartu)) await kueri("UPDATE public.drafts SET status='ditolak', ditolak_pada=now() WHERE id=$1 RETURNING id", [d.id]);
    const terus = await tukar({ teks: "Ya", diteruskan: true }, "\"Ya\" terusan dari pelanggan");
    cek("\"Ya\" terusan tidak menyimpan", (await pesanan(akun, "Ratna")).length === 0, ringkas(terus.balasan));
    const tanya = await tukar({ teks: "Setuju?" });
    cek("\"Setuju?\" tidak menyimpan", (await pesanan(akun, "Ratna")).length === 0, ringkas(tanya.balasan));
    cek("bot tetap menjawab keduanya", terus.balasan.length >= 1 && tanya.balasan.length >= 1);
    const ketik = await tukar({ teks: "setujui" });
    cek("ketikan \"setujui\" menyimpan (satu kartu)", (await pesanan(akun, "Ratna")).length === 1, ringkas(ketik.balasan));
    const dua = await masuk([{ tombol: `setujui:${idDraf(kartu)}`, balasKe: kartu?.wamid }, { tombol: `setujui:${idDraf(kartu)}`, balasKe: kartu?.wamid }]);
    cetakBalasan(await sapu());
    cek("tombol ganda dalam satu webhook tidak menggandakan", dua.status === 200 && (await pesanan(akun, "Ratna")).length === 1);
  }

  if (jalan("J3") && MEDIA) {
    skenario("J3 Foto nota lalu pesan suara");
    const foto = await readFile(`${MEDIA}/nota.png`);
    const suara = await readFile(`${MEDIA}/suara.wav`);
    const f = await tukar({ foto: new Uint8Array(foto), mime: "image/png", diteruskan: true });
    const kf = kartuDari(f.balasan)[0];
    cek("foto nota menghasilkan kartu bertanda cek ulang", Boolean(kf) && /foto/i.test(kf?.teks ?? ""), ringkas(f.balasan));
    const s = await tukar({ suara: new Uint8Array(suara), mime: "audio/wav", diteruskan: true });
    cek("pesan suara dibaca (kartu atau jawaban)", s.balasan.length >= 1, ringkas(s.balasan));
    tulis(`  draf menunggu: ${JSON.stringify(await menunggu(akun))}`);
  }

  if (jalan("J4")) {
    skenario("J4 Ubah data pelanggan dan harga menu lewat kartu");
    const a = await tukar({ teks: "alamat Bu Rina sekarang Jl. Kenanga 5" });
    const ka = kartuDari(a.balasan)[0];
    cek("kartu ubah pelanggan lama → baru", /Kenanga/.test(ka?.teks ?? "") && /Melati/.test(ka?.teks ?? ""));
    await setujui(ka);
    const [c] = await kueri<{ alamat: string }>("SELECT alamat FROM public.customers WHERE account_id=$1 AND nama='Bu Rina'", [akun]);
    cek("alamat pelanggan tersimpan", /Kenanga 5/.test(c?.alamat ?? ""), c?.alamat);
    const m = await tukar({ teks: "Paket A naik jadi 37rb" });
    const km = kartuDari(m.balasan)[0];
    cek("kartu harga menu 35.000 → 37.000", /35\.000/.test(km?.teks ?? "") && /37\.000/.test(km?.teks ?? ""));
    await setujui(km);
    const [harga] = await kueri<{ harga: number }>("SELECT harga FROM public.menu_items WHERE account_id=$1 AND nama='Paket A'", [akun]);
    cek("harga menu jadi 37.000", harga?.harga === 37000);
    cek("pesanan lama tetap Rp35.000", /@35000/.test((await pesanan(akun, "Bu Rina", "2026-12-06"))[0]?.item ?? ""));
    const b = await tukar({ teks: "Bu Dian pesan Paket A 10 box Sabtu 12 Des jam 10 ambil sendiri", diteruskan: true });
    await setujui(kartuDari(b.balasan)[0]);
    cek("pesanan baru memakai Rp37.000", (await pesanan(akun, "Dian"))[0]?.total === 370000, JSON.stringify(await pesanan(akun, "Dian")));
  }

  if (jalan("J5")) {
    skenario("J5 Kapasitas harian terlampaui");
    const r = await tukar({ teks: "Pak Lurah pesan Nasi Ayam Bakar 150 box Senin 7 Des jam 11 diantar ke balai desa", diteruskan: true });
    const k = kartuDari(r.balasan)[0];
    cek("kartu memberi peringatan kapasitas", /kapasitas/i.test(k?.teks ?? ""), k?.teks.slice(-200));
    await setujui(k);
    const hari = await ambilHariIni(akun, "2026-12-07");
    const total = hari.jadwal.reduce((n, j) => n + j.totalBox, 0);
    const masak = await tukar({ teks: "besok masak apa?" });
    cek(`bot menyebut ${total} dan kapasitas 200`, adaTeks(masak.balasan, new RegExp(`\\b${total}\\b`)) && adaTeks(masak.balasan, /200/), ringkas(masak.balasan));
  }

  if (jalan("J6")) {
    skenario("J6 Pertanyaan pemilik");
    for (const [teks, pola, nama] of [
      ["bu wulan pesan apa?", /Snack Box/, "pesanan pelanggan"],
      ["jadwal senin apa aja?", /7 Des/, "jadwal tanggal"],
      ["yang belum dicek apa aja?", /dicek|kartu|menunggu|draf/i, "belum dicek"],
      ["uang masuk bulan ini berapa?", /Rp/, "uang masuk"],
      ["harga snack box berapa?", /12\.000/, "harga menu"],
      ["laba bulan ini berapa?", /laba|untung|biaya/i, "bukan laba"],
      ["siapa presiden pertama indonesia?", /hanya mencatat|TIDAK DIPROSES/i, "luar topik"],
    ] as const) {
      const r = await tukar({ teks });
      cek(`${nama}: dijawab tepat sasaran`, r.balasan.length >= 1 && adaTeks(r.balasan, pola) && kartuDari(r.balasan).length === 0, ringkas(r.balasan));
    }
  }

  if (jalan("J7")) {
    skenario("J7 Gangguan kirim WhatsApp: tidak diam dan tidak ganda");
    gangguan.gagalKirim = 2;
    const r = await tukar({ teks: "Bu Sekar pesan Snack Box 22 box Sabtu 12 Des jam 9 ambil sendiri", diteruskan: true });
    const jumlah = (await menunggu(akun)).filter((d) => d.nama?.includes("Sekar")).length;
    cek("setelah dua kali gagal kirim, kartu tetap sampai", kartuDari(r.balasan).length >= 1, ringkas(r.balasan));
    cek("draf tidak ganda", jumlah === 1, `draf Sekar=${jumlah}`);
    gangguan.gagalKirim = 1;
    const s = await setujui(kartuDari(r.balasan).at(-1), "Setujui saat kiriman pertama gagal");
    cek("pesanan tersimpan sekali walau balasan sempat gagal", (await pesanan(akun, "Sekar")).length === 1, ringkas(s.balasan));
    cek("pemilik akhirnya menerima konfirmasi", adaTeks(s.balasan, /tersimpan/i), ringkas(s.balasan));
    gangguan.gagalKirim = 0;
  }

  if (jalan("J8")) {
    skenario("J8 Tanggal tidak cocok, pesanan ganda, menu di luar daftar, nama sama");
    const t = await tukar({ teks: "Bu Fitri pesan Paket A 10 box hari Minggu tgl 7 jam 10 ambil sendiri", diteruskan: true });
    cek("hari vs tanggal ditanyakan, tidak ditebak", adaTeks(t.balasan, /Senin|Minggu/) && (await pesanan(akun, "Fitri")).length === 0, ringkas(t.balasan));
    const j = await tukar({ teks: "senin 7 des" }, "jawab tanggal");
    cek("jawaban tanggal menghasilkan kartu Senin, 7 Des", kartuDari(j.balasan).some((k) => /Senin, 7 Des/.test(k.teks)), ringkas(j.balasan));
    const g = await tukar({ teks: "Pak Bayu pesan Nasi Ayam Bakar 20 box Senin 7 Des jam 16 ambil sendiri", diteruskan: true }, "sama persis dengan pesanan tercatat");
    cek("pesanan yang sama tidak membuat pesanan kedua begitu saja", adaTeks(g.balasan, /ganda|sudah ada|tidak ada (yang )?(per)?ubah/i), ringkas(g.balasan));
    const l = await tukar({ teks: "Bu Nanik pesan nasi liwet 20 box harga 30rb Sabtu 12 Des jam 11 ambil sendiri", diteruskan: true });
    cek("menu di luar daftar ditandai, harga 30.000 dari pesan", kartuDari(l.balasan).some((k) => /liwet/i.test(k.teks) && /30\.000|600\.000/.test(k.teks)), ringkas(l.balasan));
    const n = await tukar({ teks: "Bu Rina pesan Paket A 10 box Minggu 13 Des jam 9 diantar ke Jl. Kaliurang km 9", diteruskan: true });
    cek("nama sama beda alamat diberi saran pembeda", kartuDari(n.balasan).some((k) => /Sudah ada|sama|pembeda/i.test(k.teks)), ringkas(n.balasan));
  }

  if (jalan("J9")) {
    skenario("J9 Reset demo memulihkan semuanya");
    await resetDemo();
    const [harga] = await kueri<{ harga: number }>("SELECT harga FROM public.menu_items WHERE account_id=$1 AND nama='Paket A'", [akun]);
    const [alamat] = await kueri<{ alamat: string }>("SELECT alamat FROM public.customers WHERE account_id=$1 AND nama='Bu Rina'", [akun]);
    const [hit] = await kueri<{ p: string; d: string; i: string; c: string; k: number | null }>(
      `SELECT (SELECT count(*) FROM public.orders WHERE account_id=$1) p, (SELECT count(*) FROM public.drafts WHERE account_id=$1) d,
              (SELECT count(*) FROM public.inbox_messages WHERE account_id=$1 AND sumber='whatsapp') i, (SELECT count(*) FROM public.customers WHERE account_id=$1) c,
              (SELECT kapasitas_box_harian FROM public.accounts WHERE id=$1) k`, [akun]);
    cek("harga Paket A kembali 35.000", harga?.harga === 35000);
    cek("alamat Bu Rina kembali Jl. Melati 12", /Melati 12/.test(alamat?.alamat ?? ""));
    // Data demo memuat dua pesan WhatsApp contoh milik dua draf demo.
    cek("58 pesanan, 2 draf, hanya 2 pesan WhatsApp contoh, 8 pelanggan, kapasitas 200", hit.p === "58" && hit.d === "2" && hit.i === "2" && hit.c === "8" && hit.k === 200, JSON.stringify(hit));
    cek("Perlu dicek web hanya memuat draf demo", (await daftarDraf(akun)).length === 2);
  }

  await tutup();
}

utama().catch((galat: unknown) => {
  console.error("Uji berhenti:", galat instanceof Error ? galat.stack : galat);
  process.exitCode = 1;
});
