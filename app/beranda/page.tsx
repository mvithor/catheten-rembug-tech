import type { Metadata } from "next";
import "@/components/landing/landing.css";
import { BagianAjakan } from "@/components/landing/bagian-ajakan";
import { BagianCaraKerja } from "@/components/landing/bagian-cara-kerja";
import { BagianContoh } from "@/components/landing/bagian-contoh";
import { BagianHero } from "@/components/landing/bagian-hero";
import { BagianKeamanan } from "@/components/landing/bagian-keamanan";
import { BagianRekap } from "@/components/landing/bagian-rekap";
import { BagianTanyaJawab } from "@/components/landing/bagian-tanya-jawab";
import { BilahAtas } from "@/components/landing/bilah-atas";
import { KakiHalaman } from "@/components/landing/kaki-halaman";
import { buatTautanCtaLanding } from "@/components/landing/tautan-wa";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CATHETEN: Catat Pesanan Katering dari WhatsApp",
  description:
    "Teruskan chat, voice note, atau foto nota ke WhatsApp CATHETEN. AI membaca, program memeriksa, Anda memutuskan.",
};

export default function BerandaPage() {
  const cta = buatTautanCtaLanding(process.env.CATHETEN_WA_NUMBER);

  return (
    <div className="landing-root">
      <BilahAtas cta={cta} />
      <main>
        <BagianHero cta={cta} />
        <BagianContoh />
        <BagianCaraKerja />
        <BagianRekap />
        <BagianKeamanan />
        <BagianAjakan cta={cta} />
        <BagianTanyaJawab />
      </main>
      <KakiHalaman cta={cta} />
    </div>
  );
}
