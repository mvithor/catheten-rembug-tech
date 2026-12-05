import type { Metadata } from "next";
import { MenuView } from "@/components/menu/menu-view";

export const metadata: Metadata = { title: "Menu dan harga" };

export default function Page() {
  return <MenuView />;
}
