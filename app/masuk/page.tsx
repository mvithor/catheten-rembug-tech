import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState } from "@/components/dashboard/states";

export const metadata: Metadata = { title: "Masuk" };

export default function Page() {
  return (
    <>
      <h1 className="mt-6 mb-4 text-title font-bold">Masuk</h1>
      <EmptyState
        title="Segera"
        description="Masuk lewat WhatsApp dan kode demo belum tersedia."
        action={
          <Link href="/" className="inline-flex min-h-touch items-center rounded-md font-semibold text-primary underline underline-offset-4 hover:text-zaitun-800">
            Buka dasbor contoh
          </Link>
        }
      />
    </>
  );
}
