export interface TautanCtaLanding {
  href: string;
  label: "Buka di WhatsApp" | "Coba akun demo";
  teksNomor: string | null;
  labelFooter: string;
  eksternal: boolean;
}

function formatNomorPlus62(angka: string): string {
  const tanpaNol = angka.startsWith("62") ? angka.slice(2) : angka.startsWith("0") ? angka.slice(1) : angka;
  const bagian =
    tanpaNol.length >= 8
      ? tanpaNol.replace(/^(\d{3})(\d{4})(\d+)$/, "$1 $2 $3")
      : (tanpaNol.match(/.{1,4}/g)?.join(" ") ?? tanpaNol);
  return `+62 ${bagian}`.trim();
}

/**
 * Mengubah CATHETEN_WA_NUMBER dari lingkungan server menjadi tautan WhatsApp WEB,
 * atau fallback aman ke /masuk bila belum diisi. Tanpa nomor tersimpan di kode.
 */
export function buatTautanCtaLanding(nomorMentah: string | undefined): TautanCtaLanding {
  const angka = (nomorMentah ?? "").replace(/\D/g, "");
  if (!angka) {
    return {
      href: "/masuk",
      label: "Coba akun demo",
      teksNomor: null,
      labelFooter: "Coba akun demo",
      eksternal: false,
    };
  }
  const tampil = formatNomorPlus62(angka);
  return {
    href: `https://wa.me/${angka}?text=WEB`,
    label: "Buka di WhatsApp",
    teksNomor: tampil,
    labelFooter: `WhatsApp ${tampil}`,
    eksternal: true,
  };
}
