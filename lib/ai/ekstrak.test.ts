import { afterEach, describe, expect, it, vi } from "vitest";
import { MENU, SEKARANG, ekstraksi, item } from "@/lib/periksa/contoh";
import { EkstraksiV1Schema } from "@/lib/kontrak";
import { ekstrak } from "./ekstrak";
import type { KlienGemini } from "./gemini";
import type { KonteksAI } from "./prompt";

const sdk = vi.hoisted(() => ({ opsi: [] as unknown[], generateContent: vi.fn() }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: sdk.generateContent };
    constructor(opsi: unknown) {
      sdk.opsi.push(opsi);
    }
  },
}));

const konteks: KonteksAI = { sekarang: SEKARANG, menu: MENU, pesananAktif: [] };
const masukan = { teks: "Snack box 6, Nanda" };
const sah = ekstraksi({ item: [item({ menu: "Snack Box", jumlah: 6, bukti: "Snack box 6" })] });
const balasan = (data: unknown) => ({
  text: typeof data === "string" ? data : JSON.stringify(data),
  usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 20, thoughtsTokenCount: 5 },
});

function klienTiruan(...urutan: (object | Error)[]) {
  const generateContent = vi.fn<KlienGemini["models"]["generateContent"]>();
  for (const u of urutan) {
    if (u instanceof Error) generateContent.mockRejectedValueOnce(u);
    else generateContent.mockResolvedValueOnce(u);
  }
  return { klien: { models: { generateContent } }, generateContent };
}

afterEach(() => {
  vi.unstubAllEnvs();
  sdk.opsi.length = 0;
  sdk.generateContent.mockReset();
});

describe("ekstrak", () => {
  it("mengembalikan data yang lolos zod beserta catatan panggilan", async () => {
    const { klien, generateContent } = klienTiruan(balasan(sah));
    const hasil = await ekstrak(masukan, konteks, { klien, model: "model-uji" });

    expect(hasil).toMatchObject({
      berhasil: true,
      model: "model-uji",
      tokenMasuk: 100,
      tokenKeluar: 25,
      percobaan: 1,
      galat: null,
    });
    expect(EkstraksiV1Schema.parse(hasil.data)).toEqual(sah);
    expect(hasil.latensiMs).toBeGreaterThanOrEqual(0);

    const [permintaan] = generateContent.mock.calls[0];
    expect(permintaan.model).toBe("model-uji");
    expect(permintaan.config).toMatchObject({ responseMimeType: "application/json", temperature: 0.1 });
    expect(permintaan.config?.abortSignal).toBeInstanceOf(AbortSignal);
    expect(permintaan.config?.tools).toBeUndefined();
    const skema = JSON.stringify(permintaan.config?.responseJsonSchema);
    expect(skema).toContain('"menjawab_draf"');
    expect(skema).not.toMatch(/"(const|pattern|\$schema)"/);
  });

  it("mengulang sekali bila keluaran tidak sesuai skema, token dijumlahkan", async () => {
    const { klien, generateContent } = klienTiruan(balasan({ versi: "1" }), balasan(sah));
    const hasil = await ekstrak(masukan, konteks, { klien, model: "m" });
    expect(hasil).toMatchObject({ berhasil: true, percobaan: 2, tokenMasuk: 200, tokenKeluar: 50 });
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("gagal setelah dua percobaan tanpa melempar dan tanpa isi pesan di galat", async () => {
    const rahasia = "Bu Rahasia 0000";
    const { klien, generateContent } = klienTiruan(
      balasan(`bukan json ${rahasia}`),
      balasan({ ...sah, intent: rahasia }),
    );
    const hasil = await ekstrak({ teks: rahasia }, konteks, { klien, model: "m" });
    expect(hasil).toMatchObject({ berhasil: false, data: null, percobaan: 2 });
    expect(hasil.galat).toBe("skema_tidak_sesuai: intent");
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it("galat API hanya menyebut kodenya", async () => {
    const galat = Object.assign(new Error("isi pesan: Bu Rahasia"), { status: 429 });
    const { klien } = klienTiruan(galat, galat);
    const hasil = await ekstrak(masukan, konteks, { klien, model: "m" });
    expect(hasil).toMatchObject({ berhasil: false, galat: "api_429", tokenMasuk: null, tokenKeluar: null });
  });

  it("memutus panggilan yang melewati batas waktu", async () => {
    const generateContent: KlienGemini["models"]["generateContent"] = () => new Promise(() => {});
    const hasil = await ekstrak(masukan, konteks, {
      klien: { models: { generateContent } },
      model: "m",
      batasWaktuMs: 20,
    });
    expect(hasil).toMatchObject({ berhasil: false, galat: "batas_waktu", percobaan: 2 });
  });

  it("menolak masukan kosong dan jenis berkas lain tanpa memanggil model", async () => {
    const { klien, generateContent } = klienTiruan();
    const kosong = await ekstrak({ teks: "  " }, konteks, { klien, model: "m" });
    const pdf = await ekstrak(
      { berkas: [{ data: new Uint8Array([1]), mimeType: "application/pdf" }] },
      konteks,
      { klien, model: "m" },
    );
    expect(kosong).toMatchObject({ berhasil: false, galat: "masukan_kosong", percobaan: 0 });
    expect(pdf).toMatchObject({ berhasil: false, galat: "jenis_berkas_tidak_didukung", percobaan: 0 });
    expect(generateContent).not.toHaveBeenCalled();
  });

  it("memaksa menjawab_draf false bila tidak ada draf aktif", async () => {
    const { klien } = klienTiruan(balasan({ ...sah, menjawab_draf: true }));
    const hasil = await ekstrak(masukan, konteks, { klien, model: "m" });
    expect(hasil.data?.menjawab_draf).toBe(false);
  });

  it("membaca model dan kunci dari lingkungan", async () => {
    vi.stubEnv("GEMINI_API_KEY", "kunci-tiruan");
    vi.stubEnv("GEMINI_MODEL", "model-env");
    sdk.generateContent.mockResolvedValue(balasan(sah));
    const hasil = await ekstrak(masukan, konteks);
    expect(hasil).toMatchObject({ berhasil: true, model: "model-env" });
    expect(sdk.opsi).toEqual([{ apiKey: "kunci-tiruan", httpOptions: { retryOptions: { attempts: 1 } } }]);
  });

  it("gagal tanpa melempar bila lingkungan belum diisi", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GEMINI_MODEL", "");
    const hasil = await ekstrak(masukan, konteks);
    expect(hasil).toMatchObject({ berhasil: false, galat: "konfigurasi_kurang", percobaan: 0 });
    expect(sdk.opsi).toEqual([]);
  });
});
