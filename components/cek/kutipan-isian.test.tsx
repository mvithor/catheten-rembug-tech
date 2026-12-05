import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Draf } from "@/lib/kontrak";
import { KartuKeputusan } from "./kartu-keputusan";
import { KutipanIsian, ringkasBukti } from "./kutipan-isian";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/cek",
}));

describe("ringkasBukti", () => {
  it("membiarkan kutipan pendek apa adanya", () => {
    expect(ringkasBukti("selawe box")).toBe("selawe box");
  });

  it("memotong maksimal 40 karakter dengan elipsis", () => {
    const panjang = "kirim ke rumah bu Sri, gang sebelah masjid, sebelum magrib ya";
    const hasil = ringkasBukti(panjang);
    expect(hasil).toBe("kirim ke rumah bu Sri, gang sebelah mas…");
    expect([...hasil!].length).toBeLessThanOrEqual(40);
    expect(ringkasBukti("a".repeat(40))).toBe("a".repeat(40));
    expect(ringkasBukti("a".repeat(41))).toBe("a".repeat(39) + "…");
  });

  it("merapikan baris baru menjadi satu spasi", () => {
    expect(ringkasBukti("  sesuk\n jam  4 ")).toBe("sesuk jam 4");
  });

  it.each([null, undefined, "", "   \n "])("mengembalikan null untuk bukti %j", (bukti) => {
    expect(ringkasBukti(bukti)).toBeNull();
  });
});

describe("KutipanIsian", () => {
  it("menampilkan dari: dengan kutipan berstabilo", () => {
    const html = renderToStaticMarkup(<KutipanIsian bukti="selawe box" />);
    expect(html).toContain("dari: ");
    expect(html).toMatch(/<mark class="[^"]*bg-pucuk-300[^"]*">“selawe box”<\/mark>/);
  });

  it.each([null, "", "  "])("tidak tampil bila bukti %j", (bukti) => {
    expect(renderToStaticMarkup(<KutipanIsian bukti={bukti} />)).toBe("");
  });
});

const menu = [{ id: "a44759ac-5ba7-45d7-8b7c-a8aff140e8db", nama: "Nasi box ayam", satuan: "box", harga: 25_000 }];

function buatDraf(bukti: { pelanggan: string | null; item: string | null; kirim: string | null; bayar: string | null }): Draf {
  return {
    id: "6b1a8c1e-2d7c-4a43-9a51-0d6f4c2b9e11",
    jenis: "pesanan_baru",
    status: "menunggu",
    dibuatPada: "2026-12-05T03:00:00.000Z",
    sumber: "teks",
    teksAsli: "Bu Rini pesen nasi box ayam selawe box, sesuk jam 4 dikirim, wis tak DP",
    mediaUrl: null,
    data: {
      versi: "1",
      transkrip: null,
      intent: "pesanan_baru",
      menjawab_draf: false,
      pelanggan: { nama: "Bu Rini", bukti: bukti.pelanggan },
      item: [{ menu: "Nasi box ayam", teks: "nasi box ayam", jumlah: 25, selisih: null, bukti: bukti.item }],
      kirim: { tanggal: "2026-12-06", frasa_tanggal: "sesuk", jam: "16:00", bagian_hari: "sore", cara: "diantar", alamat: "Jl. Contoh 1", bukti: bukti.kirim },
      bayar: { status: "dp", nominal: 100_000, bukti: bukti.bayar },
      ragu: [],
      pertanyaan: [],
    },
    pemeriksaan: [],
    pertanyaan: [],
    saran: {},
    sasaran: null,
  } as unknown as Draf;
}

function renderKartu(draf: Draf) {
  return renderToStaticMarkup(
    <KartuKeputusan draf={draf} menu={menu as never} judul="Pesanan baru" deskripsi="" posisi="1 dari 1" selesai={() => {}} onUrungkan={() => {}} />,
  );
}

describe("KartuKeputusan: kutipan per isian", () => {
  it("menampilkan kutipan untuk pelanggan, item, kirim, dan bayar", () => {
    const html = renderKartu(buatDraf({ pelanggan: "Bu Rini", item: "selawe box", kirim: "sesuk jam 4 dikirim", bayar: "wis tak DP" }));
    for (const kutipan of ["Bu Rini", "selawe box", "sesuk jam 4 dikirim", "wis tak DP"]) {
      expect(html).toContain("dari: <mark class=\"rounded-sm bg-pucuk-300 px-0.5 text-foreground\">“" + kutipan + "”</mark>");
    }
    expect(html.match(/dari: <mark/g)).toHaveLength(4);
  });

  it("tidak menampilkan baris dari: bila bukti null atau kosong", () => {
    const html = renderKartu(buatDraf({ pelanggan: null, item: "  ", kirim: null, bayar: "" }));
    expect(html).not.toContain("dari: ");
  });
});
