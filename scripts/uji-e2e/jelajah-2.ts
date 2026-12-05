// Jelajah 2: daur hidup pesanan, sinkron web <-> bot, banyak kartu, pagar webhook.
import { getDb } from "@/lib/db";
import { formatUang } from "@/lib/format";
import { ambilHariIni } from "@/lib/layanan/hari-ini";
import { daftarDraf, ubahDraf } from "@/lib/layanan/draf";
import { catatPembayaran } from "@/lib/layanan/pembayaran";
import { ambilPenjualan } from "@/lib/layanan/penjualan";
import { batalkanPesanan, daftarPesanan, ubahPesanan } from "@/lib/layanan/pesanan";
import { tandaiSelesai } from "@/lib/layanan/pesanan-selesai";
import { putuskanDraf } from "@/lib/proses/setujui";
import {
  bersihkanDraf, cek, idAkun, idDraf, kartuDari, kueri, masuk, pasangWhatsAppTiruan, resetDemo, sapu, siapkanLingkungan,
  skenario, tukar, tulis, tutup, cetakBalasan, type Keluar,
} from "./alat";

siapkanLingkungan();
pasangWhatsAppTiruan();
const pilih = process.argv.slice(2);
const jalan = (kode: string) => !pilih.length || pilih.includes(kode);

type Pesanan = { id: string; nama_tampil: string; tanggal_kirim: string; jam_kirim: string | null; status: string; total: number; bayar: number; item: string };
const pesanan = (akun: string, nama: string, tanggal?: string) => kueri<Pesanan>(
  `SELECT o.id, o.nama_tampil, o.tanggal_kirim::text, o.jam_kirim::text, o.status, o.total,
     COALESCE((SELECT sum(jumlah) FROM public.payments p WHERE p.order_id=o.id),0)::int bayar,
     (SELECT string_agg(nama_menu||' '||jumlah, ' + ' ORDER BY nama_menu) FROM public.order_items i WHERE i.order_id=o.id) item
   FROM public.orders o WHERE account_id=$1 AND nama_tampil ILIKE $2 AND ($3::text IS NULL OR tanggal_kirim::text=$3) ORDER BY created_at`,
  [akun, `%${nama}%`, tanggal ?? null]);
const menunggu = (akun: string) => kueri<{ id: string; jenis: string; nama: string | null; order_id: string | null }>(
  "SELECT id, jenis, data->'pelanggan'->>'nama' nama, order_id FROM public.drafts WHERE account_id=$1 AND status='menunggu' AND nomor_wa IS NOT NULL ORDER BY created_at", [akun]);
const setujui = (kartu: Keluar | undefined, label = "ketuk Setujui") => tukar({ tombol: `setujui:${idDraf(kartu)}`, balasKe: kartu?.wamid }, label);
const adaTeks = (balasan: Keluar[], pola: RegExp) => balasan.some((b) => pola.test(b.teks));

