"use client";

import { cn } from "cn";
import { DatePicker } from "@/components/dashboard/date-picker";
import type { HariIni } from "@/lib/kontrak";
import { formatTanggal } from "@/lib/ui/format";
import { tanggalDemo } from "@/lib/ui/data/harian";

export function PitaHari({ pita, tanggal, gantiTanggal }: {
  pita: HariIni["pita"];
  tanggal: string;
  gantiTanggal: (tanggal: string) => void;
}) {
  return (
    <nav aria-label="Pilih hari jadwal" className="hari-pita -mx-5 flex gap-2 overflow-x-auto px-5 py-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
      {pita.map((hari) => {
        const [nama, tanggalBulan] = formatTanggal(hari.tanggal).split(", ");
        const aktif = tanggal === hari.tanggal;
        return (
          <button
            key={hari.tanggal}
            type="button"
            aria-pressed={aktif}
            aria-label={formatTanggal(hari.tanggal) + ", " + hari.totalBox + " box" + (hari.menunggu ? ", " + hari.menunggu + " perlu dicek" : "")}
            onClick={() => gantiTanggal(hari.tanggal)}
            className={cn(
              "min-h-18 min-w-[4.65rem] shrink-0 rounded-tab px-3 py-2 text-left transition-colors md:min-w-[6.75rem]",
              aktif ? "bg-primary text-primary-foreground" : "bg-card hover:bg-accent md:bg-muted",
            )}
          >
            <span className="block text-caption font-semibold">{nama.slice(0, 3)} {tanggalBulan.split(" ")[0]}</span>
            <strong className="block text-section">{hari.totalBox} box</strong>
            {hari.menunggu > 0
              ? <span className={cn("block text-xs font-semibold", !aktif && "text-perlu-cek")}>{hari.menunggu} perlu dicek</span>
              : <span className={cn("block text-xs", !aktif && "text-muted-foreground")}>
                  {hari.tanggal === tanggalDemo ? "hari ini" : hari.tanggal < tanggalDemo && hari.totalBox > 0 ? "selesai" : "\u00a0"}
                </span>}
          </button>
        );
      })}
      <DatePicker
        label="Tanggal lain" value={tanggal} onChange={gantiTanggal}
        tanggalIsi={pita.filter(({ totalBox }) => totalBox > 0).map(({ tanggal }) => tanggal)}
        className="min-h-18 min-w-[4.65rem] shrink-0 flex-col justify-center rounded-tab bg-card text-xs font-semibold hover:bg-accent md:min-w-[6.5rem] md:bg-muted"
      >
        Tanggal lain
      </DatePicker>
    </nav>
  );
}
