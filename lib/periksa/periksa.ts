// Pemeriksaan program setelah AI (Spek 03, nomor 2 sampai 8). Fungsi murni.
import type { BagianHari, Draf, EkstraksiV1 } from "@/lib/kontrak";
import { bacaAngka } from "./angka";
import { periksaBatas } from "./batas";
import { cariGanda, type DrafMenunggu } from "./ganda";
import { cariMenu, terapkanPerubahan, totalItem, type MenuAktif } from "./perubahan";
import { cariSasaran, type PesananAktif } from "./sasaran";
import { hariDari, hariDisebut, tanggalJakarta } from "./tanggal";

export type Pemeriksaan = Draf["pemeriksaan"][number];

export type MasukanPeriksa = {
  ekstraksi: EkstraksiV1;
  /** Seluruh teks pesan draf ini, termasuk jawaban sebelumnya. */
  teks?: string | null;
  transkrip?: string | null;
  menu: MenuAktif[];
  pesananAktif: PesananAktif[];
  /** Draf menunggu milik akun yang sama, untuk peringatan ganda. */
  drafMenunggu?: DrafMenunggu[];
  /** ID draf yang sedang diperiksa, dikecualikan dari pembanding ganda. */
  drafId?: string | null;
  sekarang: Date;
};

export type HasilPeriksa = {
  data: EkstraksiV1;
  pemeriksaan: Pemeriksaan[];
  pertanyaan: string[];
  saran: Draf["saran"];
  orderId: string | null;
};

const JAM_SARAN: Record<BagianHari, string> = {
  pagi: "08:00",
  siang: "11:00",
  sore: "15:00",
  malam: "18:00",
};

// Urutan tanya: sasaran, lalu item, tanggal, nama, jam, cara atau alamat, pembayaran.
const URUTAN = { sasaran: 0, item: 1, tanggal: 2, nama: 3, jam: 4, kirim: 5, bayar: 6 };

/** Saran jam dari bagian hari bila jam belum disebut. Dipakai juga saat Setujui. */
export function saranJam(kirim: EkstraksiV1["kirim"]): string | null {
  return kirim.jam === null && kirim.bagian_hari ? JAM_SARAN[kirim.bagian_hari] : null;
}

// Jam samar tetap ditanyakan agar balasan "jam 4" dikenali sebagai jawaban draf.
const tanyaBagianHari = (bagian: BagianHari) => `${bagian[0].toUpperCase()}${bagian.slice(1)} jam berapa?`;

const padatkan = (teks: string) => teks.toLowerCase().replace(/\s+/g, "");
const kosongkan = (teks: string | null) => teks?.trim() || null;

