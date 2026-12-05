// Jelajah 4: nomor tim, pesan campuran sekaligus, suara, kartu versi lama, balapan web vs WhatsApp, Tambah web.
import { readFile } from "node:fs/promises";
import { getDb } from "@/lib/db";
import { daftarDraf } from "@/lib/layanan/draf";
import { tambahNomorAkunDemo } from "@/lib/layanan/nomor-akun";
import { tandaiSelesai } from "@/lib/layanan/pesanan-selesai";
import { tambahDariTeks } from "@/lib/layanan/tambah";
import { putuskanDraf } from "@/lib/proses/setujui";
import {
  cek, cetakBalasan, idAkun, idDraf, kartuDari, kueri, masuk, pasangWhatsAppTiruan, PEMILIK, resetDemo, sapu,
  siapkanLingkungan, skenario, tukar, tulis, tutup, type Keluar,
} from "./alat";

siapkanLingkungan();
pasangWhatsAppTiruan();
const pilih = process.argv.slice(2);
const jalan = (kode: string) => !pilih.length || pilih.includes(kode);
const MEDIA = process.env.UJI_MEDIA ?? "";
const TIM = "6281200000002";

type Pesanan = { id: string; nama_tampil: string; tanggal_kirim: string; jam_kirim: string | null; status: string; total: number; bayar: number; item: string };
const pesanan = (akun: string, nama: string, tanggal?: string) => kueri<Pesanan>(
  `SELECT o.id, o.nama_tampil, o.tanggal_kirim::text, o.jam_kirim::text, o.status, o.total,
     COALESCE((SELECT sum(jumlah) FROM public.payments p WHERE p.order_id=o.id),0)::int bayar,
     (SELECT string_agg(nama_menu||' '||jumlah, ' + ' ORDER BY nama_menu) FROM public.order_items i WHERE i.order_id=o.id) item
   FROM public.orders o WHERE account_id=$1 AND nama_tampil ILIKE $2 AND ($3::text IS NULL OR tanggal_kirim::text=$3) ORDER BY created_at`,
  [akun, `%${nama}%`, tanggal ?? null]);
const menunggu = (akun: string) => kueri<{ id: string; jenis: string; nama: string | null; nomor_wa: string | null }>(
  "SELECT id, jenis, data->'pelanggan'->>'nama' nama, nomor_wa FROM public.drafts WHERE account_id=$1 AND status='menunggu' ORDER BY created_at", [akun]);
const setujui = (kartu: Keluar | undefined, label = "ketuk Setujui", dari?: string) =>
  tukar({ tombol: `setujui:${idDraf(kartu)}`, balasKe: kartu?.wamid, ...(dari ? { dari } : {}) }, label);
const adaTeks = (balasan: Keluar[], pola: RegExp) => balasan.some((b) => pola.test(b.teks));
const ringkas = (balasan: Keluar[]) => balasan.map((b) => b.teks.replace(/\n/g, " / ").slice(0, 110)).join(" | ");
const sapuSemua = async (kali = 4) => {
  const b: Keluar[] = [];
  for (let i = 0; i < kali; i++) b.push(...await sapu());
  cetakBalasan(b);
  return b;
};

