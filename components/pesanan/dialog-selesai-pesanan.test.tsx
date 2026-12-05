import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DaftarPesananSchema } from "@/lib/kontrak";
import contoh from "@/mock/pesanan.json";
import { KartuSelesai } from "@/components/cek/kartu-selesai";
import { ChipBayar, ChipStatusPesanan } from "./bersama";
import { DialogSelesaiPesanan, TEKS_UBAH_TERKUNCI, UbahTerkunci } from "./dialog-selesai-pesanan";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));

const [pertama] = DaftarPesananSchema.parse(contoh).baris;

describe("tandai selesai di web", () => {
  it("chip daftar menampilkan status bayar dan Selesai; pesanan aktif tanpa chip Selesai", () => {
    const html = renderToStaticMarkup(<ChipBayar pesanan={{ ...pertama, status: "selesai", statusBayar: "belum_bayar" }} />);
    expect(html).toContain("Belum bayar");
    expect(html).toContain("Selesai");
    expect(renderToStaticMarkup(<ChipBayar pesanan={{ ...pertama, status: "aktif" }} />)).not.toContain("Selesai");
    expect(renderToStaticMarkup(<ChipStatusPesanan status="selesai" />)).toContain("Selesai");
  });

  it("tombol Tandai selesai aktif dan menjadi nonaktif saat data dimuat ulang", () => {
    const aktif = renderToStaticMarkup(<DialogSelesaiPesanan pesanan={pertama} menunggu={false} onTersimpan={() => {}} />);
    expect(aktif).toContain("Tandai selesai");
    expect(aktif).not.toContain(" disabled=\"\"");
    expect(renderToStaticMarkup(<DialogSelesaiPesanan pesanan={pertama} menunggu onTersimpan={() => {}} />)).toContain(" disabled=\"\"");
  });

  it("Ubah nonaktif dengan alasan yang terhubung ke tombol", () => {
    const html = renderToStaticMarkup(<UbahTerkunci />);
    const [, id] = /aria-describedby="([^"]+)"/.exec(html) ?? [];
    expect(html).toContain(" disabled=\"\"");
    expect(html).toContain(`id="${id}"`);
    expect(html).toContain(TEKS_UBAH_TERKUNCI);
  });

  it("kartu selesai di Perlu dicek hanya baca, dengan sisa tagihan", () => {
    const draf = {
      id: "d1", jenis: "selesai", status: "menunggu", dibuatPada: "2026-12-06T10:00:00.000Z", sumber: "chat", teksAsli: "bu rina sudah diantar",
      mediaUrl: null, data: { pelanggan: { nama: "bu rina", bukti: "bu rina" } }, pemeriksaan: [], pertanyaan: [], saran: {},
      sasaran: { ...pertama, sisa: 200000 }, teksTanya: null,
    } as never;
    const html = renderToStaticMarkup(<KartuSelesai draf={draf} deskripsi="Pesanan terkait akan ditandai selesai." selesai={() => {}} onUrungkan={() => {}} />);
    expect(html).toContain(`Tandai selesai: ${pertama.namaTampil}`);
    expect(html).toContain("Rp200.000");
    expect(html).not.toContain("<input");
  });
});
