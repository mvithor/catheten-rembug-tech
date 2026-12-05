"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { X } from "lucide-react";
import { toast } from "sonner";
import { JendelaKerja, tombolKedua, tombolUtama } from "@/components/pesanan/bersama";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Pelanggan } from "@/lib/kontrak";
import { ubahPelanggan } from "@/lib/ui/data/usaha";
import { atributIsian, gayaIsian, KolomIsian, useSimpan } from "./kolom-isian";

const keIsian = ({ nama, telepon, alamat }: Pelanggan) => ({
  nama, telepon: telepon ?? "", alamat: alamat ?? "", namaLainBaru: "",
});

function tambahNamaLain(daftar: string[], teks: string) {
  const nama = teks.trim();
  return nama && !daftar.some((ada) => ada.toLowerCase() === nama.toLowerCase()) ? [...daftar, nama] : daftar;
}

export function DialogUbahPelanggan({ pelanggan, pemicu, onTersimpan }: {
  pelanggan: Pelanggan;
  pemicu: ReactNode;
  onTersimpan: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [isian, setIsian] = useState(() => keIsian(pelanggan));
  const [namaLain, setNamaLain] = useState(() => pelanggan.namaLain ?? []);
  const [namaLainDiubah, setNamaLainDiubah] = useState(false);
  const [galatNama, setGalatNama] = useState("");
  const { sibuk, galat, setGalat, simpan } = useSimpan();

  function ubahBuka(buka: boolean) {
    if (sibuk) return;
    if (buka) {
      setIsian(keIsian(pelanggan));
      setNamaLain(pelanggan.namaLain ?? []);
      setNamaLainDiubah(false);
      setGalatNama("");
      setGalat("");
    }
    setOpen(buka);
  }

  function tambah() {
    const hasil = tambahNamaLain(namaLain, isian.namaLainBaru);
    if (hasil !== namaLain) setNamaLainDiubah(true);
    setNamaLain(hasil);
    setIsian((lama) => ({ ...lama, namaLainBaru: "" }));
  }

  function kirim(peristiwa: FormEvent) {
    peristiwa.preventDefault();
    const nama = isian.nama.trim();
    setGalatNama(nama ? "" : "Nama wajib diisi");
    if (!nama) return;
    void simpan(async () => {
      const hasilNamaLain = tambahNamaLain(namaLain, isian.namaLainBaru);
      await ubahPelanggan(pelanggan.id, {
        nama,
        ...(namaLainDiubah || hasilNamaLain !== namaLain ? { namaLain: hasilNamaLain } : {}),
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
    readOnly: sibuk,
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
        <KolomIsian id={`${id}-nama-lain`} label="Nama lain" keterangan="Nama yang biasa dipakai pelanggan di WhatsApp.">
          {namaLain.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {namaLain.map((nama, indeks) => (
                <li key={`${indeks}-${nama}`} className="flex max-w-full items-center rounded-sm bg-accent pl-2.5">
                  <span className="min-w-0 wrap-anywhere">{nama}</span>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Hapus nama lain ${nama}`}
                    className="size-touch shrink-0 md:size-9" disabled={sibuk}
                    onClick={() => {
                      setNamaLain(namaLain.filter((_, posisi) => posisi !== indeks));
                      setNamaLainDiubah(true);
                    }}>
                    <X aria-hidden="true" strokeWidth={1.75} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <Input id={`${id}-nama-lain`} {...ketik("namaLainBaru")} autoComplete="off" maxLength={255}
              aria-describedby={`${id}-nama-lain-keterangan`}
              onKeyDown={(peristiwa) => {
                if (peristiwa.key !== "Enter" || peristiwa.nativeEvent.isComposing) return;
                peristiwa.preventDefault();
                tambah();
              }} />
            <Button type="button" variant="ghost" className={tombolKedua}
              disabled={sibuk || !isian.namaLainBaru.trim()} onClick={tambah}>
              Tambah
            </Button>
          </div>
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
