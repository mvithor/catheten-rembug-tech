"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { atributIsian, gayaIsian, KolomIsian, useSimpan } from "@/components/pelanggan/kolom-isian";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Pengaturan } from "@/lib/kontrak";
import { ubahPengaturan } from "@/lib/ui/data/usaha";

const keIsian = ({ namaUsaha, namaPemilik, kota }: Pengaturan) => ({ namaUsaha, namaPemilik, kota: kota ?? "" });

export function FormProfil({ awal }: { awal: Pengaturan }) {
  const [isian, setIsian] = useState(() => keIsian(awal));
  const [galatKolom, setGalatKolom] = useState<{ namaUsaha?: string; namaPemilik?: string }>({});
  const { sibuk, galat, simpan } = useSimpan();

  function kirim(peristiwa: FormEvent) {
    peristiwa.preventDefault();
    const namaUsaha = isian.namaUsaha.trim();
    const namaPemilik = isian.namaPemilik.trim();
    const salah = {
      namaUsaha: namaUsaha ? undefined : "Nama usaha wajib diisi",
      namaPemilik: namaPemilik ? undefined : "Nama pemilik wajib diisi",
    };
    setGalatKolom(salah);
    if (!namaUsaha || !namaPemilik) return;
    void simpan(async () => {
      setIsian(keIsian(await ubahPengaturan({ namaUsaha, namaPemilik, kota: isian.kota.trim() || null })));
      toast.success("Profil usaha disimpan");
    });
  }

  const ketik = (kolom: keyof typeof isian) => ({
    value: isian[kolom],
    onChange: (e: { target: { value: string } }) => setIsian((lama) => ({ ...lama, [kolom]: e.target.value })),
    maxLength: 255,
    readOnly: sibuk,
    className: gayaIsian,
  });

  return (
    <form onSubmit={kirim} noValidate>
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <KolomIsian id="pengaturan-nama-usaha" label="Nama usaha" galat={galatKolom.namaUsaha}>
          <Input {...atributIsian("pengaturan-nama-usaha", galatKolom.namaUsaha)} {...ketik("namaUsaha")} autoComplete="organization" />
        </KolomIsian>
        <KolomIsian id="pengaturan-nama-pemilik" label="Nama pemilik" galat={galatKolom.namaPemilik}>
          <Input {...atributIsian("pengaturan-nama-pemilik", galatKolom.namaPemilik)} {...ketik("namaPemilik")} autoComplete="name" />
        </KolomIsian>
        {/* GET pengaturan tidak memuat nomor: tempat isian dari desain, tidak bisa diubah. */}
        <KolomIsian id="pengaturan-nomor-pemilik" label="Nomor WhatsApp pemilik" keterangan="Juga identitas akun, tidak diubah di sini.">
          <Input id="pengaturan-nomor-pemilik" value="[NOMOR PEMILIK]" readOnly className={`${gayaIsian} bg-muted`} />
        </KolomIsian>
        <KolomIsian id="pengaturan-kota" label="Kota">
          <Input id="pengaturan-kota" {...ketik("kota")} placeholder="Belum diisi" />
        </KolomIsian>
      </div>
      {galat && <p role="alert" className="mt-3 text-gagal">{galat}</p>}
      <Button type="submit" disabled={sibuk} className="mt-4 h-touch w-full px-4 font-semibold sm:w-auto md:h-10">
        {sibuk ? "Menyimpan…" : "Simpan perubahan"}
      </Button>
    </form>
  );
}
