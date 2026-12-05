import { cn } from "cn";

export const BATAS_KUTIPAN = 40;

/** Kutipan bukti yang siap ditampilkan: spasi dirapikan, maksimal 40 karakter termasuk "…". Null bila kosong. */
export function ringkasBukti(bukti: string | null | undefined, batas = BATAS_KUTIPAN): string | null {
  const teks = bukti?.replace(/\s+/g, " ").trim();
  if (!teks) return null;
  const huruf = [...teks];
  return huruf.length <= batas ? teks : huruf.slice(0, batas - 1).join("").trimEnd() + "…";
}

/** Satu baris "dari: “…”" di bawah isian kartu Perlu dicek, menunjukkan kata pesan asli yang dipakai AI. */
export function KutipanIsian({ bukti, className }: { bukti: string | null | undefined; className?: string }) {
  const kutipan = ringkasBukti(bukti);
  if (!kutipan) return null;
  return (
    <p className={cn("min-w-0 text-caption text-muted-foreground wrap-anywhere", className)}>
      dari: <mark className="rounded-sm bg-pucuk-300 px-0.5 text-foreground">“{kutipan}”</mark>
    </p>
  );
}
