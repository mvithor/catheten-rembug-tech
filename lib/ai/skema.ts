// Skema keluaran untuk Gemini, diturunkan dari kontrak zod K2.
import { z } from "zod";
import { EkstraksiV1Schema } from "@/lib/kontrak";

// Gemini hanya mendukung sebagian JSON Schema: "const" diganti "enum", sisanya dibuang.
// Bentuk persisnya tetap ditegakkan zod setelah jawaban diterima.
const batasBawaan = (kunci: string, v: unknown) =>
  (kunci === "minimum" || kunci === "maximum") && Math.abs(v as number) === Number.MAX_SAFE_INTEGER;

function sederhanakan(nilai: unknown): unknown {
  if (Array.isArray(nilai)) return nilai.map(sederhanakan);
  if (typeof nilai !== "object" || nilai === null) return nilai;
  return Object.fromEntries(
    Object.entries(nilai)
      .filter(([kunci, v]) => kunci !== "$schema" && kunci !== "pattern" && !batasBawaan(kunci, v))
      .map(([kunci, v]) => (kunci === "const" ? ["enum", [v]] : [kunci, sederhanakan(v)])),
  );
}

export const SKEMA_KELUARAN = sederhanakan(z.toJSONSchema(EkstraksiV1Schema));
