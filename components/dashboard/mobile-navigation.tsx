"use client";

import { ChevronRight, LogOut, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  halamanAktif,
  demo,
  hariIni,
  pengaturan,
  perluDicek,
  pesanan,
  sambunganWhatsApp,
  tambah,
  usaha,
} from "./navigation";

const tabClass = "flex min-h-16 min-w-0 flex-col items-center justify-end gap-1 rounded-tab pb-1 text-center text-xs leading-4 text-tinta-700";
const iconClass = "relative flex items-center justify-center rounded-full transition-colors duration-150";

function MoreMenu({ pathname, open, setOpen }: {
  pathname: string;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const active = open || [...usaha, pengaturan].some(({ href }) => halamanAktif(pathname, href));

  return (
    <Drawer open={open} onOpenChange={setOpen} autoFocus>
      <DrawerTrigger
        className={cn("group", tabClass, active && "font-bold text-primary")}
      >
        <span className={cn(iconClass, "h-7 w-touch", active ? "bg-pucuk-300 shadow-current" : "group-hover:bg-muted group-active:bg-accent")}>
          <SlidersHorizontal className={cn("size-5", !active && "text-input")} aria-hidden="true" strokeWidth={1.75} />
        </span>
        Lainnya
      </DrawerTrigger>
      <DrawerContent className="more-drawer shadow-popup md:hidden" overlayClassName="more-overlay md:hidden">
        <div className="flex items-center justify-between px-5 pt-1">
          <DrawerTitle className="text-section font-bold">Lainnya</DrawerTitle>
          <DrawerDescription className="sr-only">Menu usaha dan akun.</DrawerDescription>
          <DrawerClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Tutup Lainnya"
              className="size-touch transition-colors duration-150"
            >
              <X className="size-5" aria-hidden="true" strokeWidth={1.75} />
            </Button>
          </DrawerClose>
        </div>
        <nav aria-label="Menu usaha dan akun" className="overflow-y-auto overscroll-contain px-5 pb-3">
          <ul className="divide-y">
            {[...usaha, sambunganWhatsApp, pengaturan].map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <DrawerClose asChild>
                  <Link
                    href={href}
                    aria-current={pathname === href ? "page" : undefined}
                    className="flex min-h-15 items-center gap-3 rounded-md px-1 text-tinta-700 transition-colors duration-150 hover:bg-santan-50 active:bg-accent aria-[current=page]:font-bold"
                  >
                    <Icon className="size-5 shrink-0 text-primary" aria-hidden="true" strokeWidth={1.75} />
                    <span className="flex-1">{label}</span>
                    {href === sambunganWhatsApp.href && <span className="text-caption text-muted-foreground">Segera</span>}
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" strokeWidth={1.75} />
                  </Link>
                </DrawerClose>
              </li>
            ))}
            <li>
              {/* TODO(FE-5): sambungkan dengan aksi keluar dari sesi. */}
              <button type="button" disabled className="flex min-h-15 w-full items-center gap-3 px-1 text-muted-foreground">
                <LogOut className="size-5 shrink-0" aria-hidden="true" strokeWidth={1.75} />
                <span>Keluar</span>
                <span className="ml-auto text-caption">Segera</span>
              </button>
            </li>
          </ul>
        </nav>
      </DrawerContent>
    </Drawer>
  );
}

export function MobileNavigation({ pathname }: { pathname: string }) {
  const [moreOpen, setMoreOpen] = useState(false);
  return (
    <nav
      aria-label="Tab utama"
      className="fixed inset-x-0 bottom-0 z-40 grid h-(--bottom-bar-height) grid-cols-5 items-center bg-card px-2 pb-[env(safe-area-inset-bottom,0px)] shadow-bottom-bar md:hidden"
    >
      {[hariIni, perluDicek, tambah, pesanan].map(({ href, label, icon: Icon }) => {
        const active = !moreOpen && halamanAktif(pathname, href);
        const isAdd = href === tambah.href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={pathname === href ? "page" : undefined}
            className={cn("group", tabClass, active && "font-bold text-primary")}
          >
            <span
              className={cn(
                iconClass,
                isAdd
                  ? "size-touch bg-primary text-primary-foreground group-hover:bg-zaitun-800 group-active:bg-zaitun-800"
                  : "h-7 w-touch group-hover:bg-muted group-active:bg-accent",
                active && !isAdd && "bg-pucuk-300 shadow-current group-hover:bg-pucuk-300",
              )}
            >
              <Icon className={cn("size-5", !active && !isAdd && "text-input")} aria-hidden="true" strokeWidth={1.75} />
              {href === perluDicek.href && (
                <span className="absolute -top-1 right-0 min-w-[1.125rem] rounded-full bg-perlu-cek px-1 text-xs leading-[1.125rem] font-bold text-white">
                  <span className="sr-only">Contoh, </span>
                  {demo.menunggu}
                  <span className="sr-only"> pesanan yang perlu dicek</span>
                </span>
              )}
            </span>
            {isAdd ? "Tambah" : label}
          </Link>
        );
      })}
      <MoreMenu pathname={pathname} open={moreOpen} setOpen={setMoreOpen} />
    </nav>
  );
}
