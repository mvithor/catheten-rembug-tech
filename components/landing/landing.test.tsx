import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BagianAjakan } from "./bagian-ajakan";
import { BagianCaraKerja } from "./bagian-cara-kerja";
import { BagianContoh } from "./bagian-contoh";
import { BagianHero } from "./bagian-hero";
import { BagianKeamanan } from "./bagian-keamanan";
import { BagianRekap } from "./bagian-rekap";
import { BagianTanyaJawab } from "./bagian-tanya-jawab";
import { BilahAtas } from "./bilah-atas";
import { KakiHalaman } from "./kaki-halaman";
import { buatTautanCtaLanding } from "./tautan-wa";

describe("tautan CTA landing WhatsApp", () => {
  it("mengarah ke wa.me dengan teks WEB dan memformat nomor +62 saat CATHETEN_WA_NUMBER terisi", () => {
    const cta = buatTautanCtaLanding("+62 800-0000-0001");
    expect(cta).toEqual({
      href: "https://wa.me/6280000000001?text=WEB",
      label: "Buka di WhatsApp",
      teksNomor: "+62 800 0000 0001",
      labelFooter: "WhatsApp +62 800 0000 0001",
      eksternal: true,
    });
  });

  it("mengarah ke /masuk dengan label Coba akun demo dan tanpa kurung siku saat kosong", () => {
    for (const kosong of [undefined, "", "   ", "belum diisi"]) {
      const cta = buatTautanCtaLanding(kosong);
      expect(cta).toEqual({
        href: "/masuk",
        label: "Coba akun demo",
        teksNomor: null,
        labelFooter: "Coba akun demo",
        eksternal: false,
      });
    }
  });
});

describe("struktur dan aturan konten landing /beranda", () => {
  const renderHalaman = (nomor?: string) => {
    const cta = buatTautanCtaLanding(nomor);
    return renderToStaticMarkup(
      <div className="landing-root">
        <BilahAtas cta={cta} />
        <main>
          <BagianHero cta={cta} />
          <BagianContoh />
          <BagianCaraKerja />
          <BagianRekap />
          <BagianKeamanan />
          <BagianAjakan cta={cta} />
          <BagianTanyaJawab />
        </main>
        <KakiHalaman cta={cta} />
      </div>,
    );
  };

  it("mempunyai tepat satu h1, urutan heading berurutan, tanpa em-dash, dan tanpa kurung siku", () => {
    const html = renderHalaman(undefined);
    const teksTampak = html.replace(/<[^>]+>/g, " ");
    const jumlahH1 = html.match(/<h1\b/g)?.length ?? 0;
    expect(jumlahH1).toBe(1);
    expect(teksTampak).not.toContain("—");
    expect(teksTampak).not.toContain("[");
    expect(teksTampak).not.toContain("]");
    expect(html).not.toContain("<h4");
    expect(html).toContain("Prototipe Jogja AI Innovation Sprint 2026");
    expect(html).toContain("Semua isi di halaman ini data contoh");
    expect(html).toContain("Sudah diuji internal tim dengan 10 rekaman berbahasa Jawa dan Indonesia.");
    expect(html).not.toContain("Ketepatan bahasa Jawa belum diuji");
  });

  it("menampilkan tautan Masuk di bilah atas terpisah dari CTA, dan menyesuaikan kartu ajakan sesuai nomor env", () => {
    const htmlKosong = renderHalaman(undefined);
    expect(htmlKosong).toContain('href="/masuk"');
    expect(htmlKosong).toContain(">Masuk<");
    expect(htmlKosong).toContain("Coba akun demo");
    expect(htmlKosong).toContain("Gratis selama uji coba sprint.");
    expect(htmlKosong).not.toContain("Nomor .");
    expect(htmlKosong).not.toContain("wa.me/");

    const htmlTerisi = renderHalaman("6280000000009");
    expect(htmlTerisi).toContain('href="/masuk"');
    expect(htmlTerisi).toContain(">Masuk<");
    expect(htmlTerisi).toContain('href="https://wa.me/6280000000009?text=WEB"');
    expect(htmlTerisi).toContain("Buka di WhatsApp");
    expect(htmlTerisi).toContain("+62 800 0000 0009");
  });

  it("memakai logo terang di bilah atas dan kaki halaman dengan alt CATHETEN", () => {
    const html = renderHalaman(undefined);
    const logoMatches = html.match(/src="\/landing\/logo-catheten-terang\.svg"/g) ?? [];
    expect(logoMatches).toHaveLength(2);
    expect(html).toContain('alt="CATHETEN"');
  });

  it("memuat semua jangkar navigasi ke bagian yang nyata ada di halaman", () => {
    const html = renderHalaman(undefined);
    for (const id of ["contoh", "cara-kerja", "rekap", "tanya-jawab"]) {
      expect(html).toContain(`href="#${id}"`);
      expect(html).toContain(`id="${id}"`);
    }
  });
});
