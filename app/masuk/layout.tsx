import type { ReactNode } from "react";

export default function LayoutMasuk({ children }: { children: ReactNode }) {
  return <div className="min-h-dvh bg-card">{children}</div>;
}
