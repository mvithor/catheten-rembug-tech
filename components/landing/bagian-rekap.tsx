"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ChevronRight,
  CircleX,
  ClipboardCheck,
  Contrast,
  Download,
  House,
  List,
  Plus,
  Printer,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Utensils,
} from "lucide-react";
import { useMunculSaatGulir } from "./use-muncul";

const HARI_PITA = [
  { hari: "Kam 10", jumlah: "25 box", ket: "selesai", aktif: false },
  { hari: "Jum 11", jumlah: "65 box", ket: "hari ini", aktif: true },
  { hari: "Sab 12", jumlah: "85 box", ket: "+40 dicek", aktif: false },
  { hari: "Min 13", jumlah: "70 box", ket: "+25 dicek", aktif: false },
  { hari: "Sen 14", jumlah: "55 box", ket: "", aktif: false },
];

const DAFTAR_MASAK = [
  { nama: "Nasi Ayam Bakar", jumlah: "30 box", persen: 100 },
  { nama: "Paket A", jumlah: "20 box", persen: 67 },
  { nama: "Snack Box", jumlah: "15 box", persen: 50 },
];

const LEGENDA_REKAP = [
  { angka: 1, judul: "Perlu tindakan", ket: "Pesanan yang belum dicek muncul paling atas." },
  { angka: 2, judul: "Daftar masak", ket: "Total box per menu untuk hari ini." },
  { angka: 3, judul: "Tagihan sisa bayar", ket: "Teks tagihan siap disalin ke pelanggan." },
];

