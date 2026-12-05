import type { ReactNode } from "react";

export default function LayoutMasuk({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-8 pb-6 md:pt-20">
      <p className="mb-6 text-base font-bold">CATHETEN</p>
      {children}
    </main>
  );
}
