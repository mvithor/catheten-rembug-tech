import type { ReactNode } from "react";
import { CekScreen } from "@/components/cek/cek-screen";

export default function Layout({ children }: { children: ReactNode }) {
  return <><CekScreen />{children}</>;
}
