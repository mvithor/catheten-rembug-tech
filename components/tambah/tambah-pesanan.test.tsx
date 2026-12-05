import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TambahPesanan } from "./tambah-pesanan";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/tambah",
}));

describe("TambahPesanan", () => {
  it("membatasi kolom Tempel teks 2000 karakter dan belum menampilkan penghitung saat kosong", () => {
    const html = renderToStaticMarkup(<TambahPesanan />);
    expect(html).toMatch(/<textarea[^>]*maxLength="2000"/);
    expect(html).toContain('id="sisa-tambah"');
    expect(html).not.toContain("karakter");
  });
});
