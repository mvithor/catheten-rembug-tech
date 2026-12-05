import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EkstraksiV1Schema } from "@/lib/kontrak";
import { teksKartu } from "@/lib/wa/teks";
import { teksTanyaPelanggan } from "@/lib/layanan/teks-tanya";
import { ekstraksi, item, kirim, MENU, pesanan, SEKARANG } from "./contoh";
import { gabungJawaban } from "./gabung";
import { periksa } from "./periksa";
import { syaratSetujui } from "./setujui";

const jalankan = (
  data: ReturnType<typeof ekstraksi>,
  teks: string,
  pesananAktif: ReturnType<typeof pesanan>[] = [],
) => periksa({ ekstraksi: data, teks, menu: MENU, pesananAktif, sekarang: SEKARANG });

const gagal = (hasil: ReturnType<typeof periksa>) => hasil.pemeriksaan.filter((p) => !p.lulus).map((p) => p.kolom);

const teksAyu = "Mbak Ayu pesen snek selawe, dikirim dinten Selasa sonten";
const ayu = ekstraksi({
  pelanggan: { nama: "Mbak Ayu", bukti: "mbak  ayu" },
  item: [item({ menu: "snek", teks: "snek", jumlah: 25, bukti: "snek selawe" })],
  kirim: kirim({
    tanggal: "2026-12-08",
    frasa_tanggal: "dinten Selasa",
    bagian_hari: "sore",
    cara: "diantar",
    bukti: "dikirim dinten Selasa sonten",
  }),
});

