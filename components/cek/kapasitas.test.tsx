import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Draf } from "@/lib/kontrak";
import { DaftarMasak } from "@/components/hari-ini/panel-harian";
import { KOLOM_KAPASITAS } from "@/lib/periksa/kapasitas";
import { KartuKeputusan, pesanRagu } from "./kartu-keputusan";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/cek",
}));

const PESAN = "Minggu, 6 Des jadi 185 box, kapasitas 150.";
const menu = [{ id: "a44759ac-5ba7-45d7-8b7c-a8aff140e8db", nama: "Snack Box", satuan: "box", harga: 12_000 }];
const draf = (pemeriksaan: Draf["pemeriksaan"]) => ({
  id: "6b1a8c1e-2d7c-4a43-9a51-0d6f4c2b9e11", jenis: "pesanan_baru", status: "menunggu",
  dibuatPada: "2026-12-05T03:00:00.000Z", sumber: "chat", teksAsli: "Ayu snack box 85 minggu", mediaUrl: null,
  data: {
    versi: "1", transkrip: null, intent: "pesanan_baru", menjawab_draf: false, pelanggan: { nama: "Ayu", bukti: null },
    item: [{ menu: "Snack Box", teks: "snack box", jumlah: 85, selisih: null, bukti: null }],
    kirim: { tanggal: "2026-12-06", frasa_tanggal: "minggu", jam: "10:00", bagian_hari: null, cara: "diambil", alamat: null, bukti: null },
    bayar: { status: "lunas", nominal: null, bukti: null }, ragu: [], pertanyaan: [],
  },
  pemeriksaan, pertanyaan: [], saran: {}, sasaran: null,
}) as unknown as Draf;
const kartu = (d: Draf) => renderToStaticMarkup(
  <KartuKeputusan draf={d} menu={menu as never} judul="Pesanan baru" deskripsi="" posisi="1 dari 1" selesai={() => {}} onUrungkan={() => {}} />,
);

describe("tanda kapasitas di kartu Perlu dicek", () => {
  it("tampil sebagai catatan perlu dicek dengan ikon dan kata, dan ikut konfirmasi Setujui", () => {
    const d = draf([{ kolom: KOLOM_KAPASITAS, lulus: false, pesan: PESAN }]);
    const html = kartu(d);
    expect(html).toContain(`Perlu dicek. </span>Lewat kapasitas: ${PESAN}`);
    expect(html).toContain("bg-perlu-cek-bg");
    expect(pesanRagu(d)).toEqual([PESAN]);
  });

  it("tanpa tanda bila tidak ada pemeriksaan kapasitas", () => {
    expect(kartu(draf([]))).not.toContain("Lewat kapasitas");
  });
});

describe("daftar masak Hari ini", () => {
  const daftar = [{ namaMenu: "Paket A", jumlah: 100 }, { namaMenu: "Snack Box", jumlah: 60 }];

  it("kapasitas diisi: 160 / 150 box dan penanda lewat dengan kata", () => {
    const html = renderToStaticMarkup(<DaftarMasak daftar={daftar} kapasitas={150} />);
    expect(html.replace(/<[^>]+>/g, "")).toContain("160 / 150 box dari kapasitas masak per hari");
    expect(html).toContain("Lewat kapasitas 10 box.");
  });

  it("ada item bersatuan selain box: label box/porsi", () => {
    const html = renderToStaticMarkup(<DaftarMasak daftar={daftar} kapasitas={150} satuan="box/porsi" />);
    expect(html.replace(/<[^>]+>/g, "")).toContain("160 / 150 box/porsi dari kapasitas masak per hari");
    expect(html).toContain("Lewat kapasitas 10 box/porsi.");
  });

  it("di bawah kapasitas tanpa penanda; kapasitas kosong tetap tampilan lama", () => {
    const pas = renderToStaticMarkup(<DaftarMasak daftar={daftar} kapasitas={160} />);
    expect(pas).not.toContain("Lewat kapasitas");
    expect(pas).toContain("kapasitas masak per hari");
    const lama = renderToStaticMarkup(<DaftarMasak daftar={daftar} kapasitas={null} />);
    expect(lama).toContain(">160 box</p>");
    expect(lama).not.toContain("kapasitas");
  });
});
