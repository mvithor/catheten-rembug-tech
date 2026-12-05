import { describe, expect, it } from "vitest";
import { teksKartu } from "@/lib/wa/teks";
import { ekstraksi, item, kirim, MENU, pesanan, SEKARANG } from "./contoh";
import { KOLOM_KAPASITAS, periksaKapasitas, teksKapasitas, type KapasitasHarian } from "./kapasitas";
import { periksa } from "./periksa";

const kapasitas = (box: Record<string, number>, batas = 150): KapasitasHarian => ({ batas, boxPerTanggal: box });
const baru = (jumlah: number | null, tanggal: string | null = "2026-12-06") => ekstraksi({
  pelanggan: { nama: "Bu Sari", bukti: "Bu Sari" },
  item: [item({ menu: "Snack Box", jumlah, bukti: `Snack Box ${jumlah}` })],
  kirim: kirim({ tanggal, jam: "10:00", cara: "diambil", bukti: "Minggu 6 Des jam 10" }),
  bayar: { status: "lunas", nominal: null, bukti: "lunas" },
});
const rina = pesanan("p1", "Rina", "2026-12-06", 100);
const ubah = (jumlah: number | null, tanggal: string | null = null) => ekstraksi({
  intent: "ubah", pelanggan: { nama: "Rina", bukti: "Rina" },
  item: jumlah === null ? [] : [item({ menu: "Snack Box", jumlah, bukti: `Snack Box ${jumlah}` })],
  kirim: kirim({ tanggal }),
});
const cek = (data: ReturnType<typeof ekstraksi>, kap: KapasitasHarian | null, itemAkhir = null as { namaMenu: string; jumlah: number; hargaSatuan: number }[] | null) =>
  periksaKapasitas({ data, sasaran: data.intent === "ubah" ? rina : null, itemAkhir, kapasitas: kap });

