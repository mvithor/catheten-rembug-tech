import { describe, expect, it } from "vitest";
import { teksKartu } from "@/lib/wa/teks";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "./contoh";
import { jawabanUntukDraf } from "./gabung";
import { saranPelangganSama, teleponDiPesan, type PelangganTersimpan } from "./pelanggan-sama";
import { periksa } from "./periksa";

const RINA: PelangganTersimpan = { id: "p1", nama: "Bu Rina", namaLain: [], alamat: "Jl. Melati 12", telepon: "081234567890" };
const TEKS = "Bu Rina pesan Paket A 10 box Selasa 8 Des jam 10 diantar ke Jl. Kaliurang km 5, belum bayar";
const data = (alamat: string | null, pilihan?: "sama" | "baru") => ekstraksi({
  pelanggan: { nama: "Bu Rina", bukti: "Bu Rina", ...(pilihan && { pilihan }) },
  item: [item({ menu: "Paket A", jumlah: 10, bukti: "Paket A 10 box" })],
  kirim: kirim({ tanggal: "2026-12-08", frasa_tanggal: "Selasa 8 Des", jam: "10:00", cara: "diantar", alamat,
    bukti: alamat ? "Selasa 8 Des jam 10 diantar ke Jl. Kaliurang km 5" : "Selasa 8 Des jam 10" }),
  bayar: { status: "belum_bayar", nominal: null, bukti: "belum bayar" },
});
const SARAN = "Sudah ada Bu Rina (Jl. Melati 12). Pelanggan yang sama? Bila beda orang, beri pembeda, misalnya 'Bu Rina Kaliurang'.";

describe("nama sama, orang berbeda", () => {
  it("alamat beda dari yang tersimpan: kartu memberi saran pembeda, tidak memblokir", () => {
    const hasil = periksa({ ekstraksi: data("Jl. Kaliurang km 5"), teks: TEKS, menu: MENU, pesananAktif: [], pelanggan: [RINA], sekarang: SEKARANG });
    expect(hasil.pemeriksaan).toContainEqual({ kolom: "saran.pelanggan", lulus: false, pesan: SARAN });
    expect(hasil.pertanyaan).toEqual([]);
    const kartu = teksKartu({ jenis: "pesanan_baru", data: hasil.data, pemeriksaan: hasil.pemeriksaan, menu: MENU });
    expect(kartu).toContain(SARAN);
    expect(kartu).not.toContain("Belum jelas");
  });

  it("tanpa saran bila alamat sama, kosong, atau pemilik sudah memilih", () => {
    const tanpa = (alamat: string | null, pelanggan = [RINA], pilihan?: "sama" | "baru") =>
      saranPelangganSama({ data: data(alamat, pilihan), teks: "", pelanggan });
    expect(tanpa("jl melati 12")).toBeNull();
    expect(tanpa("Melati 12, Sleman")).toBeNull();
    expect(tanpa(null)).toBeNull();
    expect(tanpa("Jl. Kaliurang km 5", [{ ...RINA, alamat: null, telepon: null }])).toBeNull();
    expect(tanpa("Jl. Kaliurang km 5", [RINA], "sama")).toBeNull();
    expect(tanpa("Jl. Kaliurang km 5", [RINA], "baru")).toBeNull();
    expect(tanpa("Jl. Kaliurang km 5", [{ ...RINA, nama: "Bu Rini" }])).toBeNull();
  });

  it("telepon di pesan beda dari yang tersimpan juga memberi saran", () => {
    expect(teleponDiPesan("nomornya 0812-3456-7890 ya")).toBe("6281234567890");
    const saran = saranPelangganSama({ data: data(null), teks: "Bu Rina 085700001111", pelanggan: [RINA] });
    expect(saran?.pesan).toContain("Sudah ada Bu Rina (Jl. Melati 12)");
    expect(saranPelangganSama({ data: data(null), teks: "Bu Rina 0812 3456 7890", pelanggan: [RINA] })).toBeNull();
  });

  it("balasan pembeda di WhatsApp diterima sebagai jawaban draf, bukan pesanan baru", () => {
    const lama = data("Jl. Kaliurang km 5");
    const jawaban = ekstraksi({ menjawab_draf: true, pelanggan: { nama: "Bu Rina Kaliurang", bukti: "Bu Rina Kaliurang" } });
    expect(jawabanUntukDraf(lama, jawaban, "Bu Rina Kaliurang", { pesananAktif: [], orderId: null, sekarang: SEKARANG })).toBe(true);
    const lain = ekstraksi({ pelanggan: { nama: "Bu Sari", bukti: "Bu Sari" } });
    expect(jawabanUntukDraf(lama, lain, "Bu Sari", { pesananAktif: [], orderId: null, sekarang: SEKARANG })).toBe(false);
  });
});
