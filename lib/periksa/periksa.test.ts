import { describe, expect, it } from "vitest";
import { EkstraksiV1Schema } from "@/lib/kontrak";
import { teksKartu } from "@/lib/wa/teks";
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
      expect(teksKartu({ ...hasil, jenis: "pesanan_baru" })).not.toContain("jadwal kirim");
    }
  });

  it("menolak bukti kirim bila ada satu potongan yang tidak berasal dari pesan", () => {
    const hasil = jalankan({ ...desi, kirim: { ...desi.kirim, bukti: "tanggal 6 Des, diantar ke Jalan Contoh; ambil sendiri" } }, teksDesi);
    expect(hasil.pemeriksaan).toContainEqual({ kolom: "kirim", lulus: false, pesan: "Isian ini tidak ditemukan di pesan." });
    expect(teksKartu({ ...hasil, jenis: "pesanan_baru" })).toContain("jadwal kirim");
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