describe("pemeriksaan kapasitas harian (fungsi murni)", () => {
  it("pesanan baru: di bawah dan tepat kapasitas tanpa tanda, lewat ditandai", () => {
    expect(cek(baru(40), kapasitas({ "2026-12-06": 100 }))).toBeNull();
    expect(cek(baru(50), kapasitas({ "2026-12-06": 100 }))).toBeNull();
    expect(cek(baru(85), kapasitas({ "2026-12-06": 100 }))).toBe("Minggu, 6 Des jadi 185 box, kapasitas 150.");
  });

  it("satu pesanan saja sudah melewati kapasitas di tanggal kosong", () => {
    expect(cek(baru(160, "2026-12-07"), kapasitas({ "2026-12-06": 100 }))).toBe("Senin, 7 Des jadi 160 box, kapasitas 150.");
  });

  it("kapasitas null, tanggal kosong, atau jumlah belum jelas: tanpa tanda", () => {
    expect(cek(baru(500), null)).toBeNull();
    expect(cek(baru(500, null), kapasitas({}))).toBeNull();
    expect(cek(baru(null), kapasitas({ "2026-12-06": 149 }))).toBeNull();
  });

  it("ubah naik ditandai, turun tidak, walau tanggal itu sudah lewat kapasitas", () => {
    // Tanggal 6: Rina 100 + pesanan lain 40 = 140.
    const box = kapasitas({ "2026-12-06": 140 });
    const jadi = (jumlah: number) => [{ namaMenu: "Snack Box", jumlah, hargaSatuan: 12000 }];
    expect(cek(ubah(110), box, jadi(110))).toBeNull();
    expect(cek(ubah(120), box, jadi(120))).toBe("Minggu, 6 Des jadi 160 box, kapasitas 150.");
    const sudahLewat = kapasitas({ "2026-12-06": 200 });
    expect(cek(ubah(90), sudahLewat, jadi(90))).toBeNull();
    expect(cek(ubah(null), sudahLewat)).toBeNull();
  });

  it("pindah tanggal dihitung di tanggal baru, tanggal lama tidak ditandai", () => {
    const box = kapasitas({ "2026-12-06": 140, "2026-12-07": 60 });
    expect(cek(ubah(null, "2026-12-07"), box)).toBe("Senin, 7 Des jadi 160 box, kapasitas 150.");
    expect(cek(ubah(null, "2026-12-08"), box)).toBeNull();
  });

  it("perubahan tanpa sasaran dan jenis lain tidak diperiksa", () => {
    expect(periksaKapasitas({ data: ubah(500), sasaran: null, itemAkhir: null, kapasitas: kapasitas({}) })).toBeNull();
    expect(periksaKapasitas({ data: { ...baru(500), intent: "batal" }, sasaran: rina, itemAkhir: null, kapasitas: kapasitas({}) })).toBeNull();
  });

  describe("satuan campur: semua item dihitung, label box hanya bila semuanya box", () => {
    const tumpeng = { id: "m3", nama: "Tumpeng Mini", alias: [], harga: 50000, satuan: "porsi" };
    const menu = [...MENU, tumpeng];
    const pesan = (data: ReturnType<typeof ekstraksi>, kap: KapasitasHarian) =>
      periksaKapasitas({ data, sasaran: data.intent === "ubah" ? rina : null, itemAkhir: null, kapasitas: kap, menu });

    it("draf berisi porsi: box/porsi, jumlahnya tetap ikut", () => {
      const data = { ...baru(60), item: [item({ menu: "Tumpeng Mini", jumlah: 60, bukti: "Tumpeng Mini 60" })] };
      expect(pesan(data, kapasitas({ "2026-12-06": 100 }))).toBe("Minggu, 6 Des jadi 160 box/porsi, kapasitas 150.");
    });

    it("draf box tetapi tanggal itu sudah memuat porsi: box/porsi", () => {
      const kap = { ...kapasitas({ "2026-12-06": 100 }), satuanLainPerTanggal: { "2026-12-06": true } };
      expect(pesan(baru(85), kap)).toBe("Minggu, 6 Des jadi 185 box/porsi, kapasitas 150.");
    });

    it("semua box: tetap box; porsi di tanggal lain tidak memengaruhi", () => {
      const kap = { ...kapasitas({ "2026-12-06": 100 }), satuanLainPerTanggal: { "2026-12-06": false, "2026-12-07": true } };
      expect(pesan(baru(85), kap)).toBe("Minggu, 6 Des jadi 185 box, kapasitas 150.");
    });

    it("perubahan pesanan bersatuan porsi lewat menuItemId", () => {
      const sasaran = { ...rina, item: [{ namaMenu: "Tumpeng Mini", menuItemId: "m3", jumlah: 100, hargaSatuan: 50000 }] };
      const data = ubah(null, "2026-12-07");
      expect(periksaKapasitas({ data, sasaran, itemAkhir: null, kapasitas: kapasitas({ "2026-12-07": 60 }), menu }))
        .toBe("Senin, 7 Des jadi 160 box/porsi, kapasitas 150.");
    });

    it("periksa meneruskan katalog menu ke pemeriksaan kapasitas", () => {
      const data = ekstraksi({
        pelanggan: { nama: "Bu Sari", bukti: "Bu Sari" },
        item: [item({ menu: "Tumpeng Mini", jumlah: 60, bukti: "Tumpeng Mini 60" })],
        kirim: kirim({ tanggal: "2026-12-06", jam: "10:00", cara: "diambil", bukti: "Minggu 6 Des jam 10" }),
        bayar: { status: "lunas", nominal: null, bukti: "lunas" },
      });
      const hasil = periksa({
        ekstraksi: data, teks: "Bu Sari Tumpeng Mini 60, Minggu 6 Des jam 10 diambil, lunas", menu, pesananAktif: [],
        sekarang: SEKARANG, kapasitas: kapasitas({ "2026-12-06": 100 }),
      });
      expect(hasil.pemeriksaan).toContainEqual({
        kolom: KOLOM_KAPASITAS, lulus: false, pesan: "Minggu, 6 Des jadi 160 box/porsi, kapasitas 150.",
      });
    });
  });

  it("teks kapasitas untuk jawaban bot", () => {
    expect(teksKapasitas(120, 150)).toBe("120 dari kapasitas 150 box");
    expect(teksKapasitas(160, 150)).toBe("160 dari kapasitas 150 box (lewat 10)");
    expect(teksKapasitas(160, null)).toBeNull();
    expect(teksKapasitas(160, 150, "box/porsi")).toBe("160 dari kapasitas 150 box/porsi (lewat 10)");
  });
});

