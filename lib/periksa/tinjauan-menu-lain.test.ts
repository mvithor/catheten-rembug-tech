// Uji perbaikan tinjauan menu lain dan pelanggan sama, urut butir 1 sampai 12.
import { describe, expect, it } from "vitest";
import { hargaJawabanSah } from "./angka";
import { ekstraksi, item, kirim, MENU, pesanan, SEKARANG } from "./contoh";
import { gabungJawaban, jawabanUntukDraf } from "./gabung";
import { buktiHargaManual, menuMirip, namaMenuLain } from "./menu-lain";
import { alamatSama, saranPelangganSama, teleponDiPesan, type PelangganTersimpan } from "./pelanggan-sama";
import { periksa } from "./periksa";
import { cariMenu } from "./perubahan";
import { syaratSetujui } from "./setujui";

const RINA: PelangganTersimpan = { id: "p1", nama: "Bu Rina", namaLain: [], alamat: "Jl. Melati 12", telepon: null };
const pesananRina = (alamat: string) => ekstraksi({
  pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" },
  item: [item({ menu: "Snack Box", jumlah: 30, bukti: "Snack Box 30" })],
  kirim: kirim({ tanggal: "2026-12-08", jam: "11:00", cara: "diantar", alamat, bukti: `tgl 8 jam 11 diantar ke ${alamat}` }),
  bayar: { status: "belum_bayar", nominal: null, bukti: "belum bayar" },
});
const teksRina = (alamat: string) => `Bu Rina Snack Box 30 tgl 8 jam 11 diantar ke ${alamat} belum bayar`;
const liwet = (ubahan: Partial<ReturnType<typeof item>> = {}) =>
  item({ teks: "Nasi Liwet", jumlah: 20, bukti: "nasi liwet 20", ...ubahan });

describe("1 nama sama, alamat beda tidak dialihkan ke pesanan orang itu", () => {
  const aktif = [{ ...pesanan("o1", "Bu Rina", "2026-12-08", 20), alamat: "Jl. Melati 12" }];
  it("tanpa pelanggan tersimpan, pesanan lengkap senama tetap dialihkan seperti biasa", () => {
    const alamat = "Jl. Kaliurang 5";
    const hasil = periksa({ ekstraksi: pesananRina(alamat), teks: teksRina(alamat), menu: MENU, pesananAktif: aktif, sekarang: SEKARANG });
    expect(hasil.data.intent).toBe("ubah");
  });
  it("alamat beda dari pelanggan tersimpan: tetap pesanan baru dengan saran pelanggan", () => {
    const alamat = "Jl. Kaliurang 5";
    const hasil = periksa({
      ekstraksi: pesananRina(alamat), teks: teksRina(alamat), menu: MENU, pesananAktif: aktif, pelanggan: [RINA], sekarang: SEKARANG,
    });
    expect(hasil.data.intent).toBe("pesanan_baru");
    expect(hasil.pemeriksaan.map(({ kolom }) => kolom)).toContain("saran.pelanggan");
  });
});

describe("2 harga menu lain bertahan", () => {
  it("harga isian web (harga_manual) bertahan saat draf diperiksa ulang tanpa kutipan di pesan", () => {
    const data = ekstraksi({ item: [liwet({ harga_satuan: 30000, bukti_harga: buktiHargaManual(30000), harga_manual: true })] });
    const hasil = periksa({ ekstraksi: data, teks: "nasi liwet 20", menu: MENU, pesananAktif: [], drafId: "d1", sekarang: SEKARANG });
    expect(hasil.data.item[0]).toMatchObject({ harga_satuan: 30000, harga_manual: true });
  });
  it("tanpa tanda harga_manual, atau tanpa draf tersimpan, kutipan buatan tidak berlaku", () => {
    const data = ekstraksi({ item: [liwet({ harga_satuan: 30000, bukti_harga: buktiHargaManual(30000) })] });
    expect(periksa({ ekstraksi: data, teks: "nasi liwet 20", menu: MENU, pesananAktif: [], drafId: "d1", sekarang: SEKARANG })
      .data.item[0].harga_satuan).toBeNull();
    const dariAi = ekstraksi({ item: [liwet({ harga_satuan: 30000, bukti_harga: buktiHargaManual(30000), harga_manual: true })] });
    expect(periksa({ ekstraksi: dariAi, teks: "nasi liwet 20", menu: MENU, pesananAktif: [], sekarang: SEKARANG })
      .data.item[0].harga_satuan).toBeNull();
  });
  it("balasan lain di WhatsApp tidak menghapus harga web; tanda dari AI dibuang", () => {
    const lama = ekstraksi({ item: [liwet({ harga_satuan: 30000, bukti_harga: buktiHargaManual(30000), harga_manual: true })] });
    const jawab = ekstraksi({ menjawab_draf: true, kirim: kirim({ jam: "10:00", bukti: "jam 10" }) });
    expect(gabungJawaban(lama, jawab, MENU).item[0]).toMatchObject({ harga_satuan: 30000, harga_manual: true });
    const hargaBaru = ekstraksi({ menjawab_draf: true, item: [item({ teks: "nasi liwet", harga_satuan: 28000, bukti_harga: "28rb", harga_manual: true })] });
    const gabung = gabungJawaban(lama, hargaBaru, MENU).item;
    expect(gabung).toHaveLength(1);
    expect(gabung[0]).toMatchObject({ harga_satuan: 28000, bukti_harga: "28rb" });
    expect(gabung[0].harga_manual).toBeUndefined();
  });
});

