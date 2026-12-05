import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { bacaPilihanPanel, COOKIE_PANEL } from "@/components/dashboard/panel";
import { DashboardShell } from "@/components/dashboard/shell";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const pilihanPanel = bacaPilihanPanel((await cookies()).get(COOKIE_PANEL)?.value);
  return <DashboardShell pilihanPanel={pilihanPanel}>{children}</DashboardShell>;
}
