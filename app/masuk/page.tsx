import type { Metadata } from "next";
import { Wordmark } from "@/components/dashboard/wordmark";
import { FormMasuk } from "./form-masuk";

export const metadata: Metadata = { title: "Masuk" };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ galat?: string; keluar?: string }>;
}) {
  const { galat, keluar } = await searchParams;
  return (
    <>
      <header className="mb-7 grid justify-items-center gap-2">
        <Wordmark className="w-52 sm:w-60" />
        <p className="text-tinta-700">Dari chat ke catatan.</p>
      </header>
      <section className="rounded-2xl bg-card p-5 md:p-7">
        <h1 className="sr-only">{keluar === "1" ? "Sudah keluar dari CATHETEN" : "Masuk"}</h1>
        {keluar === "1" && <p role="status" className="mb-4 font-bold">Sudah keluar dari CATHETEN</p>}
        {galat === "tautan" && (
          <p role="alert" className="mb-4 rounded-lg bg-gagal-bg px-3 py-2 text-gagal">
            Tautan tidak berlaku atau sudah kedaluwarsa. Ketik WEB untuk meminta tautan baru.
          </p>
        )}
        <FormMasuk />
        <p className="mt-5 text-tinta-700">
          Pemilik usaha masuk lewat tautan dari bot. Ketik WEB ke kontak CATHETEN. Tautan berlaku 30 menit.
        </p>
      </section>
    </>
  );
}
