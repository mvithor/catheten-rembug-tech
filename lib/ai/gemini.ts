// Satu panggilan ke Gemini lewat klien resmi. Tanpa alat, tanpa ulang otomatis SDK.
import { GoogleGenAI, type GenerateContentParameters, type Part } from "@google/genai";
import { SKEMA_KELUARAN } from "./skema";

/** Bagian klien @google/genai yang dipakai, supaya uji bisa memberi tiruan. */
export type KlienGemini = {
  models: {
    generateContent(permintaan: GenerateContentParameters): Promise<{
      text?: string;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        thoughtsTokenCount?: number;
      };
    }>;
  };
};

// Ulang diatur `ekstrak`, jadi SDK cukup satu percobaan.
export const buatKlien = (apiKey: string): KlienGemini =>
  new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } });

export async function panggilGemini(
  klien: KlienGemini,
  { model, instruksi, bagian, batasWaktuMs, skema = SKEMA_KELUARAN }: {
    model: string; instruksi: string; bagian: Part[]; batasWaktuMs: number;
    /** Skema JSON keluaran; bawaan formulir ekstraksi. */
    skema?: unknown;
  },
) {
  const sinyal = AbortSignal.timeout(batasWaktuMs);
  const habis = new Promise<never>((_, tolak) => {
    sinyal.addEventListener("abort", () => tolak(sinyal.reason), { once: true });
  });
  return Promise.race([
    klien.models.generateContent({
      model,
      contents: [{ role: "user", parts: bagian }],
      config: {
        systemInstruction: instruksi,
        responseMimeType: "application/json",
        responseJsonSchema: skema,
        temperature: 0.1,
        abortSignal: sinyal,
      },
    }),
    habis,
  ]);
}
