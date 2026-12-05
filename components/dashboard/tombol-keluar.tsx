"use client";

import { LogOut } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "cn";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { keluarSesi } from "@/lib/ui/api";

export function TombolKeluar({ className }: { className?: string }) {
  const [terbuka, setTerbuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const terkunci = useRef(false);

  async function keluar() {
    if (terkunci.current) return;
    terkunci.current = true;
    setSibuk(true);
    setGalat("");
    try {
      await keluarSesi();
      window.location.replace("/masuk");
    } catch (sebab) {
      terkunci.current = false;
      setSibuk(false);
      setGalat(sebab instanceof Error ? sebab.message : "Sesi belum bisa ditutup.");
    }
  }

  return (
    <AlertDialog open={terbuka} onOpenChange={(open) => {
      if (terkunci.current) return;
      setGalat("");
      setTerbuka(open);
    }}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" className={cn("h-touch justify-start gap-3 font-semibold md:h-10", className)}>
          <LogOut className="size-5 shrink-0" aria-hidden="true" strokeWidth={1.75} /> Keluar
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] max-w-[350px] overflow-y-auto rounded-2xl p-5 ring-0 shadow-popup md:data-[size=default]:max-w-[420px] data-open:animate-none data-closed:animate-none">
        <AlertDialogTitle className="text-section font-bold">Keluar dari CATHETEN?</AlertDialogTitle>
        <AlertDialogDescription className="text-tinta-700">
          Untuk masuk lagi, gunakan tautan dari WhatsApp atau kode akun demo.
        </AlertDialogDescription>
        {galat && <p role="alert" className="text-gagal">{galat}</p>}
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <AlertDialogCancel variant="secondary" disabled={sibuk} className="h-touch md:h-9">Batal</AlertDialogCancel>
          <Button type="button" variant="destructive" disabled={sibuk} onClick={() => void keluar()}
            aria-live="polite" className="h-touch bg-gagal text-white hover:bg-gagal/90 md:h-9">
            {sibuk ? "Keluar…" : galat ? "Coba lagi" : "Keluar"}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