async function utama() {
  await resetDemo();
  const akun = await idAkun();
  const { sequelize, model } = getDb();

  if (jalan("K1")) {
    skenario("K1 Nomor tim: kartu dan putusan per pengirim");
    await tambahNomorAkunDemo(sequelize, model, TIM, "Tim uji");
    const t = await tukar({ dari: TIM, teks: "Bu Ida pesan Paket A 14 box Sabtu 12 Des jam 10 ambil sendiri", diteruskan: true }, "dari nomor tim");
    const kT = kartuDari(t.balasan)[0];
    cek("kartu dikirim ke nomor tim, bukan pemilik", Boolean(kT) && kT.ke === TIM, `ke=${kT?.ke}`);
    const ya = await tukar({ teks: "ya" }, "pemilik mengetik ya (tidak punya kartu)");
    cek("\"ya\" dari nomor lain tidak menyetujui kartu tim", (await pesanan(akun, "Ida")).length === 0, ringkas(ya.balasan));
    cek("draf tim tampil di Perlu dicek web", (await daftarDraf(akun)).some((d) => d.id === idDraf(kT)));
    const s = await setujui(kT, "tim mengetuk Setujui", TIM);
    cek("tim menyetujui kartunya sendiri, balasan ke nomor tim", (await pesanan(akun, "Ida")).length === 1 && s.balasan.every((b) => b.ke === TIM), ringkas(s.balasan));
    const hi = await tukar({ teks: "hari ini" }, "pemilik");
    cek("balasan pemilik tetap ke nomor pemilik", hi.balasan.every((b) => b.ke === PEMILIK));
  }

  if (jalan("K2")) {
    skenario("K2 Campuran dalam satu jendela: pesanan baru + kabar bayar + pertanyaan");
    await masuk({ teks: "Bu Tari pesan Snack Box 45 box Kamis 10 Des jam 8 ambil sendiri", diteruskan: true });
    await masuk({ teks: "bu wulan sudah transfer sisanya 300rb ya, lunas", diteruskan: true });
    await masuk({ teks: "besok masak apa aja?" });
    const b = await sapuSemua();
    const kartu = kartuDari(b);
    cek("kartu pesanan baru Bu Tari", kartu.some((k) => /Tari/.test(k.teks) && /45/.test(k.teks)), ringkas(b));
    cek("kartu pembayaran Bu Wulan", kartu.some((k) => /Wulan/.test(k.teks) && /300\.000/.test(k.teks)), ringkas(b));
    cek("pertanyaan daftar masak dijawab", adaTeks(b, /7 Des/), ringkas(b));
    cek("tidak ada kartu berlebih", kartu.length === 2, `kartu=${kartu.length}`);
  }

  if (jalan("K3")) {
    skenario("K3 Enam pesanan diteruskan sekaligus");
    const nama = ["Ani", "Budi", "Citra", "Dodi", "Eka", "Fajar"];
    for (const [i, n] of nama.entries()) {
      await masuk({ teks: `${i % 2 ? "Pak" : "Bu"} ${n} pesan Paket A ${10 + i} box Selasa 15 Des jam ${8 + i} ambil sendiri`, diteruskan: true });
    }
    const b = await sapuSemua(5);
    const kartu = kartuDari(b);
    cek("enam kartu, satu per pelanggan", kartu.length === 6 && nama.every((n) => kartu.filter((k) => new RegExp(`\\b${n}\\b`).test(k.teks)).length === 1), `kartu=${kartu.length}`);
    cek("jumlah tiap kartu benar", nama.every((n, i) => kartu.some((k) => new RegExp(`\\b${n}\\b`).test(k.teks) && new RegExp(`\\b${10 + i}\\b`).test(k.teks))));
    const ketiga = kartu.find((k) => /Citra/.test(k.teks));
    await setujui(ketiga, "Setujui kartu ke-3 (Bu Citra)");
    cek("hanya Bu Citra tersimpan", (await pesanan(akun, "Citra")).length === 1 && (await menunggu(akun)).filter((d) => nama.some((n) => d.nama?.includes(n))).length === 5);
  }

  if (jalan("K4")) {
    skenario("K4 Pesanan dengan dua menu dan DP bukan \"banyak pesanan\"");
    const r = await tukar({ teks: "Bu Yanti pesan Paket A 20 box sama Snack Box 30 box, Sabtu 12 Des jam 10, diantar ke Jl. Solo km 8. DP 500rb sudah saya transfer", diteruskan: true });
    const k = kartuDari(r.balasan)[0];
    cek("satu kartu dengan dua menu", kartuDari(r.balasan).length === 1 && /Paket A/.test(k?.teks ?? "") && /Snack Box/.test(k?.teks ?? ""), ringkas(r.balasan));
    await setujui(k);
    const [p] = await pesanan(akun, "Yanti");
    cek("total 1.060.000, DP 500.000", p?.total === 1060000 && p?.bayar === 500000, JSON.stringify(p));
  }

  if (jalan("K5") && MEDIA) {
    skenario("K5 Suara: pesanan, koreksi, lalu \"setujui\" lewat suara");
    const wav = async (nama: string) => new Uint8Array(await readFile(`${MEDIA}/${nama}.wav`));
    for (const d of await menunggu(akun)) await kueri("UPDATE public.drafts SET status='ditolak', ditolak_pada=now() WHERE id=$1 RETURNING id", [d.id]);
    const p = await tukar({ suara: await wav("pesanan"), mime: "audio/wav", diteruskan: true }, "pesan suara pelanggan");
    const k = kartuDari(p.balasan)[0];
    cek("pesan suara jadi kartu Bu Marni 35 box Jumat 11 Des jam 11", /Marni/.test(k?.teks ?? "") && /35/.test(k?.teks ?? "") && /11 Des/.test(k?.teks ?? "") && /11[.:]00/.test(k?.teks ?? ""), ringkas(p.balasan));
    cek("kartu dari suara ditandai cek ulang", /suara/i.test(k?.teks ?? ""));
    const kor = await tukar({ suara: await wav("koreksi"), mime: "audio/wav" }, "koreksi suara: jam dua siang");
    const k2 = kartuDari(kor.balasan)[0];
    cek("koreksi suara mengubah jam jadi 14.00 pada kartu yang sama", idDraf(k2) === idDraf(k) && /14[.:]00/.test(k2?.teks ?? ""), ringkas(kor.balasan));
    const lama = await tukar({ teks: "ya", balasKe: k?.wamid }, "ketik ya membalas kartu versi LAMA (jam 11)");
    cek("\"ya\" pada kartu versi lama tidak menyimpan isi baru", (await pesanan(akun, "Marni")).length === 0, ringkas(lama.balasan));
    const terbaru = kartuDari(lama.balasan).at(-1) ?? k2;
    const s = await tukar({ suara: await wav("setujui"), mime: "audio/wav" }, "suara: setujui");
    cek("suara \"setujui\" menyimpan pesanan jam 14.00", (await pesanan(akun, "Marni"))[0]?.jam_kirim?.startsWith("14:00") === true, ringkas(s.balasan));
    void terbaru;
  }

  if (jalan("K6")) {
    skenario("K6 Balapan web vs WhatsApp pada Postgres nyata");
    let galat = 0;
    let ganda = 0;
    for (let i = 0; i < 4; i++) {
      const r = await tukar({ teks: `Bu Lomba${i} pesan Paket A ${10 + i} box Rabu 16 Des jam 9 ambil sendiri`, diteruskan: true });
      const id = idDraf(kartuDari(r.balasan)[0])!;
      const hasil = await Promise.allSettled([
        putuskanDraf({ accountId: akun, draftId: id, aksi: "setujui" }),
        putuskanDraf({ accountId: akun, draftId: id, aksi: "setujui" }),
        putuskanDraf({ accountId: akun, draftId: id, aksi: "tolak" }),
      ]);
      galat += hasil.filter((h) => h.status === "rejected").length;
      const n = (await pesanan(akun, `Lomba${i}`)).length;
      if (n > 1) ganda += 1;
    }
    cek("setujui ganda + tolak bersamaan: tanpa galat dan tanpa pesanan ganda", galat === 0 && ganda === 0, `galat=${galat} ganda=${ganda}`);

    let macet = 0;
    for (let i = 0; i < 4; i++) {
      const [dewi] = await pesanan(akun, "Dewi", "2026-12-06");
      await kueri("UPDATE public.orders SET status='aktif' WHERE id=$1 RETURNING id", [dewi.id]);
      const ubah = await tukar({ teks: "mbak dewi snack box nya jadi 20 ya" }, "kartu ubah");
      const selesai = await tukar({ teks: "pesanan mbak dewi sudah diambil" }, "kartu selesai");
      const idUbah = idDraf(kartuDari(ubah.balasan)[0]);
      const idSelesai = idDraf(kartuDari(selesai.balasan)[0]);
      if (!idUbah || !idSelesai) { tulis(`  (lewati putaran ${i}: kartu tidak lengkap)`); continue; }
      const hasil = await Promise.allSettled([
        tandaiSelesai(akun, dewi.id),
        putuskanDraf({ accountId: akun, draftId: idSelesai, aksi: "setujui" }),
        putuskanDraf({ accountId: akun, draftId: idUbah, aksi: "setujui" }),
      ]);
      macet += hasil.filter((h) => h.status === "rejected" && /deadlock|40P01/i.test(String((h as PromiseRejectedResult).reason))).length;
      tulis(`  putaran ${i}: ${hasil.map((h) => h.status === "fulfilled" ? (h.value as { status?: string }).status ?? "ok" : `galat:${String((h as PromiseRejectedResult).reason).slice(0, 60)}`).join(", ")}`);
      for (const d of await menunggu(akun)) await kueri("UPDATE public.drafts SET status='ditolak', ditolak_pada=now() WHERE id=$1 RETURNING id", [d.id]);
    }
    cek("tandai selesai (web) + Setujui selesai + Setujui ubah bersamaan: tanpa deadlock", macet === 0, `deadlock=${macet}`);
    const [dewi] = await pesanan(akun, "Dewi", "2026-12-06");
    cek("keadaan akhir Mbak Dewi konsisten (selesai)", dewi.status === "selesai", JSON.stringify(dewi));
  }

  if (jalan("K7")) {
    skenario("K7 Tambah lewat web lalu WhatsApp");
    const web = await tambahDariTeks(akun, "Bu Retno pesan Paket A 16 box Kamis 17 Des jam 10 ambil sendiri");
    tulis(`  (web) Tambah -> ${JSON.stringify(web)}`);
    const drafWeb = (await menunggu(akun)).find((d) => d.nama?.includes("Retno"));
    cek("draf web tanpa nomor WhatsApp, tampil di Perlu dicek", Boolean(drafWeb) && drafWeb?.nomor_wa === null && (await daftarDraf(akun)).some((d) => d.id === drafWeb?.id));
    const ya = await tukar({ teks: "ya" }, "pemilik mengetik ya di WhatsApp");
    cek("\"ya\" di WhatsApp tidak menyetujui draf web", (await pesanan(akun, "Retno")).length === 0, ringkas(ya.balasan));
    const belum = await tukar({ teks: "yang belum dicek apa aja?" });
    cek("bot menyebut draf web dalam daftar belum dicek", adaTeks(belum.balasan, /Retno/), ringkas(belum.balasan));
    if (drafWeb) await putuskanDraf({ accountId: akun, draftId: drafWeb.id, aksi: "setujui" });
    const hari = await tukar({ teks: "jadwal 17 des?" });
    cek("setelah disetujui di web, bot menyebut Bu Retno 17 Des", adaTeks(hari.balasan, /Retno/), ringkas(hari.balasan));
  }

  if (jalan("K8")) {
    skenario("K8 Balasan pada kartu yang sudah disetujui");
    const r = await tukar({ teks: "Bu Salma pesan Paket A 12 box Jumat 18 Des jam 10 ambil sendiri", diteruskan: true });
    const k = kartuDari(r.balasan)[0];
    await setujui(k);
    const kor = await tukar({ teks: "jamnya ganti jam 2 siang ya", balasKe: k?.wamid }, "membalas kartu yang sudah disetujui");
    const kartu = kartuDari(kor.balasan)[0];
    cek("koreksi pada kartu tersimpan menjadi kartu perubahan pesanan itu (atau penjelasan jelas)", (Boolean(kartu) && /Salma/.test(kartu.teks) && /14[.:]00/.test(kartu.teks)) || adaTeks(kor.balasan, /sudah tersimpan|Salma/i), ringkas(kor.balasan));
    cek("pesanan tidak berubah sebelum Setujui", (await pesanan(akun, "Salma"))[0]?.jam_kirim?.startsWith("10:00") === true);
    const [nama] = await kueri<{ nama: string | null }>("SELECT data->'pelanggan'->>'nama' nama FROM public.drafts WHERE id=$1", [idDraf(kartu)]);
    cek("kartu perubahan membawa nama pesanan (bukan tanpa nama)", /Salma/.test(nama?.nama ?? ""), `nama=${nama?.nama}`);
    await setujui(kartu);
    cek("setelah Setujui, jam jadi 14:00", (await pesanan(akun, "Salma"))[0]?.jam_kirim?.startsWith("14:00") === true, JSON.stringify((await pesanan(akun, "Salma"))[0]));
  }

  if (jalan("K9")) {
    skenario("K9 Koreksi berlapis pada kartu tersimpan, lalu Setujui; lunas lewat web");
    const r = await tukar({ teks: "Bu Wening pesan Paket A 12 box Jumat 18 Des jam 10 ambil sendiri", diteruskan: true });
    const k = kartuDari(r.balasan)[0];
    await setujui(k);
    const satu = await tukar({ teks: "jumlahnya jadi 15 box ya", balasKe: k?.wamid }, "geser kartu tersimpan: jumlah");
    const k1 = kartuDari(satu.balasan)[0];
    const dua = await tukar({ teks: "jamnya jadi jam 11", balasKe: k1?.wamid }, "geser kartu perubahan: jam");
    const k2 = kartuDari(dua.balasan).at(-1) ?? k1;
    const s = await setujui(k2, "Setujui kartu perubahan berlapis");
    const [p] = await pesanan(akun, "Wening");
    cek("koreksi berlapis tersimpan: 15 box jam 11.00", p?.item === "Paket A 15" && p?.jam_kirim?.startsWith("11:00") === true, `${JSON.stringify(p)} | ${ringkas(s.balasan)}`);
    if (p) {
      const lunas = await tukar({ teks: "bu wening sudah lunas" }, "kabar lunas 1");
      const kl = kartuDari(lunas.balasan)[0];
      if (kl) await setujui(kl);
      const lagi = await tambahDariTeks(akun, "Bu Wening sudah lunas");
      cek("kabar lunas ulang di Tambah web tidak membuat draf", (lagi as { status: string }).status === "tanpa_sasaran" || (lagi as { status: string }).status === "bukan_pesanan", JSON.stringify(lagi).slice(0, 160));
    }
  }

  await tutup();
}

utama().catch((galat: unknown) => {
  console.error("Uji berhenti:", galat instanceof Error ? galat.stack : galat);
  process.exitCode = 1;
});
