export interface KoordinatPenghubungHero {
  tinggi: number;
  ySimpul: number;
  yTujuan: number[];
}

export interface KontrolPenghubungHero {
  indeksFrasaAktif: number;
  sedangPudar: boolean;
  kurangiGerak: boolean;
  koordinat: KoordinatPenghubungHero;
}

interface PenghubungBacaProps {
  mode: "hero" | "contoh";
  tema: "gelap" | "terang";
  heroKontrol?: KontrolPenghubungHero;
}

const TITIK_Y_TUJUAN = [44, 92, 140, 188, 236, 284];
const TITIK_Y_ASAL = 164;

export const KOORDINAT_DEFAULT_HERO: KoordinatPenghubungHero = {
  tinggi: 429,
  ySimpul: 215,
  yTujuan: [116, 168, 214, 260, 306, 352],
};

const WARNA_RUJUKAN_SIMPUL = "#808C67";

export function PenghubungBaca({ mode, tema, heroKontrol }: PenghubungBacaProps) {
  const gelap = tema === "gelap";
  const warnaGaris = gelap ? "#9CAB84" : "#7D8D63";
  const kelasGaris = mode === "hero" ? "hero-garis-anim" : "anim-garis";

  if (mode === "hero" && heroKontrol) {
    const { indeksFrasaAktif, sedangPudar, kurangiGerak, koordinat } = heroKontrol;
    const tinggiSvg = Math.max(320, Math.round(koordinat.tinggi));
    const adaFrasaAktif = !kurangiGerak && indeksFrasaAktif >= 0 && !sedangPudar;
    const { ySimpul, yTujuan } = koordinat;

    return (
      <>
        {/* Desktop: satu simpul bulat berongga di tengah kanan gelembung menyebar ke enam baris kartu */}
        <div
          aria-hidden="true"
          className="relative hidden w-[124px] shrink-0 flex-col items-center self-stretch select-none lg:flex"
        >
          <span className="relative z-10 mt-3 rounded-full border border-[#89986D]/55 bg-[#252A1C] px-3 py-1 text-[12px] font-semibold tracking-[0.01em] whitespace-nowrap text-[#C5D89D]">
            dibaca CATHETEN
          </span>

          <svg
            width={124}
            height={tinggiSvg}
            viewBox={`0 0 124 ${tinggiSvg}`}
            className="pointer-events-none absolute inset-0 h-full w-[124px] overflow-visible"
            fill="none"
          >
            {yTujuan.map((yBaris, idx) => {
              const terbuka = kurangiGerak || idx <= indeksFrasaAktif;
              const tampil = terbuka && !sedangPudar;
              const d = `M 14 ${ySimpul} C 68 ${ySimpul}, 56 ${yBaris}, 110 ${yBaris}`;

              return (
                <g
                  key={idx}
                  className={sedangPudar ? "hero-jalur-kelompok hero-jalur-pudar" : "hero-jalur-kelompok"}
                  style={{ opacity: tampil ? 1 : 0 }}
                >
                  <path
                    d={d}
                    pathLength={1}
                    stroke={WARNA_RUJUKAN_SIMPUL}
                    strokeWidth={2.75}
                    strokeLinecap="round"
                    strokeDasharray={1}
                    strokeDashoffset={terbuka ? 0 : 1}
                    className={terbuka ? "hero-jalur-svg" : "hero-jalur-reset"}
                  />
                  <circle
                    cx={110}
                    cy={yBaris}
                    r={5}
                    fill={WARNA_RUJUKAN_SIMPUL}
                    className={
                      sedangPudar
                        ? "hero-jalur-titik hero-jalur-pudar"
                        : terbuka
                          ? "hero-jalur-titik hero-jalur-titik-tampil"
                          : "hero-jalur-titik hero-jalur-reset"
                    }
                    style={{ opacity: tampil ? 1 : 0 }}
                  />
                </g>
              );
            })}
            <circle
              cx={14}
              cy={ySimpul}
              r={7}
              fill="#252A1C"
              stroke={WARNA_RUJUKAN_SIMPUL}
              strokeWidth={3}
              className="hero-simpul-asal"
            />
          </svg>
        </div>

        {/* Seluler dan tablet: penghubung vertikal ringkas */}
        <div aria-hidden="true" className="flex flex-col items-center py-2.5 select-none lg:hidden">
          <svg width={12} height={24} viewBox="0 0 12 24" className="h-6 w-3 shrink-0" fill="none">
            <path
              d="M 6 0 L 6 24"
              stroke={adaFrasaAktif ? "#C5D89D" : WARNA_RUJUKAN_SIMPUL}
              strokeWidth={2.5}
              className="transition-colors duration-300"
            />
          </svg>
          <span
            className={[
              "my-1 rounded-full border bg-[#252A1C] px-3.5 py-1 text-[12px] font-semibold text-[#C5D89D] transition-colors duration-300",
              adaFrasaAktif ? "border-[#C5D89D]" : "border-[#89986D]/50",
            ].join(" ")}
          >
            dibaca CATHETEN
          </span>
          <svg width={12} height={24} viewBox="0 0 12 24" className="h-6 w-3 shrink-0" fill="none">
            <path
              d="M 6 0 L 6 24"
              stroke={adaFrasaAktif ? "#C5D89D" : WARNA_RUJUKAN_SIMPUL}
              strokeWidth={2.5}
              className="transition-colors duration-300"
            />
          </svg>
        </div>
      </>
    );
  }

  return (
    <>
      {/* Desktop: garis bercabang horizontal menuju enam baris kartu */}
      <div
        aria-hidden="true"
        className="relative hidden shrink-0 lg:flex flex-col items-center justify-center self-stretch min-w-[128px] select-none"
      >
        <span
          className={[
            "relative z-10 mb-3 rounded-full border px-3 py-1 text-[12px] font-semibold tracking-[0.01em] whitespace-nowrap",
            gelap
              ? "border-[#89986D]/55 bg-[#252A1C] text-[#C5D89D]"
              : "border-[#89986D]/55 bg-[#FBF8EC] text-[#434838]",
          ].join(" ")}
        >
          dibaca CATHETEN
        </span>

        <svg
          width={120}
          height={328}
          viewBox="0 0 120 328"
          className="h-[328px] w-[120px] shrink-0 overflow-visible"
          fill="none"
        >
          {TITIK_Y_TUJUAN.map((yAkhir, idx) => {
            const d = `M 8 ${TITIK_Y_ASAL} C 56 ${TITIK_Y_ASAL}, 62 ${yAkhir}, 112 ${yAkhir}`;
            return (
              <g key={yAkhir}>
                <path
                  d={d}
                  stroke={warnaGaris}
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  className={kelasGaris}
                  style={{
                    ["--panjang-garis" as string]: "180px",
                    ["--delay" as string]: `${(mode === "hero" ? 320 : 80) + idx * 55}ms`,
                  }}
                />
                <circle cx={112} cy={yAkhir} r={3.5} fill={warnaGaris} />
              </g>
            );
          })}
          <circle
            cx={8}
            cy={TITIK_Y_ASAL}
            r={4.5}
            fill={gelap ? "#252A1C" : "#FBF8EC"}
            stroke={warnaGaris}
            strokeWidth={2}
          />
        </svg>
      </div>

      {/* Seluler dan tablet: penghubung vertikal ringkas */}
      <div aria-hidden="true" className="flex flex-col items-center py-2.5 lg:hidden select-none">
        <svg width={12} height={28} viewBox="0 0 12 28" className="h-7 w-3 shrink-0" fill="none">
          <path
            d="M 6 0 L 6 28"
            stroke={warnaGaris}
            strokeWidth={1.75}
            className={kelasGaris}
            style={{
              ["--panjang-garis" as string]: "36px",
              ["--delay" as string]: mode === "hero" ? "320ms" : "80ms",
            }}
          />
        </svg>
        <span
          className={[
            "my-1 rounded-full border px-3.5 py-1 text-[12px] font-semibold",
            gelap
              ? "border-[#89986D]/50 bg-[#252A1C] text-[#C5D89D]"
              : "border-[#89986D]/50 bg-[#FBF8EC] text-[#434838]",
          ].join(" ")}
        >
          dibaca CATHETEN
        </span>
        <svg width={12} height={28} viewBox="0 0 12 28" className="h-7 w-3 shrink-0" fill="none">
          <path
            d="M 6 0 L 6 28"
            stroke={warnaGaris}
            strokeWidth={1.75}
            className={kelasGaris}
            style={{
              ["--panjang-garis" as string]: "36px",
              ["--delay" as string]: mode === "hero" ? "460ms" : "160ms",
            }}
          />
        </svg>
      </div>
    </>
  );
}