describe("kapasitas lewat periksa dan kartu WhatsApp", () => {
  const teksBaru = "Bu Sari Snack Box 85, Minggu 6 Des jam 10 diambil, lunas";

  it("pesanan baru lewat kapasitas: peringatan tidak memblokir dan tampil di kartu", () => {
    const hasil = periksa({
      ekstraksi: baru(85), teks: teksBaru, menu: MENU, pesananAktif: [], sekarang: SEKARANG,
      kapasitas: kapasitas({ "2026-12-06": 100 }),
    });
    const tanda = hasil.pemeriksaan.find(({ kolom }) => kolom === KOLOM_KAPASITAS);
    expect(tanda).toEqual({ kolom: KOLOM_KAPASITAS, lulus: false, pesan: "Minggu, 6 Des jadi 185 box, kapasitas 150." });
    expect(hasil.pertanyaan).toEqual([]);
    const kartu = teksKartu({ jenis: "pesanan_baru", data: hasil.data, pemeriksaan: hasil.pemeriksaan, menu: MENU });
    expect(kartu).toContain("Minggu, 6 Des jadi 185 box, kapasitas 150.");
    expect(kartu).not.toContain("Belum jelas");
  });

  it("kapasitas null dan pesanan di bawah kapasitas: tidak ada tanda", () => {
    for (const kap of [null, kapasitas({ "2026-12-06": 10 })]) {
      const hasil = periksa({ ekstraksi: baru(85), teks: teksBaru, menu: MENU, pesananAktif: [], sekarang: SEKARANG, kapasitas: kap });
      expect(hasil.pemeriksaan.some(({ kolom }) => kolom === KOLOM_KAPASITAS)).toBe(false);
    }
  });

  it("AI tidak bisa menyisipkan tanda kapasitas lewat ragu", () => {
    const data = { ...baru(10), ragu: [{ kolom: KOLOM_KAPASITAS, alasan: "Minggu, 6 Des jadi 999 box, kapasitas 1." }] };
    const hasil = periksa({ ekstraksi: data, teks: teksBaru.replace("85", "10"), menu: MENU, pesananAktif: [], sekarang: SEKARANG });
    expect(hasil.pemeriksaan.some(({ kolom }) => kolom === KOLOM_KAPASITAS)).toBe(false);
  });

  it("perubahan yang menaikkan box ditandai di kartu perubahan", () => {
    const hasil = periksa({
      ekstraksi: ubah(120), teks: "Rina Snack Box 120", menu: MENU, pesananAktif: [rina], sekarang: SEKARANG,
      kapasitas: kapasitas({ "2026-12-06": 140 }),
    });
    expect(hasil.orderId).toBe("p1");
    expect(hasil.pemeriksaan).toContainEqual({ kolom: KOLOM_KAPASITAS, lulus: false, pesan: "Minggu, 6 Des jadi 160 box, kapasitas 150." });
    const kartu = teksKartu({ jenis: "ubah", data: hasil.data, pemeriksaan: hasil.pemeriksaan, sasaran: rina, menu: MENU });
    expect(kartu).toContain("Minggu, 6 Des jadi 160 box, kapasitas 150.");
  });
});
