"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { JendelaKerja, tombolKedua, tombolUtama } from "@/components/pesanan/bersama";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Pelanggan } from "@/lib/kontrak";
import { ubahPelanggan } from "@/lib/ui/data/usaha";
import { atributIsian, gayaIsian, KolomIsian, useSimpan } from "./kolom-isian";

const keIsian = ({ nama, telepon, alamat }: Pelanggan) => ({ nama, telepon: telepon ?? "", alamat: alamat ?? "" });

export function DialogUbahPelanggan({ pelanggan, pemicu, onTersimpan }: {
  pelanggan: Pelanggan;
  pemicu: ReactNode;
  onTersimpan: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [isian, setIsian] = useState(() => keIsian(pelanggan));
  const [galatNama, setGalatNama] = useState("");
  const { sibuk, galat, setGalat, simpan } = useSimpan();

  function ubahBuka(buka: boolean) {
    if (sibuk) return;
    if (buka) {
      setIsian(keIsian(pelanggan));
      setGalatNama("");
      setGalat("");
    }
    setOpen(buka);
  }

  function kirim(peristiwa: FormEvent) {
    peristiwa.preventDefault();
    const nama = isian.nama.trim();
    setGalatNama(nama ? "" : "Nama wajib diisi");
    if (!nama) return;
    void simpan(async () => {
      // Nama lain tidak dikirim: GET pelanggan tidak memuatnya, jadi tidak boleh tertimpa.
      await ubahPelanggan(pelanggan.id, {
        nama,
        telepon: isian.telepon.trim() || null,
        alamat: isian.alamat.trim() || null,
      });
      setOpen(false);
      toast.success("Data pelanggan disimpan");
      onTersimpan();
    });
  }

  const ketik = (kolom: keyof typeof isian) => ({
    value: isian[kolom],
    onChange: (e: { target: { value: string } }) => setIsian((lama) => ({ ...lama, [kolom]: e.target.value })),
    className: gayaIsian,
  });

  return (
    <JendelaKerja
      open={open}
      onOpenChange={ubahBuka}
      pemicu={pemicu}
      judul="Ubah data pelanggan"
      keterangan="Perubahan berlaku untuk pesanan berikutnya."
      kaki={
        <>
          <Button type="button" variant="ghost" className={tombolKedua} disabled={sibuk} onClick={() => ubahBuka(false)}>
            Batal
          </Button>
          <Button type="submit" form={`${id}-formulir`} className={tombolUtama} disabled={sibuk}>
            {sibuk ? "Menyimpan…" : "Simpan"}
          </Button>
        </>
      }
    >
      <form id={`${id}-formulir`} onSubmit={kirim} noValidate className="space-y-4">
        <KolomIsian id={`${id}-nama`} label="Nama" galat={galatNama}>
          <Input {...atributIsian(`${id}-nama`, galatNama)} {...ketik("nama")} autoComplete="off" maxLength={255} />
        </KolomIsian>
        <KolomIsian id={`${id}-telepon`} label="Nomor WhatsApp">
          <Input id={`${id}-telepon`} {...ketik("telepon")} type="tel" autoComplete="off" maxLength={255} placeholder="Belum diisi" />
        </KolomIsian>
        <KolomIsian id={`${id}-alamat`} label="Alamat kirim utama">
          <Input id={`${id}-alamat`} {...ketik("alamat")} autoComplete="off" placeholder="Belum diisi" />
        </KolomIsian>
        {galat && <p role="alert" className="text-gagal">{galat}</p>}
      </form>
    </JendelaKerja>
  );
}
