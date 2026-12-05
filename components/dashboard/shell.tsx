"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createContext, useContext, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { useIsMobile } from "@/hooks/use-mobile";
import { useData } from "@/hooks/use-data";
import { Wordmark } from "./wordmark";
import { INTERVAL_HARIAN_MS, usePerubahanHarian } from "@/hooks/use-harian";
import { ambilRingkas, HARIAN_MEMAKAI_CONTOH } from "@/lib/ui/data/harian";
import { Toaster } from "@/components/ui/sonner";
import { PengaturanSchema } from "@/lib/kontrak";
import { apiWeb } from "@/lib/ui/api";
import { identitasAkun, tampilDataContoh, type Identitas } from "./akun";
import { LAYAR_PANEL_CIUT, panelTerbuka } from "./panel";
import { Rel } from "./rel";
import { TombolPanel } from "./tombol-panel";
import { MobileNavigation } from "./mobile-navigation";
import { TombolKeluar } from "./tombol-keluar";
import {
  halamanAktif,
  harian,
  hariIni,
  judulHalaman,
  pengaturan,
  perluDicek,
  pesanan,
  sambunganWhatsApp,
  tambah,
  usaha,
} from "./navigation";

const IdentitasContext = createContext<Identitas | undefined>(undefined);

export function OwnerAvatar() {
  const identitas = useContext(IdentitasContext);
  if (!identitas) return null;
  return (
    <Avatar size="lg" aria-hidden="true" className="after:hidden">
      <AvatarFallback className="bg-primary font-bold text-primary-foreground">
        {identitas.inisial}
      </AvatarFallback>
    </Avatar>
  );
}

async function ambilPengaturanRangka(signal: AbortSignal) {
  return PengaturanSchema.parse(await apiWeb("pengaturan", { signal }));
}

function pantauLayar(ubah: () => void) {
  const layar = window.matchMedia(LAYAR_PANEL_CIUT);
  layar.addEventListener("change", ubah);
  return () => layar.removeEventListener("change", ubah);
}