async function utama() {
  await resetDemo();
  const akun = await idAkun();

  if (jalan("C1")) {
    skenario("C1 Revisi jumlah pesanan tercatat (Bu Rina 20 -> 25)");
    const r = await tukar({ teks: "bu, paket a nya jadi 25 ya. Rina", diteruskan: true });
    const kartu = kartuDari(r.balasan)[0];
    cek("kartu perubahan memuat 20 → 25", /20\s*→\s*25/.test(kartu?.teks ?? ""));
    cek("belum berubah sebelum Setujui", (await pesanan(akun, "Bu Rina", "2026-12-06"))[0]?.item === "Paket A 20");
    const s = await setujui(kartu);
    const [p] = await pesanan(akun, "Bu Rina", "2026-12-06");
    cek("pesanan Bu Rina jadi 25 box, total 875.000, DP tetap 500.000", p?.item === "Paket A 25" && p?.total === 875000 && p?.bayar === 500000, JSON.stringify(p));
    cek("tidak ada pesanan Bu Rina ganda", (await pesanan(akun, "Bu Rina", "2026-12-06")).length === 1);
    cek("balasan menyebut tersimpan", adaTeks(s.balasan, /[Tt]ersimpan/));
    const hari = await ambilHariIni(akun, "2026-12-06");
    cek("web Hari ini 6 Des: Bu Rina 25 box", hari.jadwal.some((j) => /Rina/.test(j.namaTampil) && j.totalBox === 25));
  }

  if (jalan("C2")) {
    skenario("C2 Pembayaran lewat WA (Mbak Dewi transfer lunas 180rb)");
    const r = await tukar({ teks: "mbak dewi sudah transfer 180rb ya bu, lunas", diteruskan: false });
    const kartu = kartuDari(r.balasan)[0];
    cek("kartu pembayaran dibuat", Boolean(kartu) && /Dewi/.test(kartu?.teks ?? ""));
    await setujui(kartu);
    const [p] = await pesanan(akun, "Dewi", "2026-12-06");
    cek("Mbak Dewi lunas (bayar 180.000)", p?.bayar === 180000, JSON.stringify(p));
    const dobel = await tukar({ teks: "mbak dewi sudah transfer 180rb ya bu, lunas" }, "pesan bayar yang sama dikirim lagi");
    const k2 = kartuDari(dobel.balasan)[0];
    if (k2) await setujui(k2, "Setujui kartu bayar kedua");
    const [p2] = await pesanan(akun, "Dewi", "2026-12-06");
    cek("pembayaran ganda tidak membuat lebih bayar diam-diam", p2?.bayar === 180000 || adaTeks(dobel.balasan, /lunas|lebih|sudah/i), `bayar=${p2?.bayar} total=${p2?.total}`);
  }

  if (jalan("C3")) {
    skenario("C3 Tandai selesai lewat WA lalu bayar sisanya");
    const r = await tukar({ teks: "pesanan pak bayu sudah diambil" });
    cek("pesanan besok (7 Des) tidak ditandai selesai hari ini", (await pesanan(akun, "Bayu", "2026-12-07"))[0]?.status === "aktif" && kartuDari(r.balasan).length === 0, r.balasan.map((b) => b.teks.slice(0, 80)).join("|"));
    const r2 = await tukar({ teks: "pesanan bu rina sudah diantar ya" });
    const kartu = kartuDari(r2.balasan)[0];
    cek("kartu selesai untuk Bu Rina 6 Des", Boolean(kartu) && /Rina/.test(kartu?.teks ?? ""));
    await setujui(kartu);
    cek("status Bu Rina selesai", (await pesanan(akun, "Bu Rina", "2026-12-06"))[0]?.status === "selesai");
    const ubah = await tukar({ teks: "bu rina tambah 5 box lagi" }, "revisi setelah selesai");
    cek("revisi atas pesanan selesai tidak mengubah apa pun", !kartuDari(ubah.balasan).some((k) => /→/.test(k.teks)) && ubah.balasan.length >= 1, ubah.balasan.map((b) => b.teks.slice(0, 80)).join("|"));
    const sebelum = (await pesanan(akun, "Bu Rina", "2026-12-06"))[0];
    const bayar = await tukar({ teks: `bu rina sudah transfer sisanya ${sebelum.total - sebelum.bayar}` });
    const kb = kartuDari(bayar.balasan)[0];
    cek("kartu bayar untuk pesanan selesai", Boolean(kb));
    if (kb) await setujui(kb);
    const sesudah = (await pesanan(akun, "Bu Rina", "2026-12-06"))[0];
    cek("Bu Rina lunas setelah selesai", sesudah.bayar === sesudah.total, JSON.stringify(sesudah));
  }

  if (jalan("C4")) {
    skenario("C4 Batal lewat WA");
    const r = await tukar({ teks: "pak wahyu batal ya bu, ga jadi pesen", diteruskan: true });
    const kartu = kartuDari(r.balasan)[0];
    cek("kartu batal Pak Wahyu", Boolean(kartu) && /Wahyu/.test(kartu?.teks ?? ""));
    await setujui(kartu);
    cek("Pak Wahyu batal", (await pesanan(akun, "Wahyu", "2026-12-09"))[0]?.status === "batal");
    const hari = await ambilHariIni(akun, "2026-12-09");
    cek("web 9 Des tidak memuat Pak Wahyu", !hari.jadwal.some((j) => /Wahyu/.test(j.namaTampil)));
  }

  if (jalan("D1")) {
    skenario("D1 Web mengubah draf saat kartu WA menunggu -> kartu lama basi");
    const r = await tukar({ teks: "Bu Kartika pesan Snack Box 40 box Kamis 10 Des jam 9 ambil sendiri", diteruskan: true });
    const kartu = kartuDari(r.balasan)[0];
    const id = idDraf(kartu)!;
    const hasil = await ubahDraf(akun, id, { jamKirim: "10:00" });
    tulis(`  (web) PATCH draf jam 10:00 -> ${(hasil as { status?: string }).status ?? "ok"}`);
    const s = await setujui(kartu, "ketuk Setujui pada kartu lama");
    cek("kartu lama tidak langsung menyimpan", (await pesanan(akun, "Kartika")).length === 0, JSON.stringify(await pesanan(akun, "Kartika")));
    const baru = kartuDari(s.balasan)[0];
    cek("kartu terbaru dikirim ulang dengan jam 10.00", /10[.:]00/.test(baru?.teks ?? ""), s.balasan.map((b) => b.teks.slice(0, 70)).join("|"));
    if (baru) await setujui(baru, "ketuk Setujui pada kartu baru");
    cek("tersimpan jam 10:00", (await pesanan(akun, "Kartika"))[0]?.jam_kirim?.startsWith("10:00") === true);

    skenario("D2 Web memutus draf, lalu tombol WA ditekan");
    const r2 = await tukar({ teks: "Pak Joko pesan Paket A 10 box Jumat 11 Des jam 12 ambil sendiri", diteruskan: true });
    const k2 = kartuDari(r2.balasan)[0];
    const web = await putuskanDraf({ accountId: akun, draftId: idDraf(k2)!, aksi: "setujui" });
    tulis(`  (web) Setujui -> ${web.status}`);
    const s2 = await setujui(k2, "ketuk Setujui di WA setelah web");
    cek("tidak ganda setelah web menyetujui", (await pesanan(akun, "Joko")).length === 1);
    cek("WA menjelaskan sudah tersimpan", adaTeks(s2.balasan, /sudah tersimpan/i), s2.balasan.map((b) => b.teks.slice(0, 70)).join("|"));
    const r3 = await tukar({ teks: "Bu Yuli pesan Paket A 12 box Jumat 11 Des jam 13 ambil sendiri", diteruskan: true });
    const k3 = kartuDari(r3.balasan)[0];
    await putuskanDraf({ accountId: akun, draftId: idDraf(k3)!, aksi: "tolak" });
    const s3 = await setujui(k3, "ketuk Setujui di WA setelah web menolak");
    cek("draf yang ditolak web tidak tersimpan dari WA", (await pesanan(akun, "Yuli")).length === 0 && s3.balasan.length >= 1, s3.balasan.map((b) => b.teks.slice(0, 70)).join("|"));
  }

  if (jalan("D3")) {
    skenario("D3 Web mengubah/bayar/selesai/batal pesanan -> jawaban bot ikut");
    const [wulan] = await pesanan(akun, "Wulan", "2026-12-07");
    const menu = await kueri<{ id: string }>("SELECT id FROM public.menu_items WHERE account_id=$1 AND nama='Snack Box'", [akun]);
    await ubahPesanan(akun, wulan.id, { item: [{ menuItemId: menu[0].id, jumlah: 70 }], alasan: "tambah dari web" });
    await catatPembayaran(akun, wulan.id, { jumlah: 200000, tanggal: "2026-12-06" });
    const t = await tukar({ teks: "tagihan bu wulan" });
    const [w2] = await pesanan(akun, "Wulan", "2026-12-07");
    cek("DB: Snack Box 70, total 840.000, bayar 500.000", w2.item === "Snack Box 70" && w2.total === 840000 && w2.bayar === 500000, JSON.stringify(w2));
    cek("bot menyebut sisa Rp340.000", adaTeks(t.balasan, /340\.000/), t.balasan.map((b) => b.teks).join(" | ").slice(0, 300));
    const masak = await tukar({ teks: "besok masak apa aja?" });
    const hari = await ambilHariIni(akun, "2026-12-07");
    const totalWeb = hari.jadwal.reduce((n, j) => n + j.totalBox, 0);
    cek(`daftar masak bot = web (${totalWeb} box)`, adaTeks(masak.balasan, new RegExp(`\\b${totalWeb}\\b`)), masak.balasan.map((b) => b.teks).join(" | ").slice(0, 300));
    const [sinta] = await pesanan(akun, "Sinta", "2026-12-07");
    await batalkanPesanan(akun, sinta.id, { alasan: "uji" });
    const [darto] = await pesanan(akun, "Darto", "2026-12-06");
    await tandaiSelesai(akun, darto.id);
    const jual = await tukar({ teks: "penjualan bulan ini berapa?" });
    const web = await ambilPenjualan(akun);
    tulis(`  (web) penjualan: ${JSON.stringify(web).slice(0, 400)}`);
    cek("penjualan bot = web (omzet, uang masuk, belum dibayar)", [web.penjualan, web.uangMasuk, web.belumDibayar].every((n) => adaTeks(jual.balasan, new RegExp(formatUang(n).replace(/\./g, "\\.")))), `web=${web.penjualan}/${web.uangMasuk}/${web.belumDibayar}`);
    const belum = await tukar({ teks: "siapa yang belum bayar?" });
    const semua = await daftarPesanan(akun, { halaman: 1 } as never);
    tulis(`  (web) daftar pesanan: ${JSON.stringify(semua).slice(0, 300)}`);
    cek("jawaban belum bayar tidak memuat pesanan batal (Bu Sinta)", !adaTeks(belum.balasan, /Sinta/));
  }

  if (jalan("G1")) {
    skenario("G1 Tiga kartu menunggu (jendela berbeda): konteks balasan dan putusan");
    await bersihkanDraf(akun);
    const e = await tukar({ teks: "saya Bu Endang pesan Nasi Ayam Bakar 40 box untuk Rabu 9 Des jam 10, diambil sendiri", diteruskan: true });
    const h = await tukar({ teks: "Pak Hendro pesen Snack Box 60 box buat Kamis 10 Des jam 8 pagi, antar ke kantor kelurahan Condongcatur", diteruskan: true });
    const t = await tukar({ teks: "mbak Tika mau Paket A 15 box, Jumat 11 Des jam 12, ambil sendiri, sudah dp 200rb", diteruskan: true });
    const [kE, kH, kT] = [e, h, t].map((x) => kartuDari(x.balasan)[0]);
    cek("tiga kartu berbeda", new Set([kE, kH, kT].map(idDraf)).size === 3 && Boolean(kE && kH && kT));
    cek("Perlu dicek web memuat tiga draf", (await daftarDraf(akun)).filter((d) => [kE, kH, kT].some((k) => idDraf(k) === d.id)).length === 3);
    const ya = await tukar({ teks: "ya" }, "ketik ya saat 3 kartu menunggu");
    cek("\"ya\" saat banyak kartu tidak memutus kartu mana pun", (await menunggu(akun)).length === 3, `menunggu=${(await menunggu(akun)).length}; ${ya.balasan.map((b) => b.teks.slice(0, 60)).join("|")}`);
    await tukar({ teks: "jamnya jadi jam 9 ya", balasKe: kE?.wamid }, "balas (swipe) kartu Bu Endang");
    const jam = async (k: Keluar | undefined) => (await kueri<{ jam: string | null }>("SELECT data->'kirim'->>'jam' jam FROM public.drafts WHERE id=$1", [idDraf(k)]))[0]?.jam;
    cek("swipe ke kartu Bu Endang mengubah jam Bu Endang", (await jam(kE))?.startsWith("09") === true, `Endang=${await jam(kE)}`);
    cek("kartu mbak Tika (terbaru) tidak berubah", (await jam(kT))?.startsWith("12") === true, `Tika=${await jam(kT)}`);
    await tukar({ teks: "pak hendro jadinya 80 box" }, "koreksi menyebut nama, tanpa swipe");
    const [dH] = await kueri<{ item: string }>("SELECT data->>'item' item FROM public.drafts WHERE id=$1", [idDraf(kH)]);
    cek("koreksi bernama mengenai kartu Pak Hendro (80)", /"jumlah":\s*80/.test(dH?.item ?? ""), dH?.item?.slice(0, 120));
    cek("tidak ada draf baru yang tidak perlu", (await menunggu(akun)).length === 3, JSON.stringify(await menunggu(akun)));
  }

  if (jalan("H1")) {
    skenario("H1 Satu pesan berisi dua pesanan");
    const r = await tukar({ teks: "Rekap pesanan hari ini ya:\n1. Bu Asih Paket A 10 box Sabtu 12 Des jam 9 diambil\n2. Pak Tono Nasi Ayam Bakar 30 box Sabtu 12 Des jam 11 diantar ke Jl. Magelang km 5", diteruskan: false });
    const kartu = kartuDari(r.balasan);
    cek("dua pesanan tidak dilebur jadi satu kartu yang salah", kartu.length === 2 || (kartu.length === 0 && r.balasan.length >= 1), `kartu=${kartu.length}`);
  }

  if (jalan("F1")) {
    skenario("F1 Pagar webhook");
    const palsu = await masuk({ teks: "Bu Palsu pesan Paket A 100 box besok" }, { tandaTangan: "sha256=" + "0".repeat(64) });
    cek("tanda tangan salah ditolak 401", palsu.status === 401);
    const asing = await masuk({ dari: "6289900000009", teks: "Bu Asing pesan Paket A 100 box besok" });
    const [{ n }] = await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE isi ILIKE '%Bu Asing%'");
    cek("nomor tak terdaftar: 200 dan isi tidak disimpan", asing.status === 200 && Number(n) === 0);
    const wamid = "wamid.masuk.kembar-1";
    await masuk({ teks: "Bu Kembar pesan Paket A 11 box Sabtu 12 Des jam 10 ambil sendiri", wamid, diteruskan: true });
    await masuk({ teks: "Bu Kembar pesan Paket A 11 box Sabtu 12 Des jam 10 ambil sendiri", wamid, diteruskan: true });
    const b: Keluar[] = [];
    for (let i = 0; i < 2; i++) b.push(...await sapu());
    cetakBalasan(b);
    cek("webhook kembar (wamid sama) hanya satu kartu", kartuDari(b).length === 1, `kartu=${kartuDari(b).length}`);
    const stiker = await tukar({ jenisLain: "sticker" });
    cek("stiker dijawab petunjuk format", stiker.balasan.length === 1);
    const luar = await tukar({ teks: "buatkan kode python untuk menghitung faktorial" });
    cek("luar topik ditolak tanpa kartu", kartuDari(luar.balasan).length === 0 && luar.balasan.length === 1);
    const hi = await tukar({ teks: "hari ini" });
    cek("perintah hari ini dijawab", hi.balasan.length === 1 && /6 Des/.test(hi.balasan[0].teks));
  }

  await tutup();
  void getDb;
}

utama().catch((galat: unknown) => {
  console.error("Uji berhenti:", galat instanceof Error ? galat.stack : galat);
  process.exitCode = 1;
});
