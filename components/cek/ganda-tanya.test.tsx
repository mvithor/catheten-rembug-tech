import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DrafSchema, type Draf } from "@/lib/kontrak";
import { KOLOM_ANGKA_BELUM_DIPAKAI } from "@/lib/periksa/batas";
import { pesanGanda, salinTeksTanya } from "./ganda-tanya";
import { KartuKeputusan, pesanRagu } from "./kartu-keputusan";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/cek",
}));

const PESAN_GANDA = "Mungkin ganda. Sudah ada pesanan Ayu, Jumat, 11 Des, Snack Box 25 (disetujui).";
const TEKS_TANYA = "Halo Bu Ayu 🙏\nJam kirimnya jam berapa nggih?";
const menu = [{ id: "a44759ac-5ba7-45d7-8b7c-a8aff140e8db", nama: "Snack Box", satuan: "box", harga: 12_000 }];

function buatDraf(isi: Partial<Draf> = {}): Draf {
  return {
    id: "6b1a8c1e-2d7c-4a43-9a51-0d6f4c2b9e11",
    jenis: "pesanan_baru",
    status: "menunggu",
    dibuatPada: "2026-12-05T03:00:00.000Z",
    sumber: "chat",
    teksAsli: "Ayu pesen snack box 25 kanggo jumat",
    mediaUrl: null,
    data: {
      versi: "1",
      transkrip: null,
      intent: "pesanan_baru",
      menjawab_draf: false,
      pelanggan: { nama: "Ayu", bukti: null },
      item: [{ menu: "Snack Box", teks: "snack box", jumlah: 25, selisih: null, bukti: null }],
      kirim: { tanggal: "2026-12-11", frasa_tanggal: "jumat", jam: null, bagian_hari: null, cara: "diambil", alamat: null, bukti: null },
      bayar: { status: "belum_bayar", nominal: null, bukti: null },
      ragu: [],
      pertanyaan: [],
    },
    pemeriksaan: [],
    pertanyaan: [],
    saran: {},
    sasaran: null,
    ...isi,
  } as Draf;
}

const renderKartu = (draf: Draf) => renderToStaticMarkup(
  <KartuKeputusan draf={draf} menu={menu as never} judul="Pesanan baru" deskripsi="" posisi="1 dari 1" selesai={() => {}} onUrungkan={() => {}} />,
);

describe("judul kartu", () => {
  it("nama ditandai: titik tengah dan huruf kecil, bukan 'dari Nama belum jelas'", () => {
    const html = renderKartu(buatDraf({ pemeriksaan: [{ kolom: "pelanggan.nama", lulus: false, pesan: "Nama belum jelas." }] }));
    expect(html).toContain("Pesanan baru · nama belum jelas</h2>");
    expect(html).not.toContain("dari Nama belum jelas");
  });

  it("nama jelas: 'Pesanan baru dari Ayu'", () => {
    expect(renderKartu(buatDraf())).toContain("Pesanan baru dari Ayu</h2>");
  });
});

describe("sasaran yang sudah batal", () => {
  it("menampilkan peringatan dan mengunci Setujui", () => {
    const sasaran = {
      id: "0a8f0f5e-7a43-4c5b-9a59-8e0d7b0c1d22", namaTampil: "Bu Rina", tanggalKirim: "2026-12-11", jamKirim: null,
      cara: null, alamat: null, status: "batal" as const, sumber: "chat" as const,
      item: [{ namaMenu: "Snack Box", jumlah: 25, hargaSatuan: 12000 }], totalBox: 25, total: 300000,
      dibayar: 0, sisa: 300000, statusBayar: "belum_bayar" as const,
    };
    const html = renderKartu(buatDraf({ jenis: "batal", sasaran }));
    expect(html).toContain("Pesanan Bu Rina sudah dibatalkan. Kartu ini tidak bisa disetujui.");
    expect(html).toContain("Pesanan terkait sudah dibatalkan.");
    expect(renderKartu(buatDraf({ jenis: "batal", sasaran: { ...sasaran, status: "aktif" } }))).not.toContain("sudah dibatalkan");
  });
});

it("U4 Perlu dicek menampilkan perubahan jumlah, tanggal, alamat, dan pembayaran lama", () => {
  const data = buatDraf().data;
  const sasaran: NonNullable<Draf["sasaran"]> = {
    id: "0a8f0f5e-7a43-4c5b-9a59-8e0d7b0c1d22", namaTampil: "Bu Rina", tanggalKirim: "2026-12-11", jamKirim: "10:00",
    cara: "diantar", alamat: "Jalan Contoh 10", status: "aktif", sumber: "chat",
    item: [{ namaMenu: "Snack Box", jumlah: 20, hargaSatuan: 12000 }], totalBox: 20, total: 240000,
    dibayar: 100000, sisa: 140000, statusBayar: "dp",
  };
  const html = renderKartu(buatDraf({ jenis: "ubah", sasaran, data: { ...data, intent: "ubah", kirim: {
    ...data.kirim, tanggal: null, cara: null,
  } } }));
  for (const isi of ["Perubahan pesanan Bu Rina", "<span>20</span>", "<strong>25</strong>", "Jumat, 11 Des", "10.00",
    "Jalan Contoh 10", "DP Rp100.000", "(tidak berubah)", 'aria-expanded="false"', "Setujui", "Tolak"]) {
    expect(html).toContain(isi);
  }
});

