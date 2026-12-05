"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Camera, MessageCircle, Mic, Pause, Play } from "lucide-react";
import { TAB_CONTOH_PESANAN, type SegmenTeks, type TabContohItem } from "./data-contoh";
import { KartuPesanan } from "./kartu-pesanan";
import { PenghubungBaca } from "./penghubung-baca";
import { useMunculSaatGulir } from "./use-muncul";

const IKON_TAB = {
  voice: Mic,
  foto: Camera,
  chat: MessageCircle,
};

function renderSegmenKata(segmen: SegmenTeks[], animasiKata: boolean) {
  let indeksKata = 0;

  return segmen.map((seg, segIdx) => {
    if (!animasiKata) {
      if (seg.stabilo) {
        return (
          <mark
            key={segIdx}
            className="landing-stabilo-kata anim-stabilo"
            style={{ ["--delay" as string]: `${160 + segIdx * 45}ms` }}
          >
            {seg.teks}
          </mark>
        );
      }
      if (seg.coret) {
        return (
          <del key={segIdx} className="text-[#666653] line-through decoration-[#B42318]">
            {seg.teks}
          </del>
        );
      }
      return <span key={segIdx}>{seg.teks}</span>;
    }

    const bagian = seg.teks.split(/(\s+)/);
    const isi = bagian.map((potong, wIdx) => {
      if (!potong) return null;
      if (/^\s+$/.test(potong)) return potong;
      const delayMs = 80 + indeksKata * 24;
      indeksKata += 1;
      return (
        <span
          key={`${segIdx}-${wIdx}`}
          className="kata-transkrip-anim inline"
          style={{ ["--delay" as string]: `${delayMs}ms` }}
        >
          {potong}
        </span>
      );
    });

    if (seg.stabilo) {
      return (
        <mark
          key={segIdx}
          className="landing-stabilo-kata anim-stabilo"
          style={{ ["--delay" as string]: `${220 + segIdx * 45}ms` }}
        >
          {isi}
        </mark>
      );
    }
    return <span key={segIdx}>{isi}</span>;
  });
}

