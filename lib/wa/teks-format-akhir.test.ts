// Tinjauan akhir teks WhatsApp: pemotongan tidak merusak format atau angka, angka kartu jujur,
// satuan tidak dipaksa "box", dan data pengguna tidak menyusup ke format pesan.
import { describe, expect, it } from "vitest";
import type { PesananRingkas } from "@/lib/kontrak";
import { ekstraksi, item, kirim, MENU, pesanan } from "@/lib/periksa/contoh";
import { formatSeimbang, potongAman } from "./format-wa";
import { teksKartu, penjelasanSasaran, teksTersimpan } from "./teks";
import { teksJawab } from "./teks-jawab";
import { teksKartuSelesai } from "./teks-selesai";

const NAMA_PANJANG = ["Nasi Kuning Komplit Spesial Tumpeng Mini", "Ayam Bakar Madu Rempah Pilihan Dapur", "Paket Snack Box Premium Isi Lima",
  "Bakmi Goreng Jawa Pedas Manis Telur", "Sate Lilit Bali Kuah Pedas Segar", "Es Teh Tarik Gula Aren Dingin Sekali"];
const SATUAN = "https://contoh.invalid/masuk?t=abc";

const hitung = (teks: string, tanda: string) => teks.split(tanda).length - 1;
const rapi = (teks: string) => {
  expect(teks.length).toBeLessThanOrEqual(1024);
  expect(hitung(teks, "*") % 2).toBe(0);
  expect(hitung(teks, "~") % 2).toBe(0);
  expect(formatSeimbang(teks)).toBe(true);
};

const enam = NAMA_PANJANG.map((namaMenu, i) => ({ namaMenu, jumlah: 25 + i, hargaSatuan: 35000 }));
// Dua puluh item memaksa daftar diringkas di semua jenis kartu.
const banyak = Array.from({ length: 20 }, (_, i) => `${NAMA_PANJANG[i % 6]} ${i + 1}`);
const itemBanyak = banyak.map((namaMenu, i) => ({ namaMenu, jumlah: 25 + i, hargaSatuan: 35000 }));
const total = enam.reduce((n, i) => n + i.jumlah * i.hargaSatuan, 0);
const totalBanyak = itemBanyak.reduce((n, i) => n + i.jumlah * i.hargaSatuan, 0);
const besar = { ...pesanan("besar", "Bu Rina Wulandari", "2026-12-06", 20), item: itemBanyak, total: totalBanyak, dibayar: 1_000_000,
  statusBayar: "dp" as const, cara: "diantar" as const, alamat: "Jl. Mawar 5" };

const ringkas = (id: string, nama: string): PesananRingkas => ({
  id, namaTampil: nama, tanggalKirim: "2026-12-06", jamKirim: "11:00", cara: "diantar", alamat: null, status: "aktif", sumber: "chat",
  item: enam, totalBox: 100, total, dibayar: 0, sisa: total, statusBayar: "belum_bayar",
} as PesananRingkas);

describe("pemotong aman", () => {
  it("tidak memotong di dalam tanda format dan tidak memotong angka", () => {
    const teks = "Paket A × *25 box* · belum bayar *Rp2.500.000*";
    for (let batas = 8; batas < teks.length; batas++) {
      const hasil = potongAman(teks, batas);
      expect(hasil.length).toBeLessThanOrEqual(batas);
      expect(formatSeimbang(hasil)).toBe(true);
      expect(hasil.replace("…", "")).not.toMatch(/\d$/);
    }
    expect(potongAman("pendek", 20)).toBe("pendek");
    expect(formatSeimbang("lihat https://x.invalid/t_abc_def")).toBe(true);
  });
});