describe("periksa pesanan baru", () => {
  const teksDesi = "desi tanggal 6 des, 10 box paket a, lunas, ambil sendiri";
  const desi = ekstraksi({
    pelanggan: { nama: "Desi", bukti: "desi" },
    item: [item({ menu: "Paket A", jumlah: 10, bukti: "10 box paket a" })],
    kirim: kirim({ tanggal: "2026-12-06", frasa_tanggal: "6 des", cara: "diambil" }),
    bayar: { status: "lunas", nominal: null, bukti: "lunas" },
  });

  it("menerima bukti kirim terpisah ketika setiap potongan ada di pesan", () => {
    for (const pemisah of [", ", "; ", " dan "]) {
      const hasil = jalankan({ ...desi, kirim: { ...desi.kirim, bukti: `tanggal 6 Des${pemisah}ambil sendiri` } }, teksDesi);
      expect(gagal(hasil)).not.toContain("kirim");
      expect(teksKartu({ ...hasil, jenis: "pesanan_baru" })).not.toContain("Jadwal kirimnya");
    }
  });

  it("menolak bukti kirim bila ada satu potongan yang tidak berasal dari pesan", () => {
    const hasil = jalankan({ ...desi, kirim: { ...desi.kirim, bukti: "tanggal 6 Des, diantar ke Jalan Contoh; ambil sendiri" } }, teksDesi);
    expect(hasil.pemeriksaan).toContainEqual({ kolom: "kirim", lulus: false, pesan: "Isian ini tidak ditemukan di pesan." });
    expect(teksKartu({ ...hasil, jenis: "pesanan_baru" })).toContain("Jadwal kirimnya");
  });

  it("menormalkan menu, menyarankan jam, dan bertanya sesuai urutan", () => {
    const hasil = jalankan(ayu, teksAyu);
    expect(EkstraksiV1Schema.parse(hasil.data)).toEqual(hasil.data);
    expect(hasil.data.item[0].menu).toBe("Snack Box");
    expect(hasil.data.kirim.jam).toBeNull();
    expect(hasil.saran).toEqual({ jamKirim: "15:00" });
    expect(gagal(hasil)).toEqual(["kirim.jam", "kirim.alamat", "bayar.status"]);
    expect(hasil.pertanyaan).toEqual(["Sore jam berapa?", "Diantar ke alamat mana?", "Pembayarannya bagaimana?"]);
    expect(hasil.data.pertanyaan).toEqual(hasil.pertanyaan);
  });

  it("menanyakan jam bila hanya bagian hari yang disebut, dengan saran tetap ada", () => {
    const hasil = jalankan({ ...ayu, kirim: { ...ayu.kirim, cara: "diambil" }, bayar: { status: "lunas", nominal: null, bukti: "sonten" } }, teksAyu);
    expect(hasil.saran).toEqual({ jamKirim: "15:00" });
    expect(hasil.pertanyaan).toEqual(["Sore jam berapa?"]);
  });

  it("membatasi tiga pertanyaan: item, tanggal, nama", () => {
    const hasil = jalankan(ekstraksi(), "mau pesen");
    expect(hasil.pertanyaan).toEqual(["Pesan apa dan berapa?", "Dikirim tanggal berapa?", "Atas nama siapa?"]);
  });

  it("menanyakan cara yang belum disebut setelah jam dan sebelum pembayaran", () => {
    const hasil = jalankan(
      { ...ayu, kirim: { ...ayu.kirim, cara: null, bagian_hari: null, bukti: "dinten Selasa" } },
      "Mbak Ayu pesen snek selawe, dinten Selasa",
    );
    expect(gagal(hasil)).toEqual(["kirim.jam", "kirim.cara", "bayar.status"]);
    expect(hasil.pertanyaan).toEqual(["Jam berapa?", "Diantar atau diambil?", "Pembayarannya bagaimana?"]);
    expect(syaratSetujui("pesanan_baru", hasil.data, null).boleh).toBe(true);
  });

  it("menanyakan harga menu di luar daftar, mengosongkan jumlah nol dan hari yang tidak cocok", () => {
    const hasil = jalankan(
      ekstraksi({
        item: [item({ menu: "Bakso", teks: "bakso", jumlah: 0, bukti: "bakso" })],
        kirim: kirim({ tanggal: "2026-12-08", frasa_tanggal: "Rebo", bukti: "Rebo" }),
      }),
      "bakso Rebo",
    );
    expect(hasil.data.item[0]).toMatchObject({ menu: null, teks: "Bakso", jumlah: null });
    expect(hasil.data.kirim.tanggal).toBeNull();
    expect(hasil.pertanyaan).toEqual(["Berapa harga per box untuk Bakso?", "Bakso berapa box?", "Dikirim tanggal berapa?"]);
  });

  it("menolak tanggal lampau", () => {
    const hasil = jalankan(ekstraksi({ kirim: kirim({ tanggal: "2026-12-04", bukti: "wingi" }) }), "wingi");
    expect(hasil.data.kirim.tanggal).toBeNull();
    expect(gagal(hasil)).toContain("kirim.tanggal");
  });

  it("menandai bukti palsu, angka Jawa yang beda, dan nominal berlebih", () => {
    const hasil = jalankan(
      ekstraksi({
        pelanggan: { nama: "Rina", bukti: "Bu Rina" },
        item: [item({ menu: "Paket A", jumlah: 12, bukti: "paket A rong puluh" })],
        bayar: { status: "dp", nominal: 900000, bukti: "DP sangang atus ewu" },
      }),
      "paket A rong puluh, DP sangang atus ewu",
    );
    expect(gagal(hasil)).toEqual(expect.arrayContaining(["pelanggan.nama", "item.0.jumlah", "bayar.nominal"]));
    expect(hasil.pemeriksaan.find((p) => p.kolom === "bayar.nominal")?.pesan).toBe("Nominal melebihi total pesanan.");
  });

  it("bukan pesanan tidak menghasilkan pertanyaan", () => {
    const hasil = jalankan(ekstraksi({ intent: "bukan_pesanan" }), "buka jam berapa?");
    expect(hasil).toMatchObject({ pemeriksaan: [], pertanyaan: [], orderId: null });
  });
});