describe("3 balasan pada draf menu lain", () => {
  const lama = ekstraksi({ item: [liwet({ harga_satuan: 30000, bukti_harga: "30rb" })] });
  it("'tambah Snack Box 5' menambah item, tidak menimpa menu lain", () => {
    const jawab = ekstraksi({ menjawab_draf: true, item: [item({ menu: "Snack Box", selisih: 5, bukti: "tambah Snack Box 5" })] });
    const hasil = gabungJawaban(lama, jawab, MENU).item;
    expect(hasil).toHaveLength(2);
    expect(hasil[0]).toMatchObject({ teks: "Nasi Liwet", jumlah: 20, harga_satuan: 30000 });
    expect(hasil[1]).toMatchObject({ menu: "Snack Box", jumlah: 5, selisih: null });
    expect(hasil[1].harga_satuan).toBeUndefined();
  });
  it("'maksudnya Paket A' tidak menimpa menu lain dan tidak mewarisi harganya", () => {
    const jawab = ekstraksi({ menjawab_draf: true, item: [item({ menu: "Paket A", bukti: "maksudnya Paket A" })] });
    const hasil = gabungJawaban(lama, jawab, MENU).item;
    expect(hasil[0]).toMatchObject({ teks: "Nasi Liwet", harga_satuan: 30000 });
    expect(hasil.find((satu) => satu.menu === "Paket A")?.harga_satuan).toBeUndefined();
  });
  it("sebutan tak dikenal yang bukan nama menu diganti, harganya tidak ikut", () => {
    const tanpaNama = ekstraksi({ item: [item({ teks: "yang biasa", jumlah: 10, harga_satuan: 30000, bukti_harga: "30rb" })] });
    const jawab = ekstraksi({ menjawab_draf: true, item: [item({ menu: "Paket A", bukti: "maksudnya Paket A" })] });
    const [hasil, ...sisa] = gabungJawaban(tanpaNama, jawab, MENU).item;
    expect(sisa).toEqual([]);
    expect(hasil).toMatchObject({ menu: "Paket A", jumlah: 10, harga_satuan: null });
  });
  it("harga tanpa nama mengisi menu lain yang belum berharga, tidak menambah item kosong", () => {
    const duaItem = ekstraksi({ item: [item({ menu: "Paket A", jumlah: 10, bukti: "Paket A 10" }), liwet()] });
    const jawab = ekstraksi({ menjawab_draf: true, item: [item({ harga_satuan: 30000, bukti_harga: "30000" })] });
    const hasil = gabungJawaban(duaItem, jawab, MENU).item;
    expect(hasil).toHaveLength(2);
    expect(hasil[1]).toMatchObject({ teks: "Nasi Liwet", harga_satuan: 30000, bukti_harga: "30000" });
    const kosong = ekstraksi({ menjawab_draf: true, item: [item({ bukti: "oke" })] });
    expect(gabungJawaban(duaItem, kosong, MENU).item).toHaveLength(2);
  });
});

describe("5 jawaban atas pertanyaan harga", () => {
  it.each([
    ["30000", 30000], ["harganya 30000", 30000], ["27.500", 27500], ["30 ewu", 30000], ["30 ribu", 30000], ["30rb", 30000],
  ])("%s diterima", (bukti, harga) => {
    expect(hargaJawabanSah({ harga_satuan: harga, bukti_harga: bukti })).toBe(true);
  });
  it("angka kecil atau kalimat lain tidak", () => {
    expect(hargaJawabanSah({ harga_satuan: 500, bukti_harga: "500" })).toBe(false);
    expect(hargaJawabanSah({ harga_satuan: 30000, bukti_harga: "30 box tanggal 30000" })).toBe(false);
  });
});