export function periksa(masukan: MasukanPeriksa): HasilPeriksa {
  const { menu, pesananAktif, sekarang } = masukan;
  const data: EkstraksiV1 = structuredClone(masukan.ekstraksi);
  data.transkrip = kosongkan(data.transkrip) ?? kosongkan(masukan.transkrip ?? null);
  data.pelanggan.nama = kosongkan(data.pelanggan.nama);
  data.kirim.alamat = kosongkan(data.kirim.alamat);
  // Batas panjang isian: nilai dipotong di sini, kegagalannya dicatat di bawah.
  const batas = periksaBatas(data);
  Object.assign(data, batas.data);

  if (data.intent === "bukan_pesanan") {
    data.pertanyaan = [];
    return { data, pemeriksaan: [], pertanyaan: [], saran: {}, orderId: null };
  }

  const baru = data.intent === "pesanan_baru";
  const ubah = data.intent === "ubah";
  const pemeriksaan = new Map<string, Pemeriksaan>();
  const tanya: { urutan: number; teks: string }[] = [];
  const saran: Draf["saran"] = {};

  // Kegagalan pertama pada satu kolom dipertahankan.
  const gagal = (kolom: string, pesan: string) => {
    if (pemeriksaan.get(kolom)?.lulus !== false) pemeriksaan.set(kolom, { kolom, lulus: false, pesan });
  };
  const lulus = (kolom: string, pesan: string) => {
    if (!pemeriksaan.has(kolom)) pemeriksaan.set(kolom, { kolom, lulus: true, pesan });
  };
  const bertanya = (urutan: number, teks: string) => tanya.push({ urutan, teks });

  // Kegagalan batas dicatat lebih dulu agar tidak tertimpa.
  for (const t of batas.temuan) {
    gagal(t.kolom, t.pesan);
    bertanya(URUTAN[t.tanya.jenis], t.tanya.teks);
  }

  // 2. Bukti harus ada di teks atau transkrip.
  const sumber = [masukan.teks, masukan.transkrip, data.transkrip]
    .filter((s): s is string => Boolean(s))
    .map(padatkan);
  const cekBukti = (kolom: string, bukti: string | null, adaNilai: boolean) => {
    if (!adaNilai) return;
    if (bukti?.trim() && sumber.some((s) => s.includes(padatkan(bukti)))) return;
    gagal(kolom, "Isian ini tidak ditemukan di pesan.");
  };
  cekBukti("pelanggan.nama", data.pelanggan.bukti, data.pelanggan.nama !== null);
  data.item.forEach((item, i) => cekBukti(`item.${i}.bukti`, item.bukti, true));
  const { kirim, bayar } = data;
  cekBukti("kirim", kirim.bukti, [kirim.tanggal, kirim.jam, kirim.bagian_hari, kirim.cara, kirim.alamat].some((v) => v !== null));
  cekBukti("bayar", bayar.bukti, bayar.status !== null || bayar.nominal !== null);

  // 6. Angka yang ditulis dengan kata di bukti harus sama dengan isian.
  const cekAngka = (kolom: string, bukti: string | null, nilai: number | null) => {
    if (nilai === null || !bukti) return;
    const angka = bacaAngka(bukti);
    if (!angka.some((a) => a.kata)) return;
    if (angka.some((a) => a.nilai === Math.abs(nilai))) lulus(kolom, "Angka cocok dengan pesan.");
    else gagal(kolom, "Angka di pesan berbeda dengan isian.");
  };

  // 3 dan 4. Menu dan jumlah.
  if (baru || ubah) {
    data.item.forEach((item, i) => {
      // Sebutan asli pelanggan disimpan di `teks`, dipakai saat bertanya.
      const sebutan = kosongkan(item.teks) ?? kosongkan(item.menu);
      const cocok = cariMenu(item.menu, menu) ?? cariMenu(item.teks, menu);
      item.menu = cocok?.nama ?? null;
      item.teks = sebutan;
      // Pada "ubah", item tanpa sebutan menu merujuk item tunggal di pesanan lama.
      const merujukLama = ubah && !sebutan;
      if (cocok) lulus(`item.${i}.menu`, "Menu ada di daftar.");
      else if (!merujukLama) {
        gagal(`item.${i}.menu`, "Menu tidak ada di daftar.");
        bertanya(URUTAN.item, sebutan ? `"${sebutan}" itu menu yang mana?` : "Menu yang mana?");
      }

      if (item.jumlah !== null && item.jumlah <= 0) item.jumlah = null;
      const adaSelisih = ubah && item.selisih !== null && item.selisih !== 0;
      if (item.jumlah === null && !adaSelisih) {
        gagal(`item.${i}.jumlah`, "Jumlah belum jelas.");
        const label = cocok?.nama ?? sebutan ?? "Pesanannya";
        bertanya(URUTAN.item, `${label} berapa ${cocok?.satuan ?? "box"}?`);
      } else {
        cekAngka(`item.${i}.jumlah`, item.bukti, item.jumlah ?? item.selisih);
        lulus(`item.${i}.jumlah`, "Jumlah terisi.");
      }
    });
    if (baru && data.item.length === 0) {
      gagal("item", "Pesanan belum disebut.");
      bertanya(URUTAN.item, "Pesan apa dan berapa?");
    }
  }

  // 5. Tanggal tidak lampau dan cocok dengan nama hari.
  const tanyaTanggal = () =>
    bertanya(URUTAN.tanggal, kirim.cara === "diambil" ? "Diambil tanggal berapa?" : "Dikirim tanggal berapa?");
  if (kirim.tanggal !== null) {
    // Pada "ubah", frasa bisa menyebut hari lama dan hari baru sekaligus.
    const hari = hariDisebut(kirim.frasa_tanggal ?? "");
    if (kirim.tanggal < tanggalJakarta(sekarang)) {
      gagal("kirim.tanggal", "Tanggal sudah lewat.");
      kirim.tanggal = null;
      tanyaTanggal();
    } else if (hari.length > 0 && !hari.includes(hariDari(kirim.tanggal))) {
      gagal("kirim.tanggal", "Nama hari tidak cocok dengan tanggal.");
      kirim.tanggal = null;
      tanyaTanggal();
    } else {
      lulus("kirim.tanggal", "Tanggal sesuai.");
    }
  } else if (baru) {
    gagal("kirim.tanggal", "Tanggal belum disebut.");
    tanyaTanggal();
  }

  if (baru) {
    if (data.pelanggan.nama === null) {
      gagal("pelanggan.nama", "Nama belum disebut.");
      bertanya(URUTAN.nama, "Atas nama siapa?");
    }
    if (kirim.jam === null) {
      if (kirim.bagian_hari) {
        saran.jamKirim = JAM_SARAN[kirim.bagian_hari];
        gagal("kirim.jam", `Hanya disebut ${kirim.bagian_hari}.`);
        bertanya(URUTAN.jam, tanyaBagianHari(kirim.bagian_hari));
      } else {
        gagal("kirim.jam", "Jam belum disebut.");
        bertanya(URUTAN.jam, "Jam berapa?");
      }
    }
    if (kirim.cara === null) {
      gagal("kirim.cara", "Cara belum disebut.");
      bertanya(URUTAN.kirim, "Diantar atau diambil?");
    } else if (kirim.cara === "diantar" && kirim.alamat === null) {
      gagal("kirim.alamat", "Alamat belum disebut.");
      bertanya(URUTAN.kirim, "Diantar ke alamat mana?");
    }
    if (bayar.status === null) {
      gagal("bayar.status", "Pembayaran belum disebut.");
      bertanya(URUTAN.bayar, "Pembayarannya bagaimana?");
    }
  } else if (ubah && kirim.jam === null && kirim.bagian_hari) {
    saran.jamKirim = JAM_SARAN[kirim.bagian_hari];
    gagal("kirim.jam", `Hanya disebut ${kirim.bagian_hari}.`);
    bertanya(URUTAN.jam, tanyaBagianHari(kirim.bagian_hari));
  }

  if (bayar.nominal !== null && bayar.nominal <= 0) bayar.nominal = null;
  const kurangNominal =
    bayar.nominal === null &&
    ((bayar.status === "dp" && (baru || ubah)) || (data.intent === "info_bayar" && bayar.status !== "lunas"));
  if (kurangNominal) {
    gagal("bayar.nominal", "Nominal belum jelas.");
    bertanya(URUTAN.bayar, bayar.status === "dp" ? "DP berapa?" : "Berapa nominalnya?");
  }
  cekAngka("bayar.nominal", bayar.bukti, bayar.nominal);

  // 8. Pesanan sasaran.
  let sasaran: PesananAktif | null = null;
  if (!baru) {
    const calon = cariSasaran({ ekstraksi: data, teks: masukan.teks, pesananAktif, sekarang });
    if (calon.length === 1) {
      sasaran = calon[0];
      lulus("sasaran", "Pesanan ditemukan.");
      // Item tanpa sebutan menu tidak bisa diterapkan bila pesanan lama berisi lebih dari satu item.
      if (ubah && sasaran.item.length > 1) {
        data.item.forEach((item, i) => {
          if (item.menu || item.teks) return;
          gagal(`item.${i}.menu`, "Menu yang diubah belum jelas.");
          bertanya(URUTAN.item, "Menu yang mana?");
        });
      }
    } else {
      gagal("sasaran", calon.length ? "Ada lebih dari satu pesanan yang cocok." : "Pesanan tidak ditemukan.");
      bertanya(URUTAN.sasaran, "Pesanan yang mana?");
    }
  }

  const adaPerubahan =
    data.item.length > 0 ||
    [kirim.tanggal, kirim.jam, kirim.bagian_hari, kirim.cara, kirim.alamat, bayar.status, bayar.nominal].some((v) => v !== null);
  if (ubah && !adaPerubahan && !pemeriksaan.has("kirim.tanggal")) {
    gagal("perubahan", "Perubahan belum disebut.");
    bertanya(URUTAN.item, "Apa yang diubah?");
  }

  // 7. Nominal tidak melebihi total. Dilewati bila total belum bisa dihitung.
  let total: number | null = null;
  if (baru) {
    if (data.item.length > 0 && data.item.every((i) => i.menu !== null && i.jumlah !== null)) {
      total = data.item.reduce((t, i) => t + i.jumlah! * cariMenu(i.menu, menu)!.harga, 0);
    }
  } else if (sasaran) {
    total = ubah && data.item.length > 0
      ? totalItem(terapkanPerubahan(sasaran.item, data.item, menu))
      : sasaran.total;
  }
  if (bayar.nominal !== null && total !== null) {
    if (bayar.nominal > total) gagal("bayar.nominal", "Nominal melebihi total pesanan.");
    else lulus("bayar.nominal", "Nominal tidak melebihi total.");
  }

  // Peringatan saja: tidak memblokir Setujui dan tidak menambah pertanyaan.
  if (baru) {
    const ganda = cariGanda({ data, pesananAktif, drafMenunggu: masukan.drafMenunggu, drafId: masukan.drafId });
    if (ganda) gagal("ganda", ganda);
  }

  // Keraguan dari AI ikut ditampilkan, kecuali kolomnya sudah gagal.
  for (const r of data.ragu) gagal(r.kolom, r.alasan);

  const pertanyaan = [...new Set(tanya.sort((a, b) => a.urutan - b.urutan).map((t) => t.teks))].slice(0, 3);
  data.pertanyaan = pertanyaan;

  return {
    data,
    pemeriksaan: [...pemeriksaan.values()],
    pertanyaan,
    saran,
    orderId: sasaran?.id ?? null,
  };
}