describe("petunjuk tanggal kirim", () => {
  it.each([
    ["hari Minggu 7 Desember", "7 Desember", "2026-12-07", "Minggu, 6 Des", "Senin, 7 Des"],
    ["besok tanggal 7", "tanggal 7", "2026-12-07", "Minggu, 6 Des", "Senin, 7 Des"],
    ["lusa tgl 6", "tgl 6", "2026-12-06", "Senin, 7 Des", "Minggu, 6 Des"],
    ["nanti sore tanggal 6", "tanggal 6", "2026-12-06", "Sabtu, 5 Des", "Minggu, 6 Des"],
    ["Senin depan tgl 8", "tgl 8", "2026-12-08", "Senin, 7 Des", "Selasa, 8 Des"],
  ])("%s menanyakan tanggal tanpa memakai tebakan AI", (teks, frasa, tanggal, pertama, kedua) => {
    const hasil = jalankan({ ...ayu, kirim: kirim({ tanggal, frasa_tanggal: frasa, bukti: frasa, cara: "diambil", jam: "10:00" }) },
      `Mbak Ayu pesen snek selawe, ambil ${teks}.`);
    expect(gagal(hasil)).toContain("kirim.tanggal");
    expect(hasil.data.kirim.tanggal).toBeNull();
    const tanya = `Tanggal kirim yang benar ${pertama} atau ${kedua}?`;
    expect(hasil.pertanyaan).toContain(tanya);
    expect(teksKartu({ ...hasil, jenis: "pesanan_baru" })).toContain(tanya);
    expect(teksTanyaPelanggan("pesanan_baru", hasil.data, MENU, hasil.pemeriksaan)).toContain(tanya);
    expect(syaratSetujui("pesanan_baru", hasil.data, null).boleh).toBe(false);
  });

  it.each([
    ["Minggu 6 Des", "2026-12-06"], ["besok (6 Des)", "2026-12-06"], ["Sabtu 12 Des", "2026-12-12"],
    ["tanggal 6", "2026-12-06"], ["besok jam 7", "2026-12-06"], ["Minggu 6/12", "2026-12-06"],
    ["Sabtu minggu depan", "2026-12-12"], ["Jumat tanggal sebelas", "2026-12-11"],
    ["kirim besok dan DP dibayar lusa", "2026-12-06"], ["besok 6 box Snack Box, jam 7", "2026-12-06"],
    ["Senin depan tanggal 7", "2026-12-07"], ["hari ini, tanggal 5", "2026-12-05"],
  ])("%s cocok dengan %s", (teks, tanggal) => {
    const hasil = jalankan({ ...ayu, kirim: kirim({ tanggal, bukti: teks }) }, `Mbak Ayu pesen snek selawe, ambil ${teks}.`);
    expect(hasil.data.kirim.tanggal).toBe(tanggal);
    expect(gagal(hasil)).not.toContain("kirim.tanggal");
  });

  it.each(["jam 7", "minggu depan"])("%s belum menunjuk tanggal tertentu", (teks) => {
    const hasil = jalankan({ ...ayu, kirim: kirim({ tanggal: "2026-12-07", bukti: teks }) }, teks);
    expect(hasil.data.kirim.tanggal).toBeNull();
    expect(hasil.pertanyaan[0]).toBe(teks === "jam 7" ? "Dikirim tanggal berapa?" : "Tanggal kirim minggu depan berapa?");
  });

  it("memeriksa kontradiksi dari transkrip meski AI tidak mengisi tanggal atau ragu", () => {
    const hasil = jalankan({ ...ayu, transkrip: "Mbak Ayu pesen snek selawe, untuk lusa tgl 6", kirim: kirim() }, "");
    expect(hasil.pertanyaan).toContain("Tanggal kirim yang benar Senin, 7 Des atau Minggu, 6 Des?");
  });

  it("menawarkan tanggal yang masuk akal ketika tanggal yang disebut sudah lewat", () => {
    const hasil = jalankan({ ...ayu, kirim: kirim({ tanggal: "2026-12-04", bukti: "4 Des" }) }, "4 Des");
    expect(hasil.data.kirim.tanggal).toBeNull();
    expect(hasil.pertanyaan).toContain("Tanggal 4 Des sudah lewat. Maksudnya Jumat, 11 Des?");
  });

  it("memeriksa tanggal baru dan mencari sasaran memakai tanggal lama", () => {
    const hasil = jalankan(ekstraksi({ intent: "ubah", pelanggan: { nama: "Rina", bukti: "Rina" },
      kirim: kirim({ tanggal: "2026-12-07", frasa_tanggal: "tanggal 7", bukti: "tanggal 7" }),
    }), "Rina yang tanggal 12 Des digeser ke besok tanggal 7", [pesanan("lama", "Rina", "2026-12-12")]);
    expect(hasil.orderId).toBe("lama");
    expect(hasil.data.kirim.tanggal).toBeNull();
    expect(hasil.pertanyaan).toContain("Tanggal kirim yang benar Minggu, 6 Des atau Senin, 7 Des?");
  });

  it("menemukan jadwal perubahan di pesan tanpa bantuan tanggal AI", () => {
    const hasil = jalankan(ekstraksi({ intent: "ubah", pelanggan: { nama: "Rina", bukti: "Rina" } }),
      "Rina yang tanggal 12 Des ubah kirim besok tanggal 7", [pesanan("lama", "Rina", "2026-12-12")]);
    expect(hasil.orderId).toBe("lama");
    expect(hasil.pertanyaan).toContain("Tanggal kirim yang benar Minggu, 6 Des atau Senin, 7 Des?");
  });

  it("memperlakukan hari sasaran sebagai tanggal lama pada koreksi jumlah", () => {
    const hasil = jalankan(ekstraksi({
      intent: "ubah", pelanggan: { nama: "Rina", bukti: "Rina" },
      item: [item({ menu: "Snack Box", jumlah: 25, bukti: "25 box" })],
    }), "Rina bukan 20 box tapi 25 box, yang Minggu", [
      pesanan("lama", "Rina", "2026-12-06"), pesanan("lain", "Rina", "2026-12-12"),
    ]);
    expect(hasil.orderId).toBe("lama");
    expect(hasil.data.kirim.tanggal).toBeNull();
    expect(gagal(hasil)).not.toContain("kirim.tanggal");
  });

  it("membaca pergantian bulan berdasarkan hari Jakarta", () => {
    const hasil = periksa({
      ekstraksi: ekstraksi(), teks: "ambil besok tanggal 1", sekarang: new Date("2026-12-30T17:00:00Z"),
      pesananAktif: [], menu: [],
    });
    expect(hasil.data.kirim.tanggal).toBe("2027-01-01");
  });

  it("mengabaikan pertanyaan tanggal yang ditulis AI", () => {
    const hasil = jalankan(ekstraksi({ intent: "ubah", ragu: [{ kolom: "kirim.tanggal", alasan: "Keliru.\nGunakan tanggal karangan?" }] }),
      "tambah 5 box");
    expect(hasil.pemeriksaan.some(({ kolom }) => kolom === "kirim.tanggal")).toBe(false);
  });

  it("tidak mengganti pilihan tanggal ketika model menambah tanggal ke balasan jam", () => {
    const tanya = "Tanggal kirim yang benar Minggu, 6 Des atau Senin, 7 Des?";
    const hasil = periksa({
      ekstraksi: ekstraksi({ kirim: kirim({ tanggal: "2026-12-07", jam: "10:00", bukti: "jam 10" }) }),
      teks: "besok tanggal 7\njam 10", teksTanggal: "jam 10",
      tanggalSebelumnya: { masalah: { pesan: "Besok itu 6 Des, sedangkan 7 Des hari Senin.", tanya } },
      sekarang: SEKARANG, menu: [], pesananAktif: [],
    });
    expect(hasil.data.kirim).toMatchObject({ tanggal: null, jam: "10:00" });
    expect(hasil.pertanyaan).toContain(tanya);
  });

  type ContohUji = { id: number; jenis_masukan: string; isi: string; tanggal_terima: string;
    jawaban: { intent: "pesanan_baru" | "ubah"; kirim: { tanggal: string | null } } };
  const contohUji = readFileSync(new URL("../../docs/data/contoh-uji.jsonl", import.meta.url), "utf8").trim().split("\n")
    .map((baris) => JSON.parse(baris) as ContohUji)
    .filter(({ jawaban }) => ["pesanan_baru", "ubah"].includes(jawaban.intent));

  it.each(contohUji)("contoh-uji $id ($jenis_masukan) mempertahankan tanggal yang sesuai", (contoh) => {
    const { intent, kirim: { tanggal } } = contoh.jawaban;
    const hasil = periksa({
      ekstraksi: ekstraksi({ intent, kirim: kirim({ tanggal }), transkrip: contoh.jenis_masukan !== "teks" ? contoh.isi : null }),
      teks: contoh.jenis_masukan === "teks" ? contoh.isi : null, menu: MENU, pesananAktif: [],
      sekarang: new Date(`${contoh.tanggal_terima}T10:00:00+07:00`),
    });
    expect(hasil.data.kirim.tanggal).toBe(tanggal);
    expect(gagal(hasil)).not.toContain("kirim.tanggal");
  });
});

