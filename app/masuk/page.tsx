import type { Metadata } from "next";
import { tautanWhatsApp } from "@/components/masuk/bantuan";
import { FormMasuk } from "@/components/masuk/form-masuk";
import { KerangkaMasuk } from "@/components/masuk/kerangka-masuk";
import { TautanKedaluwarsa } from "@/components/masuk/tautan-kedaluwarsa";

export const metadata: Metadata = { title: "Masuk" };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ galat?: string; keluar?: string }>;
}) {
  // Menunggu searchParams membuat halaman dirender per permintaan, jadi nilai env dibaca saat itu.
  const { galat, keluar } = await searchParams;

  if (galat === "tautan") {
    return (
      <KerangkaMasuk kedaluwarsa>
        <TautanKedaluwarsa tautanBot={tautanWhatsApp(process.env.CATHETEN_WA_NUMBER)} />
      </KerangkaMasuk>
    );
  }

  return (
    <KerangkaMasuk>
      <h1 className="sr-only">{keluar === "1" ? "Sudah keluar dari CATHETEN" : "Masuk"}</h1>
      {keluar === "1" && <p role="status" className="mt-6 font-bold">Sudah keluar dari CATHETEN</p>}
      <FormMasuk />
      <p className="mt-8 hidden text-muted-foreground md:block">
        Pemilik usaha? Lihat cara masuk lewat WhatsApp di sebelah kanan.
      </p>
    </KerangkaMasuk>
  );
}