function DesktopMenu({ pathname, menunggu, whatsapp }: {
  pathname: string;
  menunggu?: number;
  whatsapp?: boolean;
}) {
  const identitas = useContext(IdentitasContext);
  const { state } = useSidebar();
  const addActive = halamanAktif(pathname, tambah.href);
  const settingsActive = halamanAktif(pathname, pengaturan.href);
  return (
    <Sidebar
      variant="inset"
      collapsible="icon"
      className="py-5 group-data-[collapsible=icon]:w-22 group-data-[collapsible=icon]:px-0 [&_[data-slot=sidebar-inner]]:gap-2"
    >
      {state === "collapsed" ? (
        <Rel
          pathname={pathname}
          menunggu={menunggu}
          whatsapp={whatsapp}
          akun={identitas && (<><OwnerAvatar /><span className="sr-only">{identitas.pemilik}, pemilik</span></>)}
        />
      ) : (<>
      <SidebarHeader className="gap-4 px-3">
        <div className="px-2">
          <Wordmark className="w-36" />
          {identitas && <p className="mt-1 truncate text-caption text-muted-foreground">{identitas.usaha}</p>}
        </div>
        <Button
          asChild
          variant="ghost"
          className="h-10 bg-card font-bold text-foreground transition-colors duration-150 hover:bg-santan-50 active:bg-accent"
        >
          <Link href={tambah.href} aria-current={addActive ? "page" : undefined}>
            <tambah.icon className="size-5" aria-hidden="true" strokeWidth={1.75} />
            {tambah.label}
          </Link>
        </Button>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Menu utama">
          {[{ label: "Harian", item: harian }, { label: "Usaha", item: usaha }].map(({ label, item }) => (
            <SidebarGroup key={label} className="px-3 pt-0">
              <SidebarGroupLabel className="px-2 text-caption font-semibold text-muted-foreground">
                {label}
              </SidebarGroupLabel>
              <SidebarMenu>
                {item.map(({ href, label, icon: Icon }) => {
                  const active = halamanAktif(pathname, href);
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        className="h-10 gap-3 px-2 data-active:bg-card data-active:font-bold data-active:shadow-current [&_svg]:size-5"
                      >
                        <Link href={href} aria-current={pathname === href ? "page" : undefined}>
                          <Icon aria-hidden="true" strokeWidth={1.75} className="text-primary" />
                          <span>{label}</span>
                          {href === perluDicek.href && menunggu !== undefined && menunggu > 0 && (
                            <span className="ml-auto min-w-5 rounded-full bg-perlu-cek px-1.5 text-center text-xs leading-5 font-bold text-white">
                              {menunggu}
                              <span className="sr-only"> pesanan</span>
                            </span>
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter className="gap-3 px-3">
        <nav aria-label="Pengaturan usaha">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton asChild className="h-10 gap-2 px-2">
                <Link href={sambunganWhatsApp.href}>
                  <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${whatsapp ? "bg-lunas" : "bg-muted-foreground"}`} />
                  <span className="text-caption">
                    {whatsapp === undefined ? sambunganWhatsApp.label : whatsapp ? "WhatsApp tersambung" : "WhatsApp belum tersambung"}
                  </span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                isActive={settingsActive}
                className="h-10 gap-3 px-2 data-active:bg-card data-active:font-bold data-active:shadow-current [&_svg]:size-5"
              >
                <Link href={pengaturan.href} aria-current={settingsActive ? "page" : undefined}>
                  <pengaturan.icon className="text-primary" aria-hidden="true" strokeWidth={1.75} />
                  {pengaturan.label}
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <TombolKeluar className="w-full px-2 text-primary" />
            </SidebarMenuItem>
          </SidebarMenu>
        </nav>
        {identitas && (
          <div className="flex items-center gap-2 px-2">
            <OwnerAvatar />
            <div className="min-w-0">
              <p className="truncate font-bold text-foreground">{identitas.pemilik}</p>
              <p className="text-caption text-muted-foreground">Pemilik</p>
            </div>
          </div>
        )}
      </SidebarFooter>
      </>)}
    </Sidebar>
  );
}

function DashboardHeader({ pathname, menunggu, dataContoh }: { pathname: string; menunggu?: number; dataContoh: boolean }) {
  const identitas = useContext(IdentitasContext);
  const { judul, induk } = judulHalaman(pathname);
  const diCek = halamanAktif(pathname, perluDicek.href);
  return (
    <header>
      <div className="hidden min-h-13 flex-wrap items-center gap-3 border-b px-6 py-2 md:flex">
        <Wordmark className="order-last ml-auto w-26" />
        <TombolPanel />
        <span aria-hidden="true" className="h-5 w-px bg-border" />
        <Breadcrumb aria-label="Jejak halaman">
          <BreadcrumbList>
            {induk && induk !== hariIni && (
              <>
                <BreadcrumbItem>
                  <BreadcrumbLink asChild className="rounded-sm underline-offset-4 hover:underline">
                    <Link href={induk.href}>{induk.label}</Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
              </>
            )}
            <BreadcrumbItem>
              <span aria-current="page" className="font-semibold text-foreground">{judul}</span>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        {dataContoh && (
          <Badge variant="secondary" className="rounded-sm border-0 bg-muted text-caption font-semibold text-muted-foreground">
            Data contoh
          </Badge>
        )}
      </div>
      {pathname !== "/" && <div className="flex min-h-23 items-start gap-3 px-5 pt-6 pb-4 md:hidden">
        {induk && !diCek && (
          <Button
            variant="ghost"
            size="icon"
            asChild
            className="size-touch rounded-full bg-card transition-colors duration-150 hover:bg-santan-50 active:bg-accent"
          >
            <Link href={induk.href} aria-label={`Kembali ke ${induk.label}`}>
              <ArrowLeft className="size-5" aria-hidden="true" strokeWidth={1.75} />
            </Link>
          </Button>
        )}
        <div className="min-w-0 flex-1">
          <Wordmark className="mb-1 w-22" />
          <p aria-hidden="true" className={induk && !diCek ? "text-detail-title font-bold" : "text-mobile-title font-bold"}>{diCek ? perluDicek.label : judul}</p>
          {diCek && menunggu !== undefined ? (
            <p className="text-caption text-muted-foreground">{menunggu} pesanan{dataContoh ? " · Data contoh" : ""}</p>
          ) : identitas || dataContoh ? (
            <p className="text-caption text-muted-foreground">
              {[identitas?.usaha, dataContoh && "Data contoh"].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>
        {(!induk || diCek) && <OwnerAvatar />}
      </div>}
    </header>
  );
}

export function DashboardShell({ children, pilihanPanel }: { children: ReactNode; pilihanPanel?: boolean }) {
  const pathname = usePathname();
  const isMobile = useIsMobile();
  const layarHarian = pathname === "/" || halamanAktif(pathname, perluDicek.href);
  const layarHarianAtauTambah = layarHarian || halamanAktif(pathname, tambah.href);
  const { data: ringkas, muatUlang } = useData(ambilRingkas, { kunci: "ringkas", segarkanMs: INTERVAL_HARIAN_MS });
  usePerubahanHarian(muatUlang);
  const { data: akun } = useData(ambilPengaturanRangka, { kunci: "rangka-pengaturan", segarkanMs: 60_000 });
  const identitas = identitasAkun(akun, HARIAN_MEMAKAI_CONTOH);
  const dataContoh = tampilDataContoh({
    akunDemo: akun?.demo,
    contohLokal: layarHarianAtauTambah && HARIAN_MEMAKAI_CONTOH,
    bawaan: !layarHarianAtauTambah && !halamanAktif(pathname, pesanan.href),
  });
  const [pilihan, setPilihan] = useState(pilihanPanel);
  const layarSempit = useSyncExternalStore(pantauLayar, () => window.matchMedia(LAYAR_PANEL_CIUT).matches, () => false);
  return (
    <IdentitasContext value={identitas}>
    <SidebarProvider
      open={panelTerbuka(pilihan, layarSempit)}
      onOpenChange={setPilihan}
      style={{ "--sidebar-width-icon": "4.5rem" } as CSSProperties}
    >
      {!isMobile && (
        <DesktopMenu pathname={pathname} menunggu={ringkas?.menunggu} whatsapp={akun?.sambungan.whatsapp} />
      )}
      <SidebarInset className="min-w-0 bg-background md:rounded-inset md:bg-card md:shadow-panel">
        <DashboardHeader pathname={pathname} menunggu={ringkas?.menunggu} dataContoh={dataContoh} />
        <div className={pathname === "/" ? "px-5 pt-6 pb-[calc(var(--bottom-bar-height)+1.75rem)] md:p-6" : "px-5 pb-[calc(var(--bottom-bar-height)+1.75rem)] md:p-6"}>
          {children}
        </div>
      </SidebarInset>
      <MobileNavigation
        key={isMobile ? "mobile" : "desktop"}
        pathname={pathname}
        menunggu={ringkas?.menunggu}
        whatsapp={akun?.sambungan.whatsapp}
      />
      <Toaster
        theme="light"
        position="bottom-right"
        offset="1rem"
        mobileOffset={{ bottom: pathname.startsWith("/cek") ? "calc(var(--bottom-bar-height) + 5rem)" : "calc(var(--bottom-bar-height) + 0.5rem)", left: "0.5rem", right: "0.5rem" }}
        toastOptions={{ className: "notifikasi-dashboard" }}
      />
    </SidebarProvider>
    </IdentitasContext>
  );
}