export function BagianRekap() {
  const { ref, status, kurangiGerak } = useMunculSaatGulir(0.12);
  const [hitungBox, setHitungBox] = useState(65);

  useEffect(() => {
    if (kurangiGerak || status === "awal") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Pastikan angka akhir 65 tampil saat JS baru aktif atau gerak dikurangi
      setHitungBox(65);
      return;
    }
    if (status === "tunggu") {
      setHitungBox(0);
      return;
    }

    let frameId = 0;
    const durasi = 800;
    const mulai = performance.now();

    function langkah(waktu: number) {
      const progres = Math.min(1, (waktu - mulai) / durasi);
      const terkurva = 1 - Math.pow(1 - progres, 3);
      setHitungBox(Math.round(terkurva * 65));
      if (progres < 1) {
        frameId = requestAnimationFrame(langkah);
      }
    }

    frameId = requestAnimationFrame(langkah);
    return () => cancelAnimationFrame(frameId);
  }, [status, kurangiGerak]);

  return (
    <section id="rekap" className="bg-white py-16 md:py-24">
      <div ref={ref} data-anim={status} className="mx-auto max-w-[1160px] px-5 md:px-8">
        {/* Kepala bagian */}
        <div className="anim-naik grid gap-4 lg:grid-cols-[1.05fr_1fr] lg:items-end lg:gap-12">
          <h2 className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.14] font-bold tracking-[-0.025em] text-[#252A1C]">
            Pesanan yang disetujui terkumpul di satu tautan
          </h2>
          <p className="text-[16px] leading-[1.6] text-[#434838]">
            Buka tautannya di HP atau laptop untuk melihat apa yang dimasak, dikirim, dan ditagih hari ini. Daftar masak
            bisa dicetak dan pesanan bisa diunduh ke Excel.
          </p>
        </div>

        {/* Tiruan dasbor laptop + HP (hiasan non-interaktif) */}
        <figure aria-label="Pratinjau dasbor rekap CATHETEN di laptop dan HP" className="anim-naik mt-10 md:mt-12">
          {/* Desktop: tiruan laptop + HP menumpuk di kiri bawah */}
          <div className="relative hidden lg:block lg:pl-16">
            <div className="rounded-[22px] bg-[#EFE8CD] p-3.5 shadow-[0_18px_48px_rgba(37,42,28,0.12)]">
              <div className="mb-3 flex justify-center">
                <span className="rounded-full bg-[#FBF8EC] px-4 py-1 text-[12px] font-medium text-[#585D4B]">
                  Tautan rekap, dibuka di browser laptop
                </span>
              </div>

              <div className="grid grid-cols-[190px_1fr] gap-2 rounded-[14px] bg-[#F6F0D7] p-2.5 text-[#252A1C]">
                {/* Sidebar kiri */}
                <aside aria-hidden="true" className="flex flex-col justify-between px-2 py-2 text-[12px]">
                  <div>
                    <p className="font-bold tracking-tight text-[#252A1C]">CATHETEN</p>
                    <p className="text-[11px] text-[#585D4B]">Dapur Bu Sari</p>

                    <div className="mt-3 rounded-lg bg-white px-2.5 py-2 text-center font-semibold text-[#252A1C] shadow-[0_1px_2px_rgba(37,42,28,0.08)]">
                      + Tambah pesanan
                    </div>

                    <p className="mt-4 px-2 text-[11px] text-[#585D4B]">Harian</p>
                    <ul className="mt-1 space-y-1">
                      <li className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-[#252A1C] shadow-[0_1px_2px_rgba(37,42,28,0.08)]">
                        <House className="size-3.5 text-[#4F5A3A]" strokeWidth={1.75} />
                        <span>Hari ini</span>
                      </li>
                      <li className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[#434838]">
                        <span className="flex items-center gap-2">
                          <ClipboardCheck className="size-3.5" strokeWidth={1.75} />
                          <span>Perlu dicek</span>
                        </span>
                        <span className="rounded-full bg-[#8A5300] px-1.5 text-[10px] font-bold text-white">2</span>
                      </li>
                      <li className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[#434838]">
                        <List className="size-3.5" strokeWidth={1.75} />
                        <span>Pesanan</span>
                      </li>
                    </ul>

                    <p className="mt-4 px-2 text-[11px] text-[#585D4B]">Usaha</p>
                    <ul className="mt-1 space-y-1 text-[#434838]">
                      <li className="flex items-center gap-2 px-2.5 py-1.5">
                        <TrendingUp className="size-3.5" strokeWidth={1.75} />
                        <span>Penjualan</span>
                      </li>
                      <li className="flex items-center gap-2 px-2.5 py-1.5">
                        <Users className="size-3.5" strokeWidth={1.75} />
                        <span>Pelanggan</span>
                      </li>
                      <li className="flex items-center gap-2 px-2.5 py-1.5">
                        <Utensils className="size-3.5" strokeWidth={1.75} />
                        <span>Menu dan harga</span>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-1.5 px-2 text-[11px] text-[#434838]">
                    <p>WhatsApp tersambung</p>
                    <p className="flex items-center gap-1.5">
                      <SlidersHorizontal className="size-3" strokeWidth={1.75} />
                      <span>Pengaturan</span>
                    </p>
                    <p className="pt-1 font-semibold text-[#252A1C]">Bu Sari (Pemilik)</p>
                  </div>
                </aside>

                {/* Panel isi putih */}
                <div aria-hidden="true" className="rounded-[12px] bg-white p-5">
                  <div className="flex items-center gap-2 border-b border-[#ECE6D0] pb-3 text-[12px]">
                    <span className="font-semibold text-[#252A1C]">Hari ini</span>
                    <span className="rounded-md bg-[#F7F3E5] px-2 py-0.5 text-[11px] font-medium text-[#585D4B]">
                      Data contoh
                    </span>
                  </div>

                  <div className="mt-3.5 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[20px] font-bold text-[#252A1C]">Jumat, 11 Des</p>
                      <p className="text-[12px] text-[#585D4B]">
                        3 pesanan disetujui, 65 box. Kirim pertama 10.00 ke Jl. Melati 12.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-[11.5px] font-semibold">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F7F3E5] px-3 py-1.5 text-[#252A1C]">
                        <Printer className="size-3.5" strokeWidth={1.75} />
                        Cetak lembar dapur
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#EFE8CD] px-3 py-1.5 text-[#252A1C]">
                        <Download className="size-3.5" strokeWidth={1.75} />
                        Unduh Excel
                      </span>
                    </div>
                  </div>

                  {/* Pita hari */}
                  <div className="mt-4 grid grid-cols-5 gap-2">
                    {HARI_PITA.map((h) => (
                      <div
                        key={h.hari}
                        className={[
                          "rounded-xl px-3 py-2 text-[11.5px]",
                          h.aktif ? "bg-[#252A1C] text-[#FBF8EC]" : "bg-[#F7F3E5] text-[#252A1C]",
                        ].join(" ")}
                      >
                        <p className={h.aktif ? "text-[#E8EFD6]" : "text-[#585D4B]"}>{h.hari}</p>
                        <p className="font-bold">{h.jumlah}</p>
                        {h.ket ? (
                          <p className={h.aktif ? "text-[#C5D89D]" : "text-[#585D4B]"}>{h.ket}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>

                  {/* Konten dua kolom di dasbor */}
                  <div className="mt-5 grid grid-cols-[1.45fr_1fr] gap-5">
                    <div>
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-bold text-[#252A1C]">Perlu tindakan</span>
                        <span className="text-[#585D4B]">4 hal</span>
                      </div>

                      <div className="relative mt-2.5 space-y-2">
                        {/* Penanda 1 */}
                        <span
                          className="anim-penanda absolute -left-3.5 top-2 z-10 flex size-6 items-center justify-center rounded-full bg-[#252A1C] text-[11px] font-bold text-[#FBF8EC] shadow-sm"
                          style={{ ["--delay" as string]: "240ms" }}
                        >
                          1
                        </span>

                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FBF8EC] px-3.5 py-2.5 text-[11.5px]">
                          <div>
                            <p className="font-bold text-[#252A1C]">2 pesanan perlu dicek</p>
                            <p className="text-[#585D4B]">Pak Joko, Sabtu 40 box. Mbak Ayu, Minggu 25 box.</p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-[#4F5A3A] px-2.5 py-1.5 font-semibold text-white">
                            Cek sekarang
                          </span>
                        </div>

                        <div className="relative flex items-center justify-between gap-2 rounded-xl bg-[#FBF8EC] px-3.5 py-2.5 text-[11.5px]">
                          {/* Penanda 3 */}
                          <span
                            className="anim-penanda absolute -left-3.5 top-3 z-10 flex size-6 items-center justify-center rounded-full bg-[#252A1C] text-[11px] font-bold text-[#FBF8EC] shadow-sm"
                            style={{ ["--delay" as string]: "560ms" }}
                          >
                            3
                          </span>
                          <div>
                            <p className="font-bold text-[#252A1C]">Tagih sisa Bu Rina, Rp200.000</p>
                            <p className="text-[#585D4B]">Dikirim 10.00 hari ini. DP Rp500.000 sudah masuk.</p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-[#EFE8CD] px-2.5 py-1.5 font-semibold text-[#252A1C]">
                            Salin teks tagihan
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FBF8EC] px-3.5 py-2.5 text-[11.5px]">
                          <div>
                            <p className="font-bold text-[#252A1C]">Tagih Mbak Dewi, Rp180.000</p>
                            <p className="text-[#585D4B]">Diambil sendiri 15.00. Belum ada pembayaran.</p>
                          </div>
                          <span className="shrink-0 rounded-lg bg-[#EFE8CD] px-2.5 py-1.5 font-semibold text-[#252A1C]">
                            Salin teks tagihan
                          </span>
                        </div>
                      </div>

                      {/* Tabel jadwal ringkas */}
                      <div className="mt-4">
                        <div className="flex items-center justify-between text-[12px]">
                          <span className="font-bold text-[#252A1C]">Jadwal kirim dan ambil</span>
                          <span className="text-[#4F5A3A] underline">Semua pesanan</span>
                        </div>
                        <table className="mt-2 w-full text-left text-[11px]">
                          <thead>
                            <tr className="bg-[#F7F3E5] text-[#585D4B]">
                              <th className="rounded-l-md px-2 py-1.5 font-medium">Jam</th>
                              <th className="px-2 py-1.5 font-medium">Pelanggan</th>
                              <th className="px-2 py-1.5 font-medium">Pesanan</th>
                              <th className="rounded-r-md px-2 py-1.5 font-medium">Bayar</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#ECE6D0]">
                            <tr>
                              <td className="px-2 py-2 font-bold">10.00</td>
                              <td className="px-2 py-2">
                                <span className="font-semibold">Bu Rina</span>
                                <span className="block text-[10px] text-[#585D4B]">Kirim, Jl. Melati 12</span>
                              </td>
                              <td className="px-2 py-2">Paket A x 20</td>
                              <td className="px-2 py-2">
                                <span className="inline-flex items-center gap-1 rounded bg-[#E3EFF7] px-1.5 py-0.5 font-semibold text-[#1D5F8A]">
                                  <Contrast className="size-2.5" strokeWidth={2} />
                                  DP Rp500.000
                                </span>
                              </td>
                            </tr>
                            <tr>
                              <td className="px-2 py-2 font-bold">11.30</td>
                              <td className="px-2 py-2">
                                <span className="font-semibold">Pak Darto</span>
                                <span className="block text-[10px] text-[#585D4B]">Kirim, Balai Kelurahan</span>
                              </td>
                              <td className="px-2 py-2">Nasi Ayam Bakar x 30</td>
                              <td className="px-2 py-2">
                                <span className="inline-flex items-center gap-1 rounded bg-[#E3F0E3] px-1.5 py-0.5 font-semibold text-[#2E6B3F]">
                                  <Check className="size-2.5" strokeWidth={2} />
                                  Lunas
                                </span>
                              </td>
                            </tr>
                            <tr>
                              <td className="px-2 py-2 font-bold">15.00</td>
                              <td className="px-2 py-2">
                                <span className="font-semibold">Mbak Dewi</span>
                                <span className="block text-[10px] text-[#585D4B]">Ambil sendiri</span>
                              </td>
                              <td className="px-2 py-2">Snack Box x 15</td>
                              <td className="px-2 py-2">
                                <span className="inline-flex items-center gap-1 rounded bg-[#FDE8E6] px-1.5 py-0.5 font-semibold text-[#B42318]">
                                  <CircleX className="size-2.5" strokeWidth={2} />
                                  Belum bayar
                                </span>
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Kolom kanan: Daftar masak + Pembayaran */}
                    <div className="space-y-4">
                      <div className="relative rounded-xl bg-[#FBF8EC] p-4">
                        {/* Penanda 2 */}
                        <span
                          className="anim-penanda absolute -top-2.5 -left-2.5 z-10 flex size-6 items-center justify-center rounded-full bg-[#252A1C] text-[11px] font-bold text-[#FBF8EC] shadow-sm"
                          style={{ ["--delay" as string]: "400ms" }}
                        >
                          2
                        </span>

                        <div className="flex items-center justify-between text-[11.5px]">
                          <span className="font-bold text-[#252A1C]">Daftar masak</span>
                          <span className="text-[#585D4B]">yang disetujui</span>
                        </div>
                        <p className="mt-1 text-[28px] leading-tight font-bold tabular-nums text-[#252A1C]">
                          {hitungBox} box
                        </p>

                        <div className="mt-3 space-y-2.5 text-[11.5px]">
                          {DAFTAR_MASAK.map((m) => (
                            <div key={m.nama}>
                              <div className="flex justify-between font-medium text-[#252A1C]">
                                <span>{m.nama}</span>
                                <span className="font-bold">{m.jumlah}</span>
                              </div>
                              <div className="mt-1 h-1.5 w-full rounded-full bg-[#E8EFD6]">
                                <div className="h-1.5 rounded-full bg-[#6B7A50]" style={{ width: `${m.persen}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#FBF8EC] p-4 text-[11.5px]">
                        <p className="font-bold text-[#252A1C]">Pembayaran hari ini</p>
                        <dl className="mt-2.5 space-y-1.5">
                          <div className="flex justify-between">
                            <dt className="text-[#585D4B]">Nilai pesanan</dt>
                            <dd className="font-bold text-[#252A1C]">Rp1.630.000</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="text-[#585D4B]">Sudah masuk</dt>
                            <dd className="font-bold text-[#252A1C]">Rp1.250.000</dd>
                          </div>
                          <div className="flex justify-between">
                            <dt className="font-semibold text-[#B42318]">Belum dibayar</dt>
                            <dd className="font-bold text-[#B42318]">Rp380.000</dd>
                          </div>
                        </dl>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* HP menumpuk di kiri bawah pada desktop */}
            <div
              aria-hidden="true"
              className="absolute -bottom-8 left-0 z-20 w-[264px] rounded-[30px] border-[7px] border-[#252A1C] bg-[#F6F0D7] p-3 text-[#252A1C] shadow-[0_18px_42px_rgba(37,42,28,0.24)]"
            >
              <KartuHpRekap hitungBox={hitungBox} />
            </div>
          </div>

          {/* Seluler dan tablet: tampilkan tiruan HP rapi tanpa luber mendatar */}
          <div
            aria-hidden="true"
            className="mx-auto w-full max-w-[332px] rounded-[30px] border-[7px] border-[#252A1C] bg-[#F6F0D7] p-3 text-[#252A1C] shadow-[0_16px_38px_rgba(37,42,28,0.18)] lg:hidden"
          >
            <KartuHpRekap hitungBox={hitungBox} />
          </div>
        </figure>

        {/* Legenda penanda 1 - 2 - 3 */}
        <ol className="mt-10 grid gap-6 md:grid-cols-3 lg:mt-16">
          {LEGENDA_REKAP.map((item, idx) => (
            <li
              key={item.angka}
              className="anim-naik flex items-start gap-3.5"
              style={{ ["--delay" as string]: `${160 + idx * 140}ms` }}
            >
              <span
                aria-hidden="true"
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#252A1C] text-[13px] font-bold text-[#FBF8EC]"
              >
                {item.angka}
              </span>
              <div>
                <h3 className="text-[16px] font-bold text-[#252A1C]">{item.judul}</h3>
                <p className="mt-1 text-[14.5px] leading-relaxed text-[#434838]">{item.ket}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function KartuHpRekap({ hitungBox }: { hitungBox: number }) {
  return (
    <div className="space-y-3 text-[11px]">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[14px] font-bold text-[#252A1C]">Jumat, 11 Des</p>
          <p className="text-[10.5px] text-[#585D4B]">Dapur Bu Sari, data contoh</p>
        </div>
        <span className="flex size-7 items-center justify-center rounded-full bg-[#4F5A3A] text-[10px] font-bold text-white">
          BS
        </span>
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        {HARI_PITA.slice(0, 4).map((h) => (
          <div
            key={h.hari}
            className={[
              "rounded-lg px-1.5 py-1.5 text-[10px]",
              h.aktif ? "bg-[#252A1C] text-[#FBF8EC]" : "bg-white text-[#252A1C]",
            ].join(" ")}
          >
            <p className={h.aktif ? "text-[#E8EFD6]" : "text-[#585D4B]"}>{h.hari}</p>
            <p className="font-bold">{h.jumlah}</p>
          </div>
        ))}
      </div>

      <div className="space-y-1.5 rounded-xl bg-white p-2.5">
        <div className="flex justify-between font-bold text-[#252A1C]">
          <span>Perlu tindakan</span>
          <span className="font-normal text-[#585D4B]">3 hal</span>
        </div>
        <div className="flex items-center justify-between border-t border-[#ECE6D0] pt-1.5">
          <div>
            <p className="font-bold">2 pesanan perlu dicek</p>
            <p className="text-[10px] text-[#585D4B]">Pak Joko dan Mbak Ayu</p>
          </div>
          <ChevronRight className="size-3.5 text-[#585D4B]" strokeWidth={1.75} />
        </div>
        <div className="flex items-center justify-between border-t border-[#ECE6D0] pt-1.5">
          <div>
            <p className="font-bold">Tagih Bu Rina, Rp200.000</p>
            <p className="text-[10px] text-[#585D4B]">Dikirim 10.00 hari ini</p>
          </div>
          <ChevronRight className="size-3.5 text-[#585D4B]" strokeWidth={1.75} />
        </div>
      </div>

      <div className="rounded-xl bg-white p-2.5">
        <div className="flex justify-between text-[10.5px]">
          <span className="font-bold">Daftar masak</span>
          <span className="text-[#585D4B]">yang disetujui</span>
        </div>
        <p className="mt-0.5 text-[22px] leading-tight font-bold tabular-nums text-[#252A1C]">{hitungBox} box</p>
        <div className="mt-2 space-y-1.5">
          {DAFTAR_MASAK.map((m) => (
            <div key={m.nama}>
              <div className="flex justify-between text-[10px]">
                <span>{m.nama}</span>
                <span className="font-bold">{m.jumlah}</span>
              </div>
              <div className="mt-0.5 h-1 rounded-full bg-[#E8EFD6]">
                <div className="h-1 rounded-full bg-[#6B7A50]" style={{ width: `${m.persen}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tab bawah HP */}
      <div className="flex items-center justify-between rounded-xl bg-white px-2.5 py-2 text-[9.5px] text-[#434838]">
        <span className="rounded-full bg-[#C5D89D] px-2 py-1 font-bold text-[#252A1C]">Hari ini</span>
        <span>Perlu dicek</span>
        <span className="flex size-7 items-center justify-center rounded-full bg-[#4F5A3A] text-white">
          <Plus className="size-3.5" strokeWidth={2} />
        </span>
        <span>Pesanan</span>
        <span>Lainnya</span>
      </div>
    </div>
  );
}