describe("butir 1: enam item panjang di tiap jenis kartu", () => {
  it("jawaban jadwal dan pesanan: bagian bayar utuh, hanya item yang diringkas", () => {
    const jadwal = teksJawab({ jenis: "jadwal", tanggal: "2026-12-06", menu: null, pesanan: [ringkas("a", "Bu Rina"), ringkas("b", "Pak Budi")],
      total: 2, totalBox: 200, tujuan: "/" }, SATUAN)[0];
    rapi(jadwal);
    for (const baris of jadwal.split("\n").filter((b) => b.includes(" · ") && b.includes("belum bayar"))) {
      expect(baris).toMatch(/belum bayar \*Rp[\d.]+\*$/);
      expect(baris).toContain("lainnya");
      expect(baris.length).toBeLessThanOrEqual(150);
    }
    expect(jadwal).toContain(`Lihat jadwal: ${SATUAN}`);

    const daftar = teksJawab({ jenis: "pesanan", saring: { nama: null, dari: null, sampai: null, statusBayar: null, topik: null, menu: null },
      pesanan: [ringkas("a", "Bu Rina"), ringkas("b", "Pak Budi")], total: 2, totalSisa: null, tujuan: "/pesanan" }, SATUAN)[0];
    rapi(daftar);
    expect(daftar.split("\n").filter((b) => b.includes("belum bayar")).every((b) => /\*Rp[\d.]+\*$/.test(b))).toBe(true);
  });

  it("satu pesanan dengan enam item: total dan sisa tetap ada", () => {
    const teks = teksJawab({ jenis: "pesanan", saring: { nama: "Bu Rina", dari: null, sampai: null, statusBayar: null, topik: null, menu: null },
      pesanan: [ringkas("a", "Bu Rina")], total: 1, totalSisa: null, tujuan: "/pesanan" }, SATUAN)[0];
    rapi(teks);
    expect(teks).toContain("Total *Rp");
    expect(teks).toContain("Sisa *Rp");
  });

  it("kartu selesai: Sisa dan penutup tidak hilang, tidak ada * ganjil", () => {
    const teks = teksKartuSelesai(besar, "Bu Rina", MENU);
    rapi(teks);
    expect(teks).toContain("Sisa tagihan *Rp");
    expect(teks).toContain("_Periksa, lalu ketuk tombol._");
    expect(teks).toContain("lainnya");
  });

  it("kartu batal: item jadi daftar, total, Sudah DP, dan penutup tetap ada", () => {
    const teks = teksKartu({ jenis: "batal", data: ekstraksi({ intent: "batal" }), menu: MENU, sasaran: besar, pemeriksaan: [] });
    rapi(teks);
    expect(teks).toContain("Total Rp");
    expect(teks).toContain("Sudah DP *Rp1.000.000*");
    expect(teks).toContain("_Ketuk Setujui untuk membatalkan._");
    expect(teks).toContain("dan ");
  });

  it("kartu ubah dengan banyak item: total, sisa, dan penutup tetap ada", () => {
    const data = ekstraksi({ intent: "ubah", pelanggan: { nama: "Bu Rina", bukti: "bu rina" },
      item: banyak.map((menu, i) => item({ menu, jumlah: 30 + i, harga_satuan: 36000, bukti: `${menu} ${30 + i}` })) });
    const teks = teksKartu({ jenis: "ubah", data, menu: [], sasaran: besar, pemeriksaan: [] });
    rapi(teks);
    expect(teks).toContain("Total: ~Rp");
    expect(teks).toContain("Sisa: ~Rp");
    expect(teks).toContain("_Periksa, lalu ketuk tombol._");
    expect(teks).toContain("lainnya");
  });

  it("kartu pesanan baru dengan enam item: total dan penutup tetap ada", () => {
    const data = ekstraksi({ pelanggan: { nama: "Bu Rina", bukti: "bu rina" }, kirim: kirim({ tanggal: "2026-12-06", cara: "diambil" }),
      item: banyak.map((menu, i) => item({ menu, jumlah: 25 + i, harga_satuan: 35000, bukti: `${menu} ${25 + i}` })) });
    const teks = teksKartu({ jenis: "pesanan_baru", data, menu: [], pemeriksaan: [] });
    rapi(teks);
    expect(teks).toContain("lainnya");
    expect(teks).toContain("Total *Rp");
    expect(teks).toContain("_Periksa, lalu ketuk tombol._");
  });
});

describe("butir 2: angka kartu ubah dan bayar", () => {
  const rina = { ...pesanan("rina", "Bu Rina", "2026-12-06", 20), item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }, { namaMenu: "Snack Box", jumlah: 10, hargaSatuan: 15000 }],
    total: 850000, dibayar: 300000, statusBayar: "dp" as const, cara: "diantar" as const, alamat: "Jl. Mawar 5" };

  it("menu dihapus: baris Harga satuan tidak ditulis dengan 'Belum dicatat'", () => {
    const data = ekstraksi({ intent: "ubah", pelanggan: { nama: "Bu Rina", bukti: "bu rina" }, item: [item({ menu: "Snack Box", jumlah: 0, bukti: "snack box jadi 0" })] });
    const teks = teksKartu({ jenis: "ubah", data, menu: MENU, sasaran: rina, pemeriksaan: [] });
    expect(teks).toContain("Snack Box: ~10~ → *dihapus*");
    expect(teks).not.toContain("Belum dicatat");
    expect(teks).not.toContain("Harga Snack Box");
  });

  it("sudah DP tanpa nominal: baris Sisa tidak ditulis bila sisa tidak berubah", () => {
    const data = ekstraksi({ intent: "ubah", pelanggan: { nama: "Bu Rina", bukti: "bu rina" }, bayar: { status: "dp", nominal: null, bukti: "sudah dp" },
      kirim: kirim({ jam: "13:00" }) });
    const teks = teksKartu({ jenis: "ubah", data, menu: MENU, sasaran: rina, pemeriksaan: [] });
    expect(teks).not.toContain("Sisa:");
  });

  it("total turun di bawah yang dibayar: tidak ditulis lunas", () => {
    const data = ekstraksi({ intent: "ubah", pelanggan: { nama: "Bu Rina", bukti: "bu rina" },
      item: [item({ menu: "Paket A", jumlah: 1, bukti: "paket a jadi 1" }), item({ menu: "Snack Box", jumlah: 0, bukti: "snack box jadi 0" })] });
    const teks = teksKartu({ jenis: "ubah", data, menu: MENU, sasaran: rina, pemeriksaan: [] });
    expect(teks).not.toContain("lunas");
  });

  it("info bayar tanpa nominal: tidak ada baris Sisa", () => {
    const data = ekstraksi({ intent: "info_bayar", bayar: { status: "dp", nominal: null, bukti: "sudah dp" } });
    expect(teksKartu({ jenis: "info_bayar", data, menu: MENU, sasaran: rina, pemeriksaan: [] })).not.toContain("Sisa:");
  });
});