export function BagianContoh() {
  const { ref, status, kurangiGerak } = useMunculSaatGulir(0.14);
  const [tabAktif, setTabAktif] = useState<TabContohItem["id"]>("voice");
  const [sedangPutarSuara, setSedangPutarSuara] = useState(false);
  const [putarUlangKey, setPutarUlangKey] = useState(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sudahOtomatisRef = useRef(false);
  const baseId = useId();

  const itemAktif = TAB_CONTOH_PESANAN.find((t) => t.id === tabAktif) ?? TAB_CONTOH_PESANAN[0];

  function mulaiSimulasiSuara() {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (kurangiGerak) {
      setSedangPutarSuara(false);
      return;
    }
    setSedangPutarSuara(true);
    setPutarUlangKey((k) => k + 1);
    timerRef.current = setTimeout(() => {
      setSedangPutarSuara(false);
    }, 1800);
  }

  useEffect(() => {
    if (status === "tampil" && tabAktif === "voice" && !sudahOtomatisRef.current && !kurangiGerak) {
      sudahOtomatisRef.current = true;
      mulaiSimulasiSuara();
    }
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, kurangiGerak]);

  function pilihTab(idBaru: TabContohItem["id"]) {
    setTabAktif(idBaru);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (idBaru === "voice") {
      mulaiSimulasiSuara();
    } else {
      setSedangPutarSuara(false);
    }
  }

  function handleKeyTab(e: React.KeyboardEvent, indeks: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const arah = e.key === "ArrowRight" ? 1 : -1;
    const targetIdx = (indeks + arah + TAB_CONTOH_PESANAN.length) % TAB_CONTOH_PESANAN.length;
    pilihTab(TAB_CONTOH_PESANAN[targetIdx].id);
  }

  return (
    <section id="contoh" className="bg-[#FBF8EC] py-16 md:py-24">
      <div ref={ref} data-anim={status} className="mx-auto max-w-[1160px] px-5 md:px-8">
        {/* Kepala bagian */}
        <div className="anim-naik grid gap-4 lg:grid-cols-[1.05fr_1fr] lg:items-end lg:gap-12">
          <h2 className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.14] font-bold tracking-[-0.025em] text-[#252A1C]">
            Coba dengan pesanan yang lebih sulit
          </h2>
          <p className="text-[16px] leading-[1.6] text-[#434838]">
            Bahasa Jawa, tulisan tangan, dan pelanggan yang berubah pikiran. Pilih satu contoh, lihat kata mana yang
            dipakai, lalu tekan Setujui, Ubah, atau Tolak.
          </p>
        </div>

        {/* Pemilih tab */}
        <div
          role="tablist"
          aria-label="Pilih jenis contoh pesanan"
          className="anim-naik mt-8 grid grid-cols-1 gap-1.5 rounded-2xl bg-[#EFE8CD] p-1.5 sm:inline-grid sm:grid-cols-3"
          style={{ ["--delay" as string]: "80ms" }}
        >
          {TAB_CONTOH_PESANAN.map((tab, idx) => {
            const Ikon = IKON_TAB[tab.id];
            const aktif = tab.id === tabAktif;
            return (
              <button
                key={tab.id}
                id={`${baseId}-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={aktif}
                aria-controls={`${baseId}-panel`}
                tabIndex={aktif ? 0 : -1}
                onClick={() => pilihTab(tab.id)}
                onKeyDown={(e) => handleKeyTab(e, idx)}
                className={[
                  "landing-tombol inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[14px] font-semibold",
                  aktif
                    ? "bg-white text-[#252A1C] shadow-[0_1px_3px_rgba(37,42,28,0.12)]"
                    : "text-[#434838] hover:bg-[#F7F3E5] hover:text-[#252A1C]",
                ].join(" ")}
              >
                <Ikon className="size-4 shrink-0" aria-hidden="true" strokeWidth={1.75} />
                <span>{tab.labelTab}</span>
              </button>
            );
          })}
        </div>

        {/* Panel contoh aktif */}
        <div
          id={`${baseId}-panel`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${itemAktif.id}`}
          key={itemAktif.id}
          className="tab-panel-masuk mt-6 grid items-center gap-0 lg:grid-cols-[1fr_auto_1.06fr]"
        >
          {/* Kiri: sumber pesan */}
          <div className="rounded-2xl bg-[#EFE8CD] p-4 text-[#252A1C] sm:p-5">
            <div className="mb-3.5 flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#5E6B47] text-[13px] font-bold text-white"
              >
                {itemAktif.inisial}
              </span>
              <div>
                <p className="text-[15px] leading-tight font-bold text-[#252A1C]">{itemAktif.namaPengirim}</p>
                <p className="mt-0.5 text-[13px] text-[#585D4B]">{itemAktif.infoMasuk}</p>
              </div>
            </div>

            {itemAktif.jenis === "voice" ? (
              <div>
                {/* Pemutar voice note simulasi */}
                <div
                  className={[
                    "flex items-center gap-3 rounded-xl bg-white p-3",
                    sedangPutarSuara ? "gelombang-aktif" : "",
                  ].join(" ")}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (sedangPutarSuara) {
                        if (timerRef.current) clearTimeout(timerRef.current);
                        setSedangPutarSuara(false);
                      } else {
                        mulaiSimulasiSuara();
                      }
                    }}
                    aria-label={sedangPutarSuara ? "Jeda simulasi voice note" : "Putar simulasi voice note"}
                    className="landing-tombol flex size-11 shrink-0 items-center justify-center rounded-full bg-[#4F5A3A] text-white hover:bg-[#3E472E]"
                  >
                    {sedangPutarSuara ? (
                      <Pause className="size-4" aria-hidden="true" strokeWidth={2.2} />
                    ) : (
                      <Play className="size-4 translate-x-0.5" aria-hidden="true" strokeWidth={2.2} />
                    )}
                  </button>

                  <div aria-hidden="true" className="flex h-8 flex-1 items-center gap-[3px]">
                    {(itemAktif.barGelombang ?? []).map((tinggi, idx) => (
                      <span
                        key={idx}
                        className="landing-gelombang-bar flex-1 rounded-full bg-[#89986D]"
                        style={{
                          height: `${tinggi}%`,
                          opacity: idx < 11 ? 1 : 0.48,
                          ["--bar-delay" as string]: `${(idx % 6) * 75}ms`,
                        }}
                      />
                    ))}
                  </div>

                  <span className="text-[13px] font-medium text-[#585D4B]">{itemAktif.durasiSuara}</span>
                </div>

                <p className="mt-3.5 text-[13px] font-medium text-[#585D4B]">Teks hasil dengar</p>

                <div
                  key={putarUlangKey}
                  className="mt-2 rounded-xl bg-white p-4 text-[16px] leading-[1.78] text-[#252A1C] italic sm:p-5"
                >
                  {renderSegmenKata(itemAktif.transkrip ?? [], !kurangiGerak)}
                </div>
              </div>
            ) : null}

            {itemAktif.jenis === "foto" ? (
              <div className="rounded-xl bg-white p-4 sm:p-5">
                <p className="mb-2.5 text-[12px] font-semibold text-[#585D4B]">Catatan di kertas nota</p>
                <div className="rounded-xl bg-[#FBF8EC] px-4 py-3.5 shadow-[inset_0_0_0_1px_#ECE6D0]">
                  <ul className="space-y-2 border-l-2 border-[#C5D89D] pl-3 text-[15px] leading-relaxed text-[#252A1C] italic">
                    {(itemAktif.barisNota ?? []).map((baris, idx) => (
                      <li key={idx} className="border-b border-dashed border-[#ECE6D0] pb-1.5 last:border-b-0 last:pb-0">
                        {baris.stabilo ? (
                          <mark
                            className="landing-stabilo-kata anim-stabilo"
                            style={{ ["--delay" as string]: `${180 + idx * 100}ms` }}
                          >
                            {baris.teks}
                          </mark>
                        ) : (
                          <span>{baris.teks}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}

            {itemAktif.jenis === "chat" ? (
              <div className="space-y-2.5">
                {(itemAktif.pesanChat ?? []).map((pesan, idx) => (
                  <div key={idx} className="rounded-xl bg-white p-3.5 text-[15px] leading-[1.6] text-[#252A1C]">
                    <p>{renderSegmenKata(pesan.segmen, false)}</p>
                    <p className="mt-1 text-right text-[12px] text-[#585D4B]">{pesan.jam}</p>
                  </div>
                ))}
              </div>
            ) : null}

            <p className="mt-3 text-[13px] leading-relaxed text-[#585D4B]">{itemAktif.catatanBawah}</p>
          </div>

          {/* Tengah: penghubung */}
          <PenghubungBaca mode="contoh" tema="terang" />

          {/* Kanan: kartu pesanan interaktif */}
          <KartuPesanan kartu={itemAktif.kartu} modeAnimasi="contoh" kunciAnimasi={itemAktif.id} />
        </div>
      </div>
    </section>
  );
}
