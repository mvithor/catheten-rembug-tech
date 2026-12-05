import { Plus } from "lucide-react";
import { ITEM_TANYA_JAWAB } from "./data-contoh";

export function BagianTanyaJawab() {
  return (
    <section id="tanya-jawab" className="bg-[#FBF8EC] py-16 md:py-24">
      <div className="mx-auto grid max-w-[1160px] gap-8 px-5 md:px-8 lg:grid-cols-[0.85fr_1.35fr] lg:gap-14">
        {/* Kiri: judul tanya jawab */}
        <div>
          <h2 className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.14] font-bold tracking-[-0.025em] text-[#252A1C]">
            Tanya jawab
          </h2>
          <p className="mt-3 max-w-[300px] text-[15px] leading-[1.6] text-[#434838]">
            Pertanyaan lain bisa langsung dikirim ke WhatsApp CATHETEN.
          </p>
        </div>

        {/* Kanan: akordeon native */}
        <div className="border-t border-[#ECE6D0]">
          {ITEM_TANYA_JAWAB.map((item) => (
            <details
              key={item.id}
              open={item.terbukaAwal}
              className="landing-faq-item border-b border-[#ECE6D0]"
            >
              <summary className="landing-faq-summary flex min-h-14 items-center justify-between gap-4 py-4 text-left text-[17px] leading-snug font-bold text-[#252A1C]">
                <span>{item.tanya}</span>
                <span
                  aria-hidden="true"
                  className="landing-faq-ikon flex size-9 shrink-0 items-center justify-center rounded-full bg-[#EFE8CD] text-[#252A1C]"
                >
                  <Plus className="size-4" strokeWidth={2} />
                </span>
              </summary>
              <p className="pb-5 pr-12 text-[15px] leading-[1.65] text-[#434838]">{item.jawab}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
