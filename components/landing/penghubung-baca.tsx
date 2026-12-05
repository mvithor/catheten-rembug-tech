interface PenghubungBacaProps {
  mode: "hero" | "contoh";
  tema: "gelap" | "terang";
}

const TITIK_Y_TUJUAN = [44, 92, 140, 188, 236, 284];
const TITIK_Y_ASAL = 164;

export function PenghubungBaca({ mode, tema }: PenghubungBacaProps) {
  const gelap = tema === "gelap";
  const warnaGaris = gelap ? "#9CAB84" : "#7D8D63";
  const kelasGaris = mode === "hero" ? "hero-garis-anim" : "anim-garis";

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
