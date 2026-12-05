// Jelajah 1: alur dasar, banyak pesanan sekaligus, banyak kartu menunggu.
// Pakai: DATABASE_URL=<lokal> node --env-file-if-exists=.env.local --import tsx scripts/uji-e2e/jelajah-1.ts [kode...]
import { ambilHariIni } from "@/lib/layanan/hari-ini";
import { daftarDraf } from "@/lib/layanan/draf";
import {
  cek, cetakBalasan, idAkun, idDraf, kartuDari, kueri, masuk, pasangWhatsAppTiruan, resetDemo, sapu, siapkanLingkungan,
  skenario, tukar, tulis, tutup, type Keluar,
} from "./alat";

siapkanLingkungan();
pasangWhatsAppTiruan();
const pilih = process.argv.slice(2);
const jalan = (kode: string) => !pilih.length || pilih.includes(kode);

type Pesanan = { id: string; nama_tampil: string; tanggal_kirim: string; jam_kirim: string | null; status: string; total: number; cara: string | null };
const pesananBernama = (akun: string, nama: string) => kueri<Pesanan>(
  "SELECT id, nama_tampil, tanggal_kirim::text, jam_kirim::text, status, total, cara FROM public.orders WHERE account_id=$1 AND nama_tampil ILIKE $2 ORDER BY created_at", [akun, `%${nama}%`]);
const drafMenunggu = (akun: string) => kueri<{ id: string; jenis: string; nama: string | null; kartu: boolean }>(
  "SELECT id, jenis, data->'pelanggan'->>'nama' nama, kartu_wa_id IS NOT NULL kartu FROM public.drafts WHERE account_id=$1 AND status='menunggu' AND nomor_wa IS NOT NULL ORDER BY created_at", [akun]);

