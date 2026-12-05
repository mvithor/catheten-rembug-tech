"use client";

import { CircleX } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { masukDemo } from "@/lib/ui/api";
import { pesanGagalMasuk } from "./bantuan";

export function FormMasuk() {
  const [kode, setKode] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState<ReturnType<typeof pesanGagalMasuk>>();
  const isian = useRef<HTMLInputElement>(null);

  async function kirim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (memuat) return;
    setGalat(undefined);
    setMemuat(true);
    try {
      await masukDemo(kode);
      window.location.replace("/");
    } catch (sebab) {
      setGalat(pesanGagalMasuk(sebab));
      setMemuat(false);
      // Isian dibiarkan supaya bisa dibetulkan, dan fokus kembali ke kolom.
      isian.current?.focus();
    }
  }

  return (
    <form onSubmit={kirim} className="mt-9 grid" aria-busy={memuat}>
      <Label htmlFor="kode-demo" className="mb-2 text-section font-bold">Kode demo</Label>
      <Input
        ref={isian}
        id="kode-demo"
        required
        type="text"
        placeholder="Ketik kode demo"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={kode}
        aria-invalid={galat?.kodeSalah || undefined}
        aria-describedby={galat ? "galat-masuk" : undefined}
        onChange={(event) => { setKode(event.target.value); setGalat(undefined); }}
        className="h-12 rounded-tab px-3.5 tracking-wide aria-invalid:border-2 aria-invalid:border-gagal aria-invalid:ring-0 aria-invalid:focus-visible:ring-3 aria-invalid:focus-visible:ring-gagal/30 md:h-11 md:text-base"
      />
      {galat && (
        <p id="galat-masuk" role="alert" className="mt-2 flex items-start gap-2 text-caption font-bold text-gagal">
          <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden="true" strokeWidth={1.75} />
          {galat.pesan}
        </p>
      )}
      <Button type="submit" disabled={memuat} className="mt-3.5 h-12 rounded-tab text-[0.9375rem] font-bold md:h-11">
        {memuat ? "Sedang masuk…" : "Masuk"}
      </Button>
    </form>
  );
}