describe("7 nama menu lain dan pencarian menu", () => {
  it.each(["yang biasa", "nasi", "lagi", "2 pax", "pack", "apa?", "Es"])("'%s' bukan nama menu lain", (teks) => {
    expect(namaMenuLain({ menu: null, teks })).toBeNull();
  });
  it("nama berhuruf dua kata atau >= 4 huruf diterima", () => {
    expect(namaMenuLain({ menu: null, teks: "nasi liwet" })).toBe("Nasi Liwet");
    expect(namaMenuLain({ menu: null, teks: "soto" })).toBe("Soto");
  });
  it("cariMenu membuang tanda baca; salah ketik satu huruf disarankan", () => {
    expect(cariMenu("Paket-A", MENU)?.id).toBe("m1");
    expect(cariMenu("pkt. a", MENU)?.id).toBe("m1");
    expect(menuMirip("Snak Box", MENU)?.nama).toBe("Snack Box");
    const hasil = periksa({ ekstraksi: ekstraksi({ item: [item({ teks: "Snak Box", jumlah: 10, bukti: "Snak Box 10" })] }),
      teks: "Snak Box 10", menu: MENU, pesananAktif: [], sekarang: SEKARANG });
    expect(hasil.pertanyaan).toContain("Maksudnya Snack Box?");
    expect(hasil.pemeriksaan.map(({ kolom }) => kolom)).not.toContain("menu_lain.0");
  });
});

describe("8 alamat dan telepon pelanggan sama", () => {
  it("alamat dinormalkan dan dibandingkan per kata", () => {
    expect(alamatSama("Jalan Melati No. 12", "jl melati 12")).toBe(true);
    expect(alamatSama("Gang Mawar 3", "Gg. Mawar 3")).toBe(true);
    expect(alamatSama("Jl Melati 1", "Jl Melati 12")).toBe(false);
  });
  it("telepon berspasi, bertitik, atau berstrip terbaca", () => {
    expect(teleponDiPesan("wa 0812 3456 7890")).toBe("6281234567890");
    expect(teleponDiPesan("hp 0812.3456.7890")).toBe("6281234567890");
    expect(teleponDiPesan("hp +62 812-3456-7890")).toBe("6281234567890");
  });
  it("teks dan transkrip dikirim ke saran: telepon di transkrip memberi saran", () => {
    const tersimpan = { ...RINA, alamat: null, telepon: "081234567890" };
    const data = { ...pesananRina("Jl. Kaliurang 5"), transkrip: "Bu Rina nomornya 0857 0000 1111" };
    const hasil = periksa({ ekstraksi: data, teks: teksRina("Jl. Kaliurang 5"), menu: MENU, pesananAktif: [], pelanggan: [tersimpan], sekarang: SEKARANG });
    expect(hasil.pemeriksaan.map(({ kolom }) => kolom)).toContain("saran.pelanggan");
  });
});

describe("4 semua pelanggan senama dibandingkan", () => {
  it("ada yang alamatnya sama: itu orangnya, tanpa saran; tidak ada: saran", () => {
    const daftar = [RINA, { ...RINA, id: "p2", alamat: "Jl. Kaliurang 5" }];
    const data = (alamat: string) => ({ pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" }, kirim: kirim({ alamat }) });
    expect(saranPelangganSama({ data: data("Kaliurang 5"), pelanggan: daftar })).toBeNull();
    expect(saranPelangganSama({ data: data("Jl. Gejayan 9"), pelanggan: daftar })?.kolom).toBe("saran.pelanggan");
  });
  it("nama dibalas lain di WhatsApp: pilihan sama/baru direset", () => {
    const lama = { ...pesananRina("Jl. Kaliurang 5"), pelanggan: { nama: "Bu Rina", bukti: "Bu Rina", pilihan: "baru" as const } };
    const jawab = ekstraksi({ menjawab_draf: true, pelanggan: { nama: "Bu Rina Kaliurang", bukti: "Bu Rina Kaliurang" } });
    expect(gabungJawaban(lama, jawab, MENU).pelanggan.pilihan).toBeUndefined();
  });
});

describe("11 awalan nama sama hanya untuk jawaban draf", () => {
  it("pesan baru 'Bu Rina Kaliurang' yang bukan jawaban tidak digabung", () => {
    const lama = pesananRina("Jl. Kaliurang 5");
    const konteks = { pesananAktif: [], orderId: null, sekarang: SEKARANG };
    const nama = { nama: "Bu Rina Kaliurang", bukti: "Bu Rina Kaliurang" };
    expect(jawabanUntukDraf(lama, ekstraksi({ menjawab_draf: false, pelanggan: nama }), "Bu Rina Kaliurang", konteks)).toBe(false);
    expect(jawabanUntukDraf(lama, ekstraksi({ menjawab_draf: true, pelanggan: nama }), "Bu Rina Kaliurang", konteks)).toBe(true);
  });
});

describe("12 syarat Setujui web", () => {
  it("menu di luar daftar tanpa harga menahan Setujui", () => {
    const data = (harga?: number) => ekstraksi({ item: [liwet(harga ? { harga_satuan: harga, bukti_harga: "30rb" } : {})], kirim: kirim({ tanggal: "2026-12-08" }) });
    expect(syaratSetujui("pesanan_baru", data(), null)).toEqual({ boleh: false, kurang: ["item"] });
    expect(syaratSetujui("pesanan_baru", data(30000), null).boleh).toBe(true);
  });
});
