"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "cn";
import { SidebarContent, SidebarFooter, SidebarHeader } from "@/components/ui/sidebar";
import { halamanAktif, harian, pengaturan, perluDicek, sambunganWhatsApp, tambah, usaha } from "./navigation";
import { Tanda } from "./wordmark";

const butirClass = "group/butir flex w-20 flex-col items-center gap-1 rounded-tab py-1.5 text-center text-xs leading-4";

function Butir({ pathname, href, label, icon: Icon, menunggu = 0 }: {
  pathname: string;
  menunggu?: number;
} & (typeof harian)[number]) {
  const aktif = halamanAktif(pathname, href);
  return (
    <Link
      href={href}
      aria-current={pathname === href ? "page" : undefined}
      aria-label={menunggu > 0 ? `${label}, ${menunggu} pesanan` : label}
      className={cn(butirClass, aktif ? "font-bold text-foreground" : "text-tinta-700")}
    >
      <span
        className={cn(
          "relative flex h-7.5 w-12 items-center justify-center rounded-full transition-colors duration-150",
          aktif ? "bg-pucuk-300 shadow-current" : "group-hover/butir:bg-card group-active/butir:bg-accent",
        )}
      >
        <Icon className={cn("size-5", aktif ? "text-primary" : "text-input")} aria-hidden="true" strokeWidth={1.75} />
        {menunggu > 0 && (
          <span aria-hidden="true" className="absolute -top-1 right-0 min-w-[1.125rem] rounded-full bg-perlu-cek px-1 text-xs leading-[1.125rem] font-bold text-white">
            {menunggu}
          </span>
        )}
      </span>
      {label}
    </Link>
  );
}

/** Panel samping ciut: rel berlabel 88 px (usulan B). `whatsapp` kosong berarti status belum diketahui. */
export function Rel({ pathname, menunggu, whatsapp, akun }: {
  pathname: string;
  menunggu?: number;
  whatsapp?: boolean;
  akun?: ReactNode;
}) {
  const statusWa = whatsapp === undefined ? "WhatsApp" : whatsapp ? "WA aktif" : "WA belum aktif";
  return (
    <>
      <SidebarHeader className="items-center gap-5 p-0">
        <Tanda />
        <span className="sr-only">CATHETEN</span>
        <Link href={tambah.href} aria-label={tambah.label} aria-current={pathname === tambah.href ? "page" : undefined} className={cn(butirClass, "py-0 font-bold text-foreground")}>
          <span className="flex size-touch items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors duration-150 group-hover/butir:bg-zaitun-800 group-active/butir:bg-zaitun-800">
            <tambah.icon className="size-5" aria-hidden="true" strokeWidth={1.75} />
          </span>
          Tambah
        </Link>
      </SidebarHeader>
      <SidebarContent className="mt-3 group-data-[collapsible=icon]:overflow-y-auto">
        <nav aria-label="Menu utama" className="flex flex-col items-center">
          {[harian, usaha].map((kelompok, urutan) => (
            <ul
              key={kelompok[0].href}
              className={cn("flex flex-col items-center gap-1", urutan > 0 && "mt-2 before:mb-1.5 before:h-px before:w-14 before:bg-border")}
            >
              {kelompok.map((item) => (
                <li key={item.href}>
                  <Butir pathname={pathname} {...item} menunggu={item.href === perluDicek.href ? menunggu : undefined} />
                </li>
              ))}
            </ul>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter className="items-center gap-2 p-0">
        <nav aria-label="Pengaturan usaha" className="flex flex-col items-center gap-1">
          <Link
            href={sambunganWhatsApp.href}
            aria-label={`${statusWa}, buka ${sambunganWhatsApp.label}`}
            className={cn(butirClass, "text-muted-foreground transition-colors duration-150 hover:bg-card active:bg-accent")}
          >
            <span aria-hidden="true" className={cn("size-2.5 rounded-full ring-4", whatsapp ? "bg-lunas ring-lunas-bg" : "bg-muted-foreground ring-muted")} />
            {statusWa}
          </Link>
          <Butir pathname={pathname} {...pengaturan} />
        </nav>
        {akun}
      </SidebarFooter>
    </>
  );
}
