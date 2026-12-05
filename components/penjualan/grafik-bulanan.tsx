import type { CSSProperties } from "react";
import { cn } from "cn";
import { formatUang } from "@/lib/format";
import type { Penjualan } from "@/lib/kontrak";
import { namaBulan } from "./logika";

/** Batang tegak bila cukup lebar, mendatar di layar sempit supaya nilai rupiah utuh tetap terbaca. */
export function GrafikBulanan({ grafik, bulan }: { grafik: Penjualan["grafik"]; bulan: string }) {
  const tertinggi = Math.max(1, ...grafik.map((g) => g.nilai));

  return (
    <div className="@container">
      <ul className="grid gap-3 @xl:flex @xl:items-end @xl:gap-2">
        {grafik.map((g) => {
          const dipilih = g.bulan === bulan;
          return (
            <li
              key={g.bulan}
              className="grid grid-cols-[2.25rem_minmax(0,1fr)_6.5rem] items-center gap-2 @xl:flex @xl:min-w-0 @xl:flex-1 @xl:flex-col-reverse"
              style={{ "--porsi": g.nilai / tertinggi } as CSSProperties}
            >
              <span className={cn("text-caption text-muted-foreground", dipilih && "font-bold text-foreground")}>
                {namaBulan(g.bulan)}
              </span>
              <span aria-hidden="true" className="@xl:flex @xl:w-full @xl:justify-center">
                <span
                  className={cn(
                    "block h-3 w-[calc(var(--porsi)*100%)] rounded-sm @xl:h-[calc(var(--porsi)*12.5rem)] @xl:w-full @xl:max-w-16 @xl:rounded-md @xl:rounded-b-sm",
                    dipilih ? "bg-primary" : "bg-input",
                  )}
                />
              </span>
              <span className="text-right text-caption font-bold @xl:text-center">{formatUang(g.nilai)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