async function utama() {
  await resetDemo();
  const akun = await idAkun();

  if (jalan("A1")) {
    skenario("A1 Pesanan teks diteruskan -> kartu -> Setujui -> web");
    const a = await tukar({ teks: "Bu, saya Bu Hartini mau pesan Paket A 30 box buat Selasa 8 Des jam 11 siang, diantar ke Jl. Kaliurang km 7 no 12 ya. Bayar nanti pas diantar", diteruskan: true });
    const kartu = kartuDari(a.balasan);
    cek("tepat satu kartu", kartu.length === 1, `kartu=${kartu.length}`);
    cek("kartu punya tombol Setujui/Ubah/Tolak", kartu[0]?.tombol.length === 3, "");
    const draf = idDraf(kartu[0]);
    const web = await daftarDraf(akun);
    cek("draf muncul di Perlu dicek web", web.some((d) => d.id === draf));
    cek("belum ada pesanan sebelum Setujui", (await pesananBernama(akun, "Hartini")).length === 0);
    const s = await tukar({ tombol: `setujui:${draf}`, balasKe: kartu[0]?.wamid });
    const pes = await pesananBernama(akun, "Hartini");
    cek("pesanan tersimpan sekali", pes.length === 1, JSON.stringify(pes));
    cek("tanggal 8 Des, jam 11, diantar, total 1.050.000", pes[0]?.tanggal_kirim === "2026-12-08" && pes[0]?.jam_kirim?.startsWith("11:00") && pes[0]?.cara === "diantar" && pes[0]?.total === 1050000, JSON.stringify(pes[0]));
    const pemilik = s.balasan.find((b) => /tersimpan/i.test(b.teks));
    const pelanggan = s.balasan.find((b) => /sudah kami catat/i.test(b.teks));
    cek("balasan tersimpan untuk pemilik + teks pelanggan terpisah tanpa tautan", s.balasan.length === 2 && Boolean(pemilik) && Boolean(pelanggan) && !/https?:/.test(pelanggan?.teks ?? "x http://"), `n=${s.balasan.length}`);
    const hari = await ambilHariIni(akun, "2026-12-08");
    cek("jadwal web 8 Des memuat Bu Hartini", hari.jadwal.some((j) => /Hartini/.test(j.namaTampil)));
    const s2 = await tukar({ tombol: `setujui:${draf}`, balasKe: kartu[0]?.wamid }, "ketuk Setujui lagi");
    cek("ketukan kedua tidak menggandakan pesanan", (await pesananBernama(akun, "Hartini")).length === 1);
    cek("ketukan kedua dijawab (tidak diam)", s2.balasan.length >= 1);
  }

  if (jalan("B1")) {
    skenario("B1 Tiga pesanan pelanggan berbeda diteruskan sekaligus (satu jendela)");
    await masuk({ teks: "Assalamualaikum bu, saya Bu Endang pesan Nasi Ayam Bakar 40 box untuk Rabu 9 Des jam 10, diambil sendiri", diteruskan: true });
    await masuk({ teks: "Bu Sari, Pak Hendro pesen Snack Box 60 box buat Kamis 10 Des jam 8 pagi, antar ke kantor kelurahan Condongcatur", diteruskan: true });
    await masuk({ teks: "mbak Tika mau Paket A 15 box, Jumat 11 Des jam 12, ambil sendiri, sudah dp 200rb", diteruskan: true });
    const balasan: Keluar[] = [];
    for (let i = 0; i < 4; i++) balasan.push(...await sapu());
    cetakBalasan(balasan);
    const kartu = kartuDari(balasan);
    cek("tiga kartu terpisah", kartu.length === 3, `kartu=${kartu.length}`);
    const menunggu = await drafMenunggu(akun);
    tulis(`  draf menunggu: ${JSON.stringify(menunggu)}`);
    cek("tiga draf menunggu dengan nama berbeda", ["Endang", "Hendro", "Tika"].every((n) => menunggu.some((d) => d.nama?.includes(n))));
    cek("Perlu dicek web memuat ketiganya", ["Endang", "Hendro", "Tika"].every((n) => JSON.stringify(menunggu).includes(n)));

    skenario("B2 Banyak kartu menunggu: jawaban dan putusan harus mengenai kartu yang benar");
    const kEndang = kartu.find((k) => /Endang/.test(k.teks));
    const kHendro = kartu.find((k) => /Hendro/.test(k.teks));
    const kTika = kartu.find((k) => /Tika/.test(k.teks));
    if (kEndang && kHendro && kTika) {
      const ya = await tukar({ teks: "ya" }, "ketik ya saat 3 kartu menunggu");
      cek("\"ya\" tanpa menunjuk kartu tidak menyimpan apa pun", (await drafMenunggu(akun)).length === 3 && ya.balasan.length >= 1, `menunggu=${(await drafMenunggu(akun)).length}`);
      const jawab = await tukar({ teks: "jamnya jadi jam 9 ya", balasKe: kEndang.wamid }, "balas (swipe) kartu Bu Endang");
      const [dE] = await kueri<{ jam: string | null }>("SELECT data->'kirim'->>'jam' jam FROM public.drafts WHERE id=$1", [idDraf(kEndang)]);
      const [dT] = await kueri<{ jam: string | null }>("SELECT data->'kirim'->>'jam' jam FROM public.drafts WHERE id=$1", [idDraf(kTika)]);
      cek("balasan swipe mengubah kartu Bu Endang (jam 09)", Boolean(dE?.jam?.startsWith("09")), `jam Endang=${dE?.jam}`);
      cek("kartu mbak Tika tidak ikut berubah", Boolean(dT?.jam?.startsWith("12")), `jam Tika=${dT?.jam}`);
      void jawab;
      const tengah = await tukar({ tombol: `setujui:${idDraf(kHendro)}`, balasKe: kHendro.wamid }, "ketuk Setujui pada kartu Pak Hendro (tengah)");
      cek("Pak Hendro tersimpan", (await pesananBernama(akun, "Hendro")).length === 1 && tengah.balasan.some((b) => /tersimpan/i.test(b.teks)));
      cek("dua kartu lain tetap menunggu", (await drafMenunggu(akun)).length === 2);
      const tolak = await tukar({ tombol: `tolak:${idDraf(kTika)}`, balasKe: kTika.wamid }, "ketuk Tolak pada kartu mbak Tika");
      cek("mbak Tika dibuang, tidak jadi pesanan", (await pesananBernama(akun, "Tika")).length === 0 && tolak.balasan.length >= 1);
      const sisa = await drafMenunggu(akun);
      cek("tersisa hanya kartu Bu Endang", sisa.length === 1 && Boolean(sisa[0].nama?.includes("Endang")), JSON.stringify(sisa));
    } else cek("ketiga kartu dikenali untuk B2", false, "kartu tidak lengkap, B2 dilewati");
  }

  if (jalan("B3")) {
    skenario("B3 Satu pesanan dikirim terpotong dalam tiga pesan (satu jendela)");
    await masuk({ teks: "bu saya Bu Lestari mau pesen ya", diteruskan: true });
    await masuk({ teks: "tumpeng mini 12 porsi", diteruskan: true });
    await masuk({ teks: "buat sabtu 12 des jam 4 sore, diambil", diteruskan: true });
    const balasan: Keluar[] = [];
    for (let i = 0; i < 3; i++) balasan.push(...await sapu());
    cetakBalasan(balasan);
    const kartu = kartuDari(balasan);
    cek("satu kartu gabungan", kartu.length === 1, `kartu=${kartu.length}`);
    cek("kartu memuat nama, 12 porsi, Sabtu 12 Des, 16.00", /Lestari/.test(kartu[0]?.teks ?? "") && /12/.test(kartu[0]?.teks ?? "") && /12 Des/.test(kartu[0]?.teks ?? "") && /16[.:]00/.test(kartu[0]?.teks ?? ""));
  }

  if (jalan("B4")) {
    skenario("B4 Pesanan kedua masuk saat kartu pertama masih menunggu (jendela berbeda)");
    const satu = await tukar({ teks: "Pak Yanto pesan Paket A 20 box Senin 14 Des jam 10 diantar ke Jl. Palagan 45", diteruskan: true });
    const dua = await tukar({ teks: "Bu Murni pesen nasi ayam bakar 25 box, Senin 14 Des jam 11, ambil sendiri", diteruskan: true });
    const k1 = kartuDari(satu.balasan)[0];
    const k2 = kartuDari(dua.balasan)[0];
    cek("pesanan kedua mendapat kartu sendiri", Boolean(k2) && idDraf(k2) !== idDraf(k1), `k2=${idDraf(k2)}`);
    const [d1] = await kueri<{ nama: string | null; item: string }>("SELECT data->'pelanggan'->>'nama' nama, data->>'item' item FROM public.drafts WHERE id=$1", [idDraf(k1)]);
    cek("kartu Pak Yanto tidak tertimpa", Boolean(d1?.nama?.includes("Yanto")) && /Paket A/.test(d1?.item ?? ""), JSON.stringify(d1));
    const lama = await tukar({ tombol: `setujui:${idDraf(k1)}`, balasKe: k1?.wamid }, "Setujui kartu lama (Pak Yanto)");
    cek("kartu lama tetap bisa disetujui", (await pesananBernama(akun, "Yanto")).length === 1, lama.balasan.map((b) => b.teks.slice(0, 60)).join(" | "));
  }

  await tutup();
}

utama().catch(async (galat: unknown) => {
  console.error("Uji berhenti:", galat instanceof Error ? galat.stack : galat);
  process.exitCode = 1;
});
