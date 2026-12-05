import type { Metadata } from "next";
import { EmptyState, PageTitle } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Pengaturan" };

export default function Page() {
  return (
    <>
      <PageTitle>Pengaturan</PageTitle>
      <div className="grid gap-7 lg:grid-cols-2">
        <section aria-labelledby="judul-profil">
          <h2 id="judul-profil" className="mb-3 text-section font-bold">Profil usaha</h2>
          <EmptyState title="Segera" description="Pengubahan profil usaha belum tersedia." />
        </section>
        <section id="sambungan-whatsapp" aria-labelledby="judul-sambungan">
          <h2 id="judul-sambungan" className="mb-3 text-section font-bold">Sambungan WhatsApp</h2>
          <EmptyState title="Segera" description="Status sambungan WhatsApp belum bisa diperiksa di web." />
        </section>
      </div>
    </>
  );
}
