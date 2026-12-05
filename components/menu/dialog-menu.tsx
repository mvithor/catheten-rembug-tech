"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { atributIsian, gayaIsian, KolomIsian, useSimpan } from "@/components/pelanggan/kolom-isian";
import { JendelaKerja, tombolKedua, tombolUtama } from "@/components/pesanan/bersama";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { SatuanMenuSchema, type Menu } from "@/lib/kontrak";
import { tambahMenu, ubahMenu } from "@/lib/ui/data/usaha";
import { IsianSebutan } from "./isian-sebutan";
import { bacaIsianMenu, isianAwalMenu, type GalatIsianMenu, type IsianMenu } from "./logika";

/** Tanpa `menu` berarti menambah menu baru. */
export function DialogMenu({ menu, pemicu, onTersimpan }: {
  menu?: Menu;
  pemicu: ReactNode;
  onTersimpan: () => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [isian, setIsian] = useState(() => isianAwalMenu(menu));
  const [galatKolom, setGalatKolom] = useState<GalatIsianMenu>({});
  const { sibuk, galat, setGalat, simpan } = useSimpan();

  const ubah = (sebagian: Partial<IsianMenu>) => setIsian((lama) => ({ ...lama, ...sebagian }));

  function ubahBuka(buka: boolean) {
    if (sibuk) return;
    if (buka) {
      setIsian(isianAwalMenu(menu));
      setGalatKolom({});
      setGalat("");
    }
    setOpen(buka);
  }

  function kirim(peristiwa: FormEvent) {
    peristiwa.preventDefault();
    const hasil = bacaIsianMenu(isian);
    setGalatKolom("galat" in hasil ? hasil.galat : {});
    if ("galat" in hasil) return;
    void simpan(async () => {
      await (menu ? ubahMenu(menu.id, hasil.data) : tambahMenu(hasil.data));
      setOpen(false);
      toast.success(menu ? "Perubahan menu disimpan" : "Menu ditambahkan");
      onTersimpan();
    });
  }

  return (
    <JendelaKerja
      open={open}
      onOpenChange={ubahBuka}
      pemicu={pemicu}
      judul={menu ? "Ubah menu" : "Tambah menu"}
      keterangan={menu ? "Pesanan yang sudah dicatat tidak ikut berubah." : "Muncul di daftar menu yang dikenali AI."}
      kaki={
        <>
          <Button type="button" variant="ghost" className={tombolKedua} disabled={sibuk} onClick={() => ubahBuka(false)}>
            Batal
          </Button>
          <Button type="submit" form={`${id}-formulir`} className={tombolUtama} disabled={sibuk}>
            {sibuk ? "Menyimpan…" : "Simpan menu"}
          </Button>
        </>
      }
    >
      <form id={`${id}-formulir`} onSubmit={kirim} noValidate className="space-y-4">
        <KolomIsian id={`${id}-nama`} label="Nama menu" galat={galatKolom.nama}>
          <Input
            {...atributIsian(`${id}-nama`, galatKolom.nama)}
            value={isian.nama}
            onChange={(e) => ubah({ nama: e.target.value })}
            autoComplete="off"
            maxLength={255}
            className={gayaIsian}
          />
        </KolomIsian>

        <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] items-start gap-3">
          <KolomIsian id={`${id}-harga`} label={`Harga per ${isian.satuan}`} galat={galatKolom.harga}>
            <div className="relative">
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-px left-px flex items-center rounded-l-lg bg-muted px-3 font-semibold text-tinta-700">
                Rp
              </span>
              <Input
                {...atributIsian(`${id}-harga`, galatKolom.harga)}
                value={isian.harga}
                onChange={(e) => ubah({ harga: e.target.value })}
                inputMode="numeric"
                autoComplete="off"
                className={`${gayaIsian} pl-13`}
              />
            </div>
          </KolomIsian>
          <KolomIsian id={`${id}-satuan`} label="Satuan">
            <Select value={isian.satuan} onValueChange={(nilai) => ubah({ satuan: SatuanMenuSchema.parse(nilai) })}>
              <SelectTrigger id={`${id}-satuan`} className="w-full bg-card text-base data-[size=default]:h-touch md:text-sm md:data-[size=default]:h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {SatuanMenuSchema.options.map((satuan) => (
                  <SelectItem key={satuan} value={satuan} className="min-h-touch md:min-h-9">{satuan}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </KolomIsian>
        </div>

        <KolomIsian id={`${id}-sebutan`} label="Sebutan pelanggan">
          <IsianSebutan
            id={`${id}-sebutan`}
            alias={isian.alias}
            teks={isian.sebutanBaru}
            onUbah={(alias, sebutanBaru) => ubah({ alias, sebutanBaru })}
          />
        </KolomIsian>

        <KolomIsian id={`${id}-isi`} label="Isi menu">
          <Textarea
            id={`${id}-isi`}
            value={isian.isi}
            onChange={(e) => ubah({ isi: e.target.value })}
            placeholder="Tidak wajib, cth. nasi kuning, ayam goreng, sambal"
            className="min-h-20 bg-card text-base md:text-sm"
          />
        </KolomIsian>

        <div className="flex items-center justify-between gap-3 rounded-xl bg-muted p-4">
          <Label htmlFor={`${id}-aktif`} className="min-h-touch flex-1 cursor-pointer flex-col items-start justify-center gap-1">
            <span className="font-bold text-foreground">Bisa dipesan</span>
            <span className="text-caption font-normal text-tinta-700">Matikan bila menu sedang libur.</span>
          </Label>
          <Switch id={`${id}-aktif`} checked={isian.aktif} onCheckedChange={(aktif) => ubah({ aktif })} className="cursor-pointer" />
        </div>

        {galat && <p role="alert" className="text-gagal">{galat}</p>}
      </form>
    </JendelaKerja>
  );
}
