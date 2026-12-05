"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DATA_HERO_BU_RATNA } from "./data-contoh";
import { KartuPesanan } from "./kartu-pesanan";
import {
  KOORDINAT_DEFAULT_HERO,
  PenghubungBaca,
  type KoordinatPenghubungHero,
} from "./penghubung-baca";
import { buatRencanaKetikHero, useAnimasiHero } from "./use-muncul";

const RENCANA_HERO = buatRencanaKetikHero(DATA_HERO_BU_RATNA.segmen);
const PESAN_LENGKAP_HERO = DATA_HERO_BU_RATNA.segmen.map((s) => s.teks).join("");

export function PanggungHero() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const chatCardRef = useRef<HTMLDivElement | null>(null);
  const barisRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [koordinat, setKoordinat] = useState<KoordinatPenghubungHero>(KOORDINAT_DEFAULT_HERO);

  const { keadaan, kurangiGerak } = useAnimasiHero(stageRef, RENCANA_HERO);

  const daftarRefBaris = useCallback((el: HTMLDivElement | null, indeks: number) => {
    if (indeks >= 0) {
      barisRefs.current[indeks] = el;
    }
  }, []);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return;

    function ukurKoordinat() {
      const chatEl = chatCardRef.current;
      if (!stageEl || !chatEl) return;
      const stageRect = stageEl.getBoundingClientRect();
      if (stageRect.height <= 0) return;

      const chatRect = chatEl.getBoundingClientRect();
      const ySimpulBaru = Math.round(chatRect.top + chatRect.height / 2 - stageRect.top);

      const jumlah = DATA_HERO_BU_RATNA.kartu.baris.length;
      const yTujuanBaru: number[] = [];

      for (let i = 0; i < jumlah; i += 1) {
        const barisEl = barisRefs.current[i];
        if (!barisEl) return;
        const barisRect = barisEl.getBoundingClientRect();
        yTujuanBaru.push(Math.round(barisRect.top + barisRect.height / 2 - stageRect.top));
      }

      const tinggiBaru = Math.round(stageRect.height);
      setKoordinat((lama) => {
        const sama =
          Math.abs(lama.tinggi - tinggiBaru) <= 1 &&
          Math.abs(lama.ySimpul - ySimpulBaru) <= 1 &&
          lama.yTujuan.length === yTujuanBaru.length &&
          lama.yTujuan.every((y, idx) => Math.abs(y - yTujuanBaru[idx]) <= 1);
        return sama ? lama : { tinggi: tinggiBaru, ySimpul: ySimpulBaru, yTujuan: yTujuanBaru };
      });
    }

    ukurKoordinat();

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => ukurKoordinat());
      observer.observe(stageEl);
    }

    let batal = false;
    document.fonts?.ready.then(() => {
      if (!batal) ukurKoordinat();
    });

    return () => {
      batal = true;
      observer?.disconnect();
    };
  }, []);

  const jumlahKetik = kurangiGerak ? RENCANA_HERO.totalKarakter : keadaan.jumlahKetik;
  const sedangPudar = !kurangiGerak && keadaan.sedangPudar;

  return (
    <div ref={stageRef} className="mt-10 lg:mt-12">
      {/* Teks lengkap untuk pembaca layar sejak awal tanpa terganggu ketikan berulang */}
      <div className="sr-only">
        <p>
          Contoh pesan WhatsApp dari {DATA_HERO_BU_RATNA.nama} ({DATA_HERO_BU_RATNA.info}): {PESAN_LENGKAP_HERO}
        </p>
        <p>
          Hasil baca kartu pesanan: {DATA_HERO_BU_RATNA.kartu.judul}, status {DATA_HERO_BU_RATNA.kartu.badgeDicek}.
        </p>
        <dl>
          {DATA_HERO_BU_RATNA.kartu.baris.map((item) => (
            <div key={item.kunci}>
              <dt>{item.label}</dt>
              <dd>
                {item.nilai}
                {item.perluDicek ? ` (${item.perluDicek})` : ""}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Lapisan visual animasi */}
      <div
        aria-hidden="true"
        data-panggung-hero
        className="grid items-center gap-0 lg:grid-cols-[1fr_auto_1.06fr]"
      >
        {/* Kiri: gelembung chat WhatsApp Bu Ratna */}
        <div ref={chatCardRef} className="rounded-2xl bg-[#EFE8CD] p-4 text-[#252A1C] sm:p-5">
          <div className="mb-3.5 flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#5E6B47] text-[13px] font-bold text-white">
              {DATA_HERO_BU_RATNA.inisial}
            </span>
            <div>
              <p className="text-[15px] leading-tight font-bold text-[#252A1C]">{DATA_HERO_BU_RATNA.nama}</p>
              <p className="mt-0.5 text-[13px] text-[#585D4B]">{DATA_HERO_BU_RATNA.info}</p>
            </div>
          </div>

          <div className="grid rounded-xl bg-white p-4 text-[16px] leading-[1.78] text-[#252A1C] sm:p-5">
            {/* Lapisan pemesan ruang dan tampilan diam untuk prefers-reduced-motion */}
            <p className="hero-pesan-statis pointer-events-none col-start-1 row-start-1 select-none">
              {RENCANA_HERO.potongan.map((pot) => {
                if (!pot.stabilo) {
                  return <span key={pot.indeks}>{pot.teks}</span>;
                }
                return (
                  <mark key={pot.indeks} className="landing-stabilo-kata">
                    {pot.teks}
                  </mark>
                );
              })}
            </p>

            {/* Lapisan mengetik huruf demi huruf */}
            <p
              className={[
                "hero-pesan-gerak col-start-1 row-start-1 transition-opacity ease-out",
                sedangPudar ? "opacity-0 duration-[600ms]" : "opacity-100 duration-200",
              ].join(" ")}
            >
              {RENCANA_HERO.potongan.map((pot) => {
                if (jumlahKetik <= pot.mulai) {
                  return null;
                }
                const panjangTampil = Math.min(pot.teks.length, jumlahKetik - pot.mulai);
                const teksTampil = pot.teks.slice(0, panjangTampil);

                if (!pot.stabilo) {
                  return <span key={pot.indeks}>{teksTampil}</span>;
                }

                const stabiloAktif = !sedangPudar && pot.indeksFrasa <= keadaan.indeksFrasaAktif;
                return (
                  <mark
                    key={pot.indeks}
                    className={[
                      "hero-stabilo-frasa",
                      stabiloAktif ? "hero-stabilo-nyala" : "",
                    ].join(" ")}
                  >
                    {teksTampil}
                  </mark>
                );
              })}
              {!kurangiGerak && !sedangPudar ? <span className="hero-kursor" /> : null}
            </p>
          </div>
        </div>

        {/* Tengah: penghubung tergambar satu per satu */}
        <PenghubungBaca
          mode="hero"
          tema="gelap"
          heroKontrol={{
            indeksFrasaAktif: keadaan.indeksFrasaAktif,
            sedangPudar,
            kurangiGerak,
            koordinat,
          }}
        />

        {/* Kanan: kartu pesanan */}
        <KartuPesanan
          kartu={DATA_HERO_BU_RATNA.kartu}
          modeAnimasi="hero"
          heroKontrol={{
            jumlahBarisTerisi: keadaan.jumlahBarisTerisi,
            siapSetujui: keadaan.siapSetujui,
            sedangPudar,
            kurangiGerak,
            daftarRefBaris,
          }}
        />
      </div>
    </div>
  );
}
