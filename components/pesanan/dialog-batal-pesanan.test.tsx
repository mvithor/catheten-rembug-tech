import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DaftarPesananSchema } from "@/lib/kontrak";
import contoh from "@/mock/pesanan.json";
import { DialogBatalPesanan, RingkasanBatal, teksPengembalian } from "./dialog-batal-pesanan";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const [pertama] = DaftarPesananSchema.parse(contoh).baris;

describe("dialog batalkan pesanan", () => {
  it("meringkas pesanan dan memperingatkan pembayaran yang perlu dikembalikan", () => {
    const html = renderToStaticMarkup(<RingkasanBatal pesanan={{ ...pertama, dibayar: 500000 }} />);
    expect(html).toContain("Sudah dibayar Rp500.000. Kembalikan ke pelanggan di luar aplikasi.");
    expect(html).toContain(pertama.item[0].namaMenu);
    expect(teksPengembalian(500000)).toBe("Sudah dibayar Rp500.000. Kembalikan ke pelanggan di luar aplikasi.");
  });

  it("tanpa pembayaran tidak menampilkan peringatan", () => {
    const html = renderToStaticMarkup(<RingkasanBatal pesanan={{ ...pertama, dibayar: 0 }} />);
    expect(html).not.toContain("Kembalikan ke pelanggan");
  });

  it("tombol pemicu aktif, bukan label Segera", () => {
    const html = renderToStaticMarkup(<DialogBatalPesanan pesanan={pertama} onTersimpan={() => {}} />);
    expect(html).toContain("Batalkan pesanan");
    expect(html).not.toContain("Segera");
    expect(html).not.toMatch(/ disabled(=""|\s|>)/);
  });
});
