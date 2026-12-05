"use client";

import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { gayaIsian } from "@/components/pelanggan/kolom-isian";
import { tambahSebutan } from "./logika";

export function IsianSebutan({ id, alias, teks, onUbah }: {
  id: string;
  alias: string[];
  teks: string;
  onUbah: (alias: string[], teks: string) => void;
}) {
  const tambah = () => onUbah(tambahSebutan(alias, teks), "");

  return (
    <div className="space-y-2">
      {alias.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {alias.map((sebutan) => (
            <li key={sebutan} className="flex items-center rounded-sm bg-accent pl-2.5 text-foreground">
              <span className="break-all">{sebutan}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Hapus sebutan ${sebutan}`}
                onClick={() => onUbah(alias.filter((lain) => lain !== sebutan), teks)}
                className="size-touch md:size-8"
              >
                <X aria-hidden="true" strokeWidth={1.75} />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Input
        id={id}
        value={teks}
        onChange={(e) => onUbah(alias, e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          tambah();
        }}
        onBlur={tambah}
        enterKeyHint="enter"
        autoComplete="off"
        placeholder="Ketik lalu Enter"
        aria-describedby={`${id}-ket`}
        className={gayaIsian}
      />
      <p id={`${id}-ket`} className="text-caption text-muted-foreground">
        Kata yang biasa dipakai di chat untuk menu ini.
      </p>
    </div>
  );
}
