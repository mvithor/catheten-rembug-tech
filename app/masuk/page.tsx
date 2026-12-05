import type { Metadata } from "next";
import { FormMasuk } from "./form-masuk";

export const metadata: Metadata = { title: "Masuk" };

export default function Page() {
  return (
    <section className="rounded-2xl bg-card p-5 md:p-7">
      <h1 className="text-title font-bold">Masuk</h1>
      <p className="mt-2 text-tinta-700">
        Untuk masuk sebagai pemilik, ketik WEB ke kontak CATHETEN. Bot mengirim tautan yang berlaku 30 menit.
      </p>
      <FormMasuk />
    </section>
  );
}
