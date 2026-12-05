import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DaftarPesananSchema } from "@/lib/kontrak";
import contoh from "@/mock/pesanan.json";
import { alasanTidakBisaSelesai, KartuSelesai } from "@/components/cek/kartu-selesai";
import { ChipBayar, ChipStatusPesanan } from "./bersama";
import { AlasanUbahTerkunci, DialogSelesaiPesanan, TEKS_UBAH_TERKUNCI, UbahTerkunci } from "./dialog-selesai-pesanan";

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

  it("butir 6a: Ubah nonaktif di bilah bawah, alasannya di badan halaman dan terhubung lewat aria-describedby", () => {
    const tombol = renderToStaticMarkup(<UbahTerkunci idAlasan="alasan-ubah" />);
    expect(tombol).toContain(" disabled=\"\"");
    expect(tombol).toContain('aria-describedby="alasan-ubah"');
    expect(tombol).not.toContain(TEKS_UBAH_TERKUNCI);
    expect(renderToStaticMarkup(<AlasanUbahTerkunci id="alasan-ubah" />)).toBe(
      `<p id="alasan-ubah" class="text-caption text-muted-foreground">${TEKS_UBAH_TERKUNCI}</p>`,
    );
  });

  it("butir 6b: chip daftar seluler bertumpuk ke bawah agar nama tidak tergerus", () => {
    const html = renderToStaticMarkup(<ChipBayar pesanan={{ ...pertama, status: "selesai" }} className="shrink-0 flex-col flex-nowrap items-end" />);
    const [, kelas] = /^<span class="([^"]+)"/.exec(html) ?? [];
    expect(kelas.split(" ")).toEqual(expect.arrayContaining(["flex-col", "flex-nowrap", "items-end", "shrink-0"]));
    expect(kelas.split(" ")).not.toContain("flex-wrap");
  });

  it("butir 6c: Setujui kartu selesai nonaktif dengan alasan yang terlihat", () => {
    expect(alasanTidakBisaSelesai({ ...pertama, status: "selesai" }, "2026-12-06")).toBe("Pesanan ini sudah ditandai selesai. Tolak kartu ini.");
    expect(alasanTidakBisaSelesai({ ...pertama, status: "aktif", tanggalKirim: "2026-12-09" }, "2026-12-06"))
      .toContain("dijadwalkan Rabu, 9 Des");
    expect(alasanTidakBisaSelesai({ ...pertama, status: "aktif", tanggalKirim: "2026-12-06" }, "2026-12-06")).toBeNull();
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
