"use client";

import { ChevronDown, Clock } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { cn } from "cn";
import { ResponsivePicker } from "@/components/dashboard/responsive-picker";
import { StatusChip } from "@/components/dashboard/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { JamSchema, StatusBayarSchema, type BagianHari, type StatusBayar } from "@/lib/kontrak";
import { formatJam, formatUang } from "@/lib/ui/format";

export const kelasIsian = "h-touch min-w-0 w-full rounded-lg border border-input bg-card px-3 text-left text-base md:h-10 md:text-sm";
export const kelasRagu = "border-dashed border-perlu-cek bg-perlu-cek-bg";

const bagianHari = {
  pagi: { nama: "Pagi", mulai: 6 },
  siang: { nama: "Siang", mulai: 12 },
  sore: { nama: "Sore", mulai: 15 },
  malam: { nama: "Malam", mulai: 18 },
} satisfies Record<BagianHari, { nama: string; mulai: number }>;
const bagian = Object.keys(bagianHari) as BagianHari[];

function bagianDariJam(jam: string | null): BagianHari {
  const pukul = Number(jam?.slice(0, 2) ?? 0);
  return bagian.findLast((periode) => pukul >= bagianHari[periode].mulai) ?? "pagi";
}

export function PilihanJam({ jam, saran, bagianAwal, ragu, onChange, id, petunjuk }: {
  jam: string | null;
  saran?: string;
  bagianAwal: BagianHari | null;
  ragu: boolean;
  onChange: (jam: string) => void;
  id: string;
  petunjuk?: string;
}) {
  const [open, setOpen] = useState(false);
  const [periode, setPeriode] = useState<BagianHari>("pagi");
  const [pilihan, setPilihan] = useState<string | null>(null);
  const [jamLain, setJamLain] = useState("");
  const [galat, setGalat] = useState("");
  const tampil = jam ?? saran;
  const jamLainId = useId();

  function buka(terbuka: boolean) {
    setOpen(terbuka);
    if (!terbuka) return;
    setPeriode(jam ? bagianDariJam(jam) : bagianAwal ?? bagianDariJam(saran ?? null));
    setPilihan(tampil ?? null);
    setJamLain("");
    setGalat("");
  }

  function pakai(jam: string) {
    onChange(jam);
    setOpen(false);
  }

  function pakaiJamLain(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = jamLain.trim().replace(".", ":").padStart(5, "0");
    if (!JamSchema.safeParse(input).success) {
      setGalat("Tulis jam dan menit, misalnya 15.45.");
      return;
    }
    pakai(input);
  }

  return (
    <ResponsivePicker
      judul="Jam kirim"
      keterangan={ragu && bagianAwal ? 'Pesan hanya menyebut "' + bagianAwal + '". Pilih jam kirim.' : "Pilih jam atau isi jam lain."}
      open={open}
      onOpenChange={buka}
      pemicu={
        <button type="button" id={id} aria-describedby={petunjuk} className={cn(kelasIsian, "flex items-center gap-2", ragu && kelasRagu)}>
          <Clock aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="flex-1">{tampil ? formatJam(tampil) : "Pilih jam"}</span>
          <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
        </button>
      }
    >
      <ToggleGroup
        type="single"
        value={periode}
        onValueChange={(value) => { if (bagian.includes(value as BagianHari)) setPeriode(value as BagianHari); }}
        spacing={1}
        aria-label="Bagian hari"
        className="grid w-full grid-cols-4 gap-1 rounded-tab bg-muted p-1"
      >
        {bagian.map((key) => (
          <ToggleGroupItem key={key} value={key} className="h-touch px-1 font-semibold data-[state=on]:bg-white md:h-8">
            {bagianHari[key].nama}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Pilihan jam">
        {Array.from({ length: periode === "pagi" ? 12 : periode === "malam" ? 12 : 6 }, (_, indeks) => {
          const jam = String(bagianHari[periode].mulai + Math.floor(indeks / 2)).padStart(2, "0") + (indeks % 2 ? ":30" : ":00");
          return (
            <Button key={jam} type="button" variant={pilihan === jam ? "default" : "secondary"}
              aria-pressed={pilihan === jam} className="h-touch font-semibold md:h-9" onClick={() => setPilihan(jam)}>
              {formatJam(jam)}
            </Button>
          );
        })}
      </div>
      <form onSubmit={pakaiJamLain} className="mt-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-t pt-3">
        <Label htmlFor={jamLainId}>Jam lain</Label>
        <Input id={jamLainId} className={kelasIsian} value={jamLain} placeholder="cth. 15.45"
          aria-invalid={Boolean(galat)} onChange={(event) => { setJamLain(event.target.value); setGalat(""); }} />
        <Button type="submit" variant="secondary" className="h-touch md:h-9">Pakai</Button>
        {galat && <p role="alert" className="col-span-full text-gagal">{galat}</p>}
      </form>
      <Button className="mt-4 h-touch w-full md:h-9" type="button" disabled={!pilihan} onClick={() => pilihan && pakai(pilihan)}>
        {pilihan ? "Pakai " + formatJam(pilihan) : "Pilih jam"}
      </Button>
    </ResponsivePicker>
  );
}

const keteranganBayar = { belum_bayar: "Belum ada uang masuk", dp: "Sudah masuk sebagian", lunas: "Sudah masuk semua" };

export function PilihanBayar({ bayar, nominal, total, ragu, onChange, id, petunjuk, tanpaStatus, bolehSamaTotal = false }: {
  bayar: StatusBayar | null;
  nominal: number | null;
  total: number;
  ragu: boolean;
  onChange: (status: StatusBayar, nominal: number | null) => void;
  id: string;
  petunjuk?: string;
  tanpaStatus?: string;
  bolehSamaTotal?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pilihan, setPilihan] = useState<StatusBayar>("belum_bayar");
  const [isi, setIsi] = useState("");
  const grupId = useId();
  const jumlah = Number(isi);
  const dpSah = Number.isSafeInteger(jumlah) && jumlah > 0 && (bolehSamaTotal ? jumlah <= total : jumlah < total);

  function buka(terbuka: boolean) {
    setOpen(terbuka);
    if (terbuka) {
      setPilihan(bayar ?? "belum_bayar");
      setIsi(nominal ? String(nominal) : "");
    }
  }

  return (
    <ResponsivePicker judul="Pembayaran" open={open} onOpenChange={buka} pemicu={
      <button type="button" id={id} aria-describedby={petunjuk} className={cn(kelasIsian, "flex items-center justify-between gap-2", ragu && kelasRagu)}>
        <span>{bayar === "dp" ? "DP" : bayar === "lunas" ? "Lunas" : bayar === null && tanpaStatus ? tanpaStatus : "Belum bayar"}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0" />
      </button>
    }>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (pilihan === "dp" && !dpSah) return;
        onChange(pilihan, pilihan === "dp" ? jumlah : null);
        setOpen(false);
      }}>
        <RadioGroup value={pilihan} onValueChange={(value) => {
          const hasil = StatusBayarSchema.safeParse(value);
          if (hasil.success) setPilihan(hasil.data);
        }} aria-label="Status pembayaran" className="gap-0 divide-y">
          {StatusBayarSchema.options.map((status) => (
            <div key={status} className="flex items-center gap-2">
              <RadioGroupItem id={grupId + status} value={status} className="ml-2 size-5" />
              <Label htmlFor={grupId + status} className="min-h-14 flex-1 cursor-pointer justify-between gap-2">
                <StatusChip status={status} /><span className="text-right text-caption text-muted-foreground">{keteranganBayar[status]}</span>
              </Label>
            </div>
          ))}
        </RadioGroup>
        {pilihan === "dp" && (
          <div className="mt-3 grid gap-2 border-t pt-3">
            <Label htmlFor={grupId + "dp-jumlah"}>Jumlah DP</Label>
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground" aria-hidden="true">Rp</span>
              <Input id={grupId + "dp-jumlah"} className={cn(kelasIsian, "pl-9")} value={isi}
                inputMode="numeric" pattern="[0-9]+" required aria-invalid={isi !== "" && !dpSah}
                aria-describedby={grupId + "dp-petunjuk"}
                onChange={(event) => setIsi(event.target.value.replace(/\D/g, ""))} />
            </div>
            <p id={grupId + "dp-petunjuk"} className={cn("text-caption", isi && !dpSah ? "text-gagal" : "text-muted-foreground")}>
              {isi && !dpSah ? (bolehSamaTotal ? "Periksa jumlah DP." : "Jumlah DP harus lebih dari nol dan kurang dari total pesanan.") :
                "Total " + formatUang(total) + ", sisa " + formatUang(total - (dpSah ? jumlah : 0))}
            </p>
          </div>
        )}
        <Button type="submit" className="mt-4 h-touch w-full md:h-9" disabled={pilihan === "dp" && !dpSah}>Simpan</Button>
      </form>
    </ResponsivePicker>
  );
}