it("U8 dan U9 Perlu dicek menampilkan peringatan foto dan harga nota tanpa mengunci Setujui", () => {
  const data = buatDraf().data;
  const html = renderKartu(buatDraf({ sumber: "foto", data: {
    ...data, item: [{ ...data.item[0], jumlah: 10, harga_satuan: 40000 }],
    bayar: { status: "dp", nominal: 300000, bukti: "DP 300rb" },
  }, pemeriksaan: [
    { kolom: "media", lulus: false, pesan: "Tanggal, jumlah, dan nominal dari foto, cek ulang." },
    { kolom: "harga.0", lulus: false, pesan: "Snack Box: harga beda dari daftar menu (Rp12.000)." },
  ] }));
  expect(html).toContain("Tanggal, jumlah, dan nominal dari foto, cek ulang.");
  expect(html).toContain("harga beda dari daftar menu");
  expect(html).toContain("Harga satuan Rp40.000");
  expect(html.match(/<button[^>]*id="setujui-draf"[^>]*>/)?.[0]).not.toMatch(/ disabled[ =>]/);
});

it("Perlu dicek menampilkan angka yang tertinggal sebelum kolom pesanan", () => {
  const pesan = "Belum dipakai dari pesan: 150 box, Rp17.000. Periksa sebelum setuju.";
  const draf = buatDraf({ pemeriksaan: [{ kolom: KOLOM_ANGKA_BELUM_DIPAKAI, lulus: false, pesan }] });
  const html = renderKartu(draf);
  expect(html).toContain(pesan);
  expect(html.indexOf(pesan)).toBeLessThan(html.indexOf("Kolom pesanan"));
  expect(html).not.toContain("Angka cocok dengan pesan.");
  expect(pesanRagu(draf)).toContain(pesan);
});

describe("peringatan pesanan ganda", () => {
  const ganda = { kolom: "ganda", lulus: false, pesan: PESAN_GANDA };

  it("tampil di atas kartu bila ada entri ganda yang gagal", () => {
    const html = renderKartu(buatDraf({ pemeriksaan: [ganda] }));
    expect(html).toContain("Peringatan pesanan ganda");
    expect(html).toContain(PESAN_GANDA);
    expect(html.indexOf("Peringatan pesanan ganda")).toBeLessThan(html.indexOf("Kolom pesanan"));
    expect(html.split(PESAN_GANDA)).toHaveLength(2);
  });

  it("tidak tampil bila tidak ada entri ganda atau entri ganda lulus", () => {
    expect(renderKartu(buatDraf())).not.toContain("Peringatan pesanan ganda");
    expect(renderKartu(buatDraf({ pemeriksaan: [{ ...ganda, lulus: true, pesan: "Tidak ganda." }] }))).not.toContain("Peringatan pesanan ganda");
  });

  it("tidak dihitung sebagai kolom ragu dan tidak menyorot isian", () => {
    const draf = buatDraf({ pemeriksaan: [ganda] });
    expect(pesanGanda(draf.pemeriksaan)).toEqual([PESAN_GANDA]);
    expect(pesanRagu(draf)).toEqual([]);
    const html = renderKartu(draf);
    expect(html).not.toContain("kolom belum dicek");
    expect(html).not.toContain("-ragu\"");
    expect(html).toContain("Tidak ada kolom yang ditandai.");
  });
});

describe("tombol Salin teks tanya", () => {
  it("tampil hanya bila teksTanya terisi", () => {
    expect(renderKartu(buatDraf({ teksTanya: TEKS_TANYA }))).toContain("Salin teks tanya");
    for (const teksTanya of [undefined, null, "", "  \n "]) {
      expect(renderKartu(buatDraf({ teksTanya }))).not.toContain("Salin teks tanya");
    }
  });

  describe("salinTeksTanya", () => {
    const writeText = vi.fn();
    beforeEach(() => {
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      writeText.mockReset();
      toast.success.mockReset();
      toast.error.mockReset();
    });
    afterEach(() => vi.unstubAllGlobals());

    it("menyalin teks persis dan memberi toast", async () => {
      writeText.mockResolvedValue(undefined);
      await expect(salinTeksTanya(TEKS_TANYA)).resolves.toBe(true);
      expect(writeText).toHaveBeenCalledWith(TEKS_TANYA);
      expect(toast.success).toHaveBeenCalledWith("Teks tanya tersalin");
    });

    it("melaporkan gagal bila papan klip ditolak", async () => {
      writeText.mockRejectedValue(new Error("ditolak"));
      await expect(salinTeksTanya(TEKS_TANYA)).resolves.toBe(false);
      expect(toast.error).toHaveBeenCalled();
      expect(toast.success).not.toHaveBeenCalled();
    });
  });
});

describe("DrafSchema", () => {
  it("menerima draf dengan dan tanpa teksTanya", () => {
    const tanpa = buatDraf();
    expect("teksTanya" in tanpa).toBe(false);
    expect(DrafSchema.safeParse(tanpa).success).toBe(true);
    expect(DrafSchema.safeParse(buatDraf({ teksTanya: TEKS_TANYA })).success).toBe(true);
    expect(DrafSchema.safeParse(buatDraf({ teksTanya: null })).success).toBe(true);
    expect(DrafSchema.safeParse(buatDraf({ pemeriksaan: [{ kolom: "ganda", lulus: false, pesan: PESAN_GANDA }] })).success).toBe(true);
  });
});