describe("butir 3: satuan tidak dipaksa box", () => {
  it("tanpa data satuan hanya angka; dengan satuan ikut ditulis", () => {
    const dasar = { jenis: "pesanan", saring: { nama: null, dari: null, sampai: null, statusBayar: null, topik: null, menu: null }, total: 1, totalSisa: null, tujuan: "/" } as const;
    const tanpa = teksJawab({ ...dasar, pesanan: [{ ...ringkas("a", "Bu Rina"), item: [{ namaMenu: "Nasi Kotak", jumlah: 25, hargaSatuan: 1 }] }] }, SATUAN)[0];
    expect(tanpa).toContain("Nasi Kotak × *25*");
    expect(tanpa).not.toContain("25 box");
    const dengan = teksJawab({ ...dasar, pesanan: [{ ...ringkas("a", "Bu Rina"), item: [{ namaMenu: "Nasi Kotak", jumlah: 25, hargaSatuan: 1, satuan: "porsi" } as never] }] }, SATUAN)[0];
    expect(dengan).toContain("Nasi Kotak × *25 porsi*");
  });
});

describe("butir 4: nama dan menu tidak menyusup ke format", () => {
  const jahat = "Bu *Rina* _x_ ~y~ `z`\nPalsu";
  const menuJahat = "Nasi_Kuning\n*Palsu*";
  const sasaranJahat = { ...pesanan("j", jahat, "2026-12-06", 20), item: [{ namaMenu: menuJahat, jumlah: 5, hargaSatuan: 1000 }], total: 5000, dibayar: 0,
    statusBayar: "belum_bayar" as const, alamat: "Jl. *Mawar*\nNo 5" };
  const aman = (teks: string) => {
    expect(teks).toContain("Bu Rina x y z Palsu");
    expect(teks).not.toMatch(/Bu \*Rina/);
    expect(teks).not.toContain("`");
    expect(teks).not.toContain("Nasi_Kuning");
    expect(teks.split("\n").some((b) => /^Nasi ?Kuning Palsu/.test(b) || b.includes("NasiKuning Palsu"))).toBe(true);
    rapi(teks);
  };

  it("kartu pesanan baru, ubah, batal, dan selesai", () => {
    const data = ekstraksi({ pelanggan: { nama: jahat, bukti: null }, item: [item({ menu: menuJahat, jumlah: 7, bukti: "x" })],
      kirim: kirim({ tanggal: "2026-12-06", cara: "diantar", alamat: "Jl. *Mawar*\nNo 5" }) });
    aman(teksKartu({ jenis: "pesanan_baru", data, menu: [], pemeriksaan: [] }));
    aman(teksKartu({ jenis: "ubah", data: { ...data, intent: "ubah" }, menu: [], sasaran: sasaranJahat, pemeriksaan: [] }));
    aman(teksKartu({ jenis: "batal", data: { ...data, intent: "batal" }, menu: [], sasaran: sasaranJahat, pemeriksaan: [] }));
    aman(teksKartuSelesai(sasaranJahat, jahat, []));
    const ubah = teksKartu({ jenis: "ubah", data: { ...data, intent: "ubah", kirim: { ...data.kirim, alamat: "Jl. *Baru*\nNo 9" } }, menu: [], sasaran: sasaranJahat, pemeriksaan: [] });
    expect(ubah).toContain("~Jl. Mawar No 5~ → *Jl. Baru No 9*");
  });

  it("pilihan sasaran dan saran memakai versi WhatsApp yang bersih", () => {
    const hasil = (ubahan: object) => ({ data: ekstraksi({ intent: "batal", pelanggan: { nama: "Pak Zul", bukti: "pak zul" } }), orderId: null,
      pilihanSasaran: [], saranSasaran: [], pemeriksaan: [], ...ubahan }) as never;
    aman(penjelasanSasaran(hasil({ pilihanSasaran: [sasaranJahat, { ...sasaranJahat, id: "k" }] }))!.wa);
    aman(penjelasanSasaran(hasil({ saranSasaran: [sasaranJahat] }))!.wa);
  });

  it("hasil Setujui", () => {
    aman(teksTersimpan({ tanggalKirim: "2026-12-06", jumlahPesanan: 1, itemHarian: [], tautan: "https://x/t",
      pesanan: { nama: jahat, item: [{ namaMenu: menuJahat, jumlah: 5 }] }, untukPelanggan: true }).pemilik);
  });
});