describe("pesanan sasaran", () => {
  const daftar = [
    pesanan("lalu", "Sekar", "2026-12-01"),
    pesanan("sel", "Mbak Sekar", "2026-12-08"),
    pesanan("kam", "Mbak Sekar", "2026-12-10"),
    pesanan("lain", "Galih", "2026-12-07"),
  ];
  const nama = (n: string) => ({ nama: n, bukti: n });

  it("menyaring ubah dengan hari lama", () => {
    const hasil = jalankan(
      ekstraksi({
        intent: "ubah",
        pelanggan: nama("Sekar"),
        kirim: kirim({ tanggal: "2026-12-09", frasa_tanggal: "Rebo", bukti: "mundur Rebo" }),
      }),
      "pesenan Sekar sing Selasa mundur Rebo",
      daftar,
    );
    expect(hasil.orderId).toBe("sel");
    expect(hasil.pertanyaan).toEqual([]);
  });

  it("menyaring batal dengan tanggal yang disebut", () => {
    const hasil = jalankan(
      ekstraksi({
        intent: "batal",
        pelanggan: nama("Sekar"),
        kirim: kirim({ tanggal: "2026-12-10", frasa_tanggal: "dinten Kemis", bukti: "dinten Kemis" }),
      }),
      "pesenan Sekar dinten Kemis mboten siyos",
      daftar,
    );
    expect(hasil.orderId).toBe("kam");
  });

  it.each(["Sekar", "Dimas"])("bertanya bila %s tidak menunjuk tepat satu pesanan", (n) => {
    const hasil = jalankan(ekstraksi({ intent: "batal", pelanggan: nama(n) }), `batal ${n}`, daftar);
    expect(hasil.orderId).toBeNull();
    expect(hasil.pertanyaan).toEqual(["Pesanan yang mana?"]);
  });

  it("memeriksa nominal terhadap total setelah selisih", () => {
    const data = ekstraksi({
      intent: "ubah",
      pelanggan: nama("Galih"),
      item: [item({ menu: "Snack Box", selisih: 3, bukti: "tambah 3" })],
      bayar: { status: "dp", nominal: 270000, bukti: "DP 270rb" },
    });
    const hasil = jalankan({ ...data, bayar: { ...data.bayar, bukti: "tambah DP 270rb" } }, "Galih tambah 3, tambah DP 270rb", daftar);
    expect(hasil.orderId).toBe("lain");
    expect(gagal(hasil)).toEqual([]); // 23 x 12.000 = 276.000
  });
});

