"use client";

import { CircleX, TriangleAlert, X } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "cn";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { tanyaPesanan } from "@/lib/ui/data/nama-draf";

const kelasDialog = "max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] max-w-[350px] data-[size=default]:max-w-[350px] data-[size=sm]:max-w-[350px] overflow-y-auto rounded-2xl p-5 ring-0 shadow-popup md:data-[size=default]:max-w-[420px] data-open:animate-none data-closed:animate-none";
const kelasKaki = "flex flex-col-reverse gap-2 md:flex-row md:justify-end";
const kelasTombol = "h-touch w-full md:h-9 md:w-auto";
const kelasFokusDialog = "[&_button:focus]:outline-2 [&_button:focus]:outline-solid [&_button:focus]:outline-offset-2 [&_button:focus]:outline-ring";
export const kelasFokusPutusan = "focus:outline-2 focus:outline-solid focus:outline-offset-2 focus:outline-ring";

export function KonfirmasiSetujui({ pesan, deskripsi, onSetujui, open, onOpenChange, perubahanUsaha = false, judul }: {
  pesan: string[];
  deskripsi: string;
  onSetujui: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  perubahanUsaha?: boolean;
  judul?: string;
}) {
  const kelasAksi = cn(kelasTombol, "h-auto min-h-touch min-w-0 py-2 md:h-auto md:min-h-9");
  const kelasLabel = "min-w-0 whitespace-normal wrap-anywhere";
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className={cn(kelasDialog, "grid-cols-1", perubahanUsaha && kelasFokusDialog)} onCloseAutoFocus={(event) => {
        event.preventDefault();
        document.getElementById("setujui-draf")?.focus();
      }}>
        <div className="flex items-start gap-3">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-perlu-cek" />
          <div className="min-w-0">
            <AlertDialogTitle className="text-section font-bold wrap-anywhere">
              {judul ?? (perubahanUsaha ? "Setujui harga menu?" : `Setujui dengan ${pesan.length} kolom belum dicek?`)}
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-1 text-tinta-700 wrap-anywhere">
              {deskripsi}
            </AlertDialogDescription>
            <ul className="mt-3 grid gap-2">{pesan.map((teks, indeks) => (
              <li className="flex items-start gap-2" key={indeks}>
                <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-perlu-cek" />
                <span className="min-w-0 wrap-anywhere">{teks}</span>
              </li>
            ))}</ul>
          </div>
        </div>
        <div className={kelasKaki}>
          <AlertDialogCancel variant="secondary" className={kelasAksi}><span className={kelasLabel}>Kembali mengecek</span></AlertDialogCancel>
          <AlertDialogAction className={kelasAksi} onClick={onSetujui}><span className={kelasLabel}>Tetap setujui</span></AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const alasanTolak = ["Bukan pesanan", "Pesanan ganda", "Pelanggan batal", "Alasan lain"];

export function KonfirmasiTolak({ nama, onTolak, sibuk, perubahanUsaha = false }: {
  /** null bila nama belum jelas: judul menjadi "Tolak pesanan ini?". */
  nama: string | null;
  onTolak: (alasan: string) => void;
  sibuk: boolean;
  perubahanUsaha?: boolean;
}) {
  const [alasan, setAlasan] = useState("");
  const [lain, setLain] = useState("");
  const id = useId();
  const lengkap = alasan === "Alasan lain" ? lain.trim() : alasan;
  return (
    <AlertDialog onOpenChange={(open) => { if (open) { setAlasan(""); setLain(""); } }}>
      <AlertDialogTrigger asChild>
        <Button variant="secondary" className={cn("h-touch min-w-touch bg-gagal-bg text-gagal hover:bg-gagal/20 md:h-9",
          perubahanUsaha && kelasFokusPutusan)}
          type="button" disabled={sibuk}>
          <X aria-hidden="true" /><span className={perubahanUsaha ? undefined : "sr-only md:not-sr-only"}>Tolak</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={cn(kelasDialog, perubahanUsaha && kelasFokusDialog)}>
        <div className="flex items-start gap-3">
          <CircleX aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gagal" />
          <div>
            <AlertDialogTitle className="text-section font-bold wrap-anywhere">
              {perubahanUsaha ? "Tolak perubahan data?" : tanyaPesanan("Tolak", nama)}
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-1 text-tinta-700">
              {perubahanUsaha ? "Pilih alasan penolakan." : "Pesanan tidak masuk jadwal. Pilih alasan penolakan."}
            </AlertDialogDescription>
          </div>
        </div>
        <RadioGroup aria-label="Alasan penolakan" value={alasan} onValueChange={setAlasan} className="gap-0">
          {(perubahanUsaha ? ["Isian keliru", "Perubahan ganda", "Alasan lain"] : alasanTolak).map((opsi, index) => (
            <div key={opsi} className="flex items-center gap-3 px-1">
              <RadioGroupItem id={id + index} value={opsi} className="size-5" />
              <Label className="min-h-touch flex-1 cursor-pointer md:min-h-9" htmlFor={id + index}>{opsi}</Label>
            </div>
          ))}
        </RadioGroup>
        {alasan === "Alasan lain" && (
          <div className="grid gap-2">
            <Label htmlFor={id + "lain"}>Tulis alasan</Label>
            <Input id={id + "lain"} className="h-touch text-base" maxLength={255} value={lain} onChange={(event) => setLain(event.target.value)} />
          </div>
        )}
        <div className={kelasKaki}>
          <AlertDialogCancel variant="secondary" className={kelasTombol}>Batal</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={!lengkap} className={cn(kelasTombol, "bg-gagal text-white hover:bg-gagal/90")} onClick={() => onTolak(lengkap)}>
            {perubahanUsaha ? "Tolak perubahan" : "Tolak pesanan"}
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
