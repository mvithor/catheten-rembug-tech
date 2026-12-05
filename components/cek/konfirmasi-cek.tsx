"use client";

import { Check, CircleX, TriangleAlert, X } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "cn";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const kelasDialog = "max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] max-w-[350px] overflow-y-auto rounded-2xl p-5 ring-0 shadow-popup md:data-[size=default]:max-w-[420px] data-open:animate-none data-closed:animate-none";
const kelasKaki = "flex flex-col-reverse gap-2 md:flex-row md:justify-end";
const kelasTombol = "h-touch w-full md:h-9 md:w-auto";

export function KonfirmasiSetujui({ nama, pesan, onSetujui, open, onOpenChange }: {
  nama: string;
  pesan: string[];
  onSetujui: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const Icon = pesan.length > 0 ? TriangleAlert : Check;
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className={kelasDialog} onCloseAutoFocus={(event) => {
        event.preventDefault();
        document.getElementById("setujui-draf")?.focus();
      }}>
        <div className="flex items-start gap-3">
          <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", pesan.length > 0 ? "text-perlu-cek" : "text-lunas")} />
          <div className="min-w-0">
            <AlertDialogTitle className="text-section font-bold wrap-anywhere">
              {pesan.length > 0 ? "Setujui dengan " + pesan.length + " kolom belum dicek?" : "Setujui pesanan " + nama + "?"}
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-1 text-tinta-700">
              {pesan.length > 0 ? "Pesanan akan masuk jadwal. Kolom ini bisa diubah nanti." : "Pesanan akan masuk jadwal dan daftar masak."}
            </AlertDialogDescription>
            {pesan.length > 0 && <ul className="mt-3 grid gap-2">{pesan.map((teks) => (
              <li className="flex items-start gap-2" key={teks}><TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-perlu-cek" />{teks}</li>
            ))}</ul>}
          </div>
        </div>
        <div className={kelasKaki}>
          <AlertDialogCancel variant="secondary" className={kelasTombol}>Kembali mengecek</AlertDialogCancel>
          <AlertDialogAction className={kelasTombol} onClick={onSetujui}>{pesan.length > 0 ? "Tetap setujui" : "Setujui"}</AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const alasanTolak = ["Bukan pesanan", "Pesanan ganda", "Pelanggan batal", "Alasan lain"];

export function KonfirmasiTolak({ nama, onTolak, sibuk }: {
  nama: string;
  onTolak: (alasan: string) => void;
  sibuk: boolean;
}) {
  const [alasan, setAlasan] = useState("");
  const [lain, setLain] = useState("");
  const id = useId();
  const lengkap = alasan === "Alasan lain" ? lain.trim() : alasan;
  return (
    <AlertDialog onOpenChange={(open) => { if (open) { setAlasan(""); setLain(""); } }}>
      <AlertDialogTrigger asChild>
        <Button variant="secondary" className="h-touch min-w-touch bg-gagal-bg text-gagal hover:bg-gagal/20 md:h-9"
          type="button" disabled={sibuk}>
          <X aria-hidden="true" /><span className="sr-only md:not-sr-only">Tolak</span>
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={kelasDialog}>
        <div className="flex items-start gap-3">
          <CircleX aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-gagal" />
          <div>
            <AlertDialogTitle className="text-section font-bold wrap-anywhere">Tolak pesanan {nama}?</AlertDialogTitle>
            <AlertDialogDescription className="mt-1 text-tinta-700">Pesanan tidak masuk jadwal. Pilih alasan penolakan.</AlertDialogDescription>
          </div>
        </div>
        <RadioGroup aria-label="Alasan penolakan" value={alasan} onValueChange={setAlasan} className="gap-0">
          {alasanTolak.map((opsi, index) => (
            <div key={opsi} className="flex items-center gap-3 px-1">
              <RadioGroupItem id={id + index} value={opsi} className="size-5" />
              <Label className="min-h-touch flex-1 cursor-pointer md:min-h-9" htmlFor={id + index}>{opsi}</Label>
            </div>
          ))}
        </RadioGroup>
        {alasan === "Alasan lain" && (
          <div className="grid gap-2">
            <Label htmlFor={id + "lain"}>Tulis alasan</Label>
            <Input id={id + "lain"} className="h-touch text-base" value={lain} onChange={(event) => setLain(event.target.value)} />
          </div>
        )}
        <div className={kelasKaki}>
          <AlertDialogCancel variant="secondary" className={kelasTombol}>Batal</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={!lengkap} className={cn(kelasTombol, "bg-gagal text-white hover:bg-gagal/90")} onClick={() => onTolak(lengkap)}>
            Tolak pesanan
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
