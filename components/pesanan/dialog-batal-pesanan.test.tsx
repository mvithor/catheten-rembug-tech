import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DaftarPesananSchema } from "@/lib/kontrak";
import contoh from "@/mock/pesanan.json";
import detail from "@/mock/pesanan-detail.json";
import { PesananDetailSchema } from "@/lib/kontrak";
import { ChipBayar } from "./bersama";
import { Rincian } from "./detail-pesanan";
import { DialogBatalPesanan, RingkasanBatal, teksPengembalian } from "./dialog-batal-pesanan";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));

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
    const html = renderToStaticMarkup(<DialogBatalPesanan pesanan={pertama} menunggu={false} onTersimpan={() => {}} />);
    expect(html).toContain("Batalkan pesanan");
    expect(html).not.toContain("Segera");
    expect(html).not.toMatch(/ disabled(=""|\s|>)/);
  });

  it("pemicu nonaktif saat detail dimuat ulang atau galat", () => {
    const html = renderToStaticMarkup(<DialogBatalPesanan pesanan={pertama} menunggu onTersimpan={() => {}} />);
    expect(html).toMatch(/ disabled=""/);
  });
});

describe("tampilan pesanan batal", () => {
  const contohDetail = PesananDetailSchema.parse(detail);

  it("chip Dibatalkan menggantikan chip bayar", () => {
    const html = renderToStaticMarkup(<ChipBayar pesanan={{ ...pertama, status: "batal", statusBayar: "lunas" }} />);
    expect(html).toContain("Dibatalkan");
    expect(html).not.toContain("Lunas");
  });

  it("rincian batal tanpa Sisa, dengan pengingat pengembalian bila sudah dibayar", () => {
    const batal = { ...contohDetail, status: "batal" as const, dibayar: 200000 };
    const html = renderToStaticMarkup(<Rincian pesanan={batal} menunggu={false} onTersimpan={() => {}} />);
    expect(html).not.toContain("<dt>Sisa</dt>");
    expect(html).toContain("Sudah dibayar Rp200.000. Kembalikan ke pelanggan.");
    const tanpaBayar = renderToStaticMarkup(<Rincian pesanan={{ ...batal, dibayar: 0 }} menunggu={false} onTersimpan={() => {}} />);
    expect(tanpaBayar).not.toContain("Kembalikan ke pelanggan");
  });

  it("rincian aktif tetap menampilkan Sisa", () => {
    const html = renderToStaticMarkup(<Rincian pesanan={contohDetail} menunggu={false} onTersimpan={() => {}} />);
    expect(html).toContain("<dt>Sisa</dt>");
  });
});
