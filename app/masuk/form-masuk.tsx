"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { masukDemo } from "@/lib/ui/api";

export function FormMasuk() {
  const [kode, setKode] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [galat, setGalat] = useState("");

  async function kirim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (memuat) return;
    setGalat("");
    setMemuat(true);
    try {
      await masukDemo(kode);
      window.location.replace("/");
    } catch (sebab) {
      setGalat(sebab instanceof Error ? sebab.message : "Masuk belum berhasil. Coba lagi.");
      setMemuat(false);
    }
  }

  return (
      <form onSubmit={kirim} className="mt-6 grid gap-2" aria-busy={memuat}>
        <Label htmlFor="kode-demo">Kode demo</Label>
        <Input
          id="kode-demo"
          required
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={kode}
          aria-invalid={galat === "Kode tidak cocok."}
          aria-describedby={galat ? "galat-masuk" : undefined}
          onChange={(event) => { setKode(event.target.value); setGalat(""); }}
          className="h-touch text-base"
        />
        {galat && <p id="galat-masuk" role="alert" className="text-gagal">{galat}</p>}
        <Button type="submit" disabled={memuat || !kode.trim()} className="mt-2 h-touch">
          {memuat ? "Sedang masuk…" : "Masuk"}
        </Button>
      </form>
  );
}
