"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { atributIsian, gayaIsian, KolomIsian, useSimpan } from "@/components/pelanggan/kolom-isian";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Pengaturan } from "@/lib/kontrak";
import { ubahPengaturan } from "@/lib/ui/data/usaha";

const keIsian = ({ namaUsaha, namaPemilik, kota, kapasitasBoxHarian }: Pengaturan) => ({
  namaUsaha, namaPemilik, kota: kota ?? "", kapasitas: kapasitasBoxHarian ? String(kapasitasBoxHarian) : "",
});

/** Kosong = tidak dipakai (null). Selain itu bilangan bulat 1 sampai 10000. */
function bacaKapasitas(teks: string): { nilai: number | null; galat?: string } {
  const bersih = teks.trim();
  if (!bersih) return { nilai: null };
  const nilai = Number(bersih);
  if (!/^\d+$/.test(bersih) || nilai < 1 || nilai > 10000) {
    return { nilai: null, galat: "Isi angka bulat 1 sampai 10000, atau kosongkan" };
  }
  return { nilai };
}

export function FormProfil({ awal }: { awal: Pengaturan }) {
  const [isian, setIsian] = useState(() => keIsian(awal));
  const [galatKolom, setGalatKolom] = useState<{ namaUsaha?: string; namaPemilik?: string; kapasitas?: string }>({});
  const { sibuk, galat, simpan } = useSimpan();

  function kirim(peristiwa: FormEvent) {
    peristiwa.preventDefault();
    const namaUsaha = isian.namaUsaha.trim();
    const namaPemilik = isian.namaPemilik.trim();
    const kapasitas = bacaKapasitas(isian.kapasitas);
    const salah = {
      namaUsaha: namaUsaha ? undefined : "Nama usaha wajib diisi",
      namaPemilik: namaPemilik ? undefined : "Nama pemilik wajib diisi",
      kapasitas: kapasitas.galat,
    };
    setGalatKolom(salah);
    if (!namaUsaha || !namaPemilik || kapasitas.galat) return;
    void simpan(async () => {
      setIsian(keIsian(await ubahPengaturan({
        namaUsaha, namaPemilik, kota: isian.kota.trim() || null, kapasitasBoxHarian: kapasitas.nilai,
      })));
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
        <KolomIsian id="pengaturan-nomor-pemilik" label="Nomor WhatsApp pemilik" keterangan="Juga identitas akun, tidak diubah di sini.">
          <Input id="pengaturan-nomor-pemilik" aria-describedby="pengaturan-nomor-pemilik-keterangan"
            value={awal.nomorPemilik || "Belum dipasang"} readOnly className={`${gayaIsian} bg-muted`} />
        </KolomIsian>
        <KolomIsian id="pengaturan-kota" label="Kota">
          <Input id="pengaturan-kota" {...ketik("kota")} placeholder="Belum diisi" />
        </KolomIsian>
        <KolomIsian id="pengaturan-kapasitas" label="Kapasitas masak per hari" galat={galatKolom.kapasitas}
          keterangan="Jumlah box atau porsi. Kosongkan bila tidak dipakai. Pesanan yang melewati batas diberi tanda, tetap bisa disetujui.">
          <div className="relative">
            <Input {...atributIsian("pengaturan-kapasitas", galatKolom.kapasitas)} {...ketik("kapasitas")}
              aria-describedby={galatKolom.kapasitas ? "pengaturan-kapasitas-galat pengaturan-kapasitas-keterangan" : "pengaturan-kapasitas-keterangan"}
              inputMode="numeric" maxLength={5} placeholder="Tidak dipakai" className={`${gayaIsian} pr-20`} />
            <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-caption text-muted-foreground">box/porsi</span>
          </div>
        </KolomIsian>
      </div>
      {galat && <p role="alert" className="mt-3 text-gagal">{galat}</p>}
      <Button type="submit" disabled={sibuk} className="mt-4 h-touch w-full px-4 font-semibold sm:w-auto md:h-10">
        {sibuk ? "Menyimpan…" : "Simpan perubahan"}
      </Button>
    </form>
  );
}
