export interface TautanCtaLanding {
  href: string;
  label: "Buka di WhatsApp" | "Coba akun demo";
  teksNomor: string;
  labelFooter: string;
  eksternal: boolean;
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
      teksNomor: "[NOMOR CATHETEN]",
      labelFooter: "WhatsApp [NOMOR CATHETEN]",
      eksternal: false,
    };
  }
  return {
    href: `https://wa.me/${angka}?text=WEB`,
    label: "Buka di WhatsApp",
    teksNomor: `+${angka}`,
    labelFooter: `WhatsApp +${angka}`,
    eksternal: true,
  };
}