describe("gabung jawaban dan syarat setujui", () => {
  it("hanya kolom terisi yang menimpa, lalu diperiksa ulang", () => {
    const lama = jalankan(ayu, teksAyu).data;
    const gabungan = gabungJawaban(
      lama,
      ekstraksi({
        menjawab_draf: true,
        kirim: kirim({ jam: "16:00", alamat: "Jalan Melati", bukti: "jam 4 sore, Jalan Melati" }),
        bayar: { status: "belum_bayar", nominal: null, bukti: "belum bayar" },
      }),
    );
    const hasil = jalankan(gabungan, `${teksAyu}\njam 4 sore, Jalan Melati, belum bayar`);
    expect(hasil.data.pelanggan.nama).toBe("Mbak Ayu");
    expect(hasil.data.item).toHaveLength(1);
    expect(hasil.data.kirim).toMatchObject({ tanggal: "2026-12-08", jam: "16:00", cara: "diantar" });
    expect(gagal(hasil)).toEqual([]);
    expect(hasil.pertanyaan).toEqual([]);
    expect(hasil.saran).toEqual({});
  });

  it("jawaban angka saja mengisi item yang kurang", () => {
    const lama = ekstraksi({ item: [item({ menu: "Paket A", bukti: "paket A" })] });
    const gabungan = gabungJawaban(lama, ekstraksi({ item: [item({ jumlah: 15, bukti: "15" })] }));
    expect(gabungan.item).toEqual([item({ menu: "Paket A", jumlah: 15, bukti: "15" })]);
  });

  it("menerapkan syarat per jenis", () => {
    expect(syaratSetujui("pesanan_baru", jalankan(ayu, teksAyu).data, null).boleh).toBe(true);
    expect(syaratSetujui("pesanan_baru", ekstraksi(), null).kurang).toEqual(["item", "kirim.tanggal"]);
    expect(syaratSetujui("batal", ekstraksi(), null).boleh).toBe(false);
    expect(syaratSetujui("batal", ekstraksi(), "id").boleh).toBe(true);
  });
});
