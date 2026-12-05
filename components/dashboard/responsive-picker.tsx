"use client";

import { X } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@/components/ui/drawer";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";

export function ResponsivePicker({ judul, keterangan, pemicu, children, open, onOpenChange }: {
  judul: string;
  keterangan?: string;
  pemicu: ReactElement;
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerTrigger asChild>{pemicu}</DrawerTrigger>
        <DrawerContent className="picker-drawer shadow-popup" overlayClassName="picker-overlay">
          <div className="flex items-center justify-between gap-3 px-5 pt-2">
            <DrawerTitle className="text-detail-title font-bold">{judul}</DrawerTitle>
            <DrawerClose asChild>
              <Button type="button" aria-label={"Tutup " + judul} variant="ghost" size="icon" className="size-touch">
                <X aria-hidden="true" className="size-5" />
              </Button>
            </DrawerClose>
          </div>
          <DrawerDescription className={keterangan ? "px-5 pb-2" : "sr-only"}>
            {keterangan ?? "Pilih " + judul.toLowerCase() + "."}
          </DrawerDescription>
          <div className="overflow-y-auto overscroll-contain px-5 pt-2 pb-4">{children}</div>
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{pemicu}</PopoverTrigger>
      <PopoverContent align="start" aria-label={judul} className="max-h-(--radix-popover-content-available-height) w-80 overflow-y-auto rounded-xl ring-0 shadow-popup data-open:animate-none data-closed:animate-none">
        <p className="mb-1 font-bold">{judul}</p>
        {keterangan && <p className="mb-3 text-muted-foreground">{keterangan}</p>}
        {children}
      </PopoverContent>
    </Popover>
  );
}
