import type { ReactNode } from "react";

export default function LayoutMasuk({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 pt-12 pb-8 md:pt-24">
      {children}
    </main>
  );
}
