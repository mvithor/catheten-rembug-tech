import { mkdtemp, rm, writeFile, mkdir, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { KlienGemini } from "@/lib/ai";
import { ekstraksi, item, kirim } from "@/lib/periksa/contoh";
import { bacaMaks, jalankanEval } from "./jalankan";

function klien() {
  const generateContent = vi.fn<KlienGemini["models"]["generateContent"]>();
  return { generateContent, opsi: { model: "uji", klien: { models: { generateContent } } } };
}

let folderData: string | undefined;
async function siapkanFolderData() {
  folderData = await mkdtemp(join(tmpdir(), "catheten-eval-"));
  await copyFile(new URL("../docs/data/menu.json", import.meta.url), join(folderData, "menu.json"));
  return folderData;
}

afterEach(async () => {
  if (folderData) await rm(folderData, { recursive: true });
  folderData = undefined;
});

describe("evaluasi ekstraksi", () => {
  it("menilai hasil pemeriksaan program dan menjaga jawaban acuan terpisah dari masukan model", async () => {
    const { generateContent, opsi } = klien();
    generateContent.mockResolvedValueOnce({
      text: JSON.stringify(ekstraksi({
        item: [item({ menu: "pkt a", jumlah: 12, bukti: "Paket A 12 box" })],
        pelanggan: { nama: "Dita", bukti: "Dita" },
        kirim: kirim({ tanggal: "2026-12-06", jam: "08:00", cara: "diambil", bukti: "Minggu, 6 Desember" }),
      })),
      usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 8, thoughtsTokenCount: 2 },
    });
    const hasil = await jalankanEval({ ...opsi, maks: 1 });
    expect(hasil.jumlahDinilai).toBe(1);
    expect(hasil.akurasi.every(({ benar, dinilai, persen }) => benar === 1 && dinilai === 1 && persen === 100)).toBe(true);
    expect(hasil.total).toMatchObject({ tokenMasuk: 50, tokenKeluar: 10, latensiMs: expect.any(Number) });
    expect(generateContent).toHaveBeenCalledTimes(1);
    const muatan = JSON.stringify(generateContent.mock.calls[0][0]);
    expect(muatan).toContain("2026-12-04, jam 00:00 WIB");
    expect(muatan).toContain("Atas nama Dita.");
    expect(JSON.stringify(generateContent.mock.calls[0][0].contents)).not.toContain("Bakpia Keju");
    expect(muatan).not.toContain("pertanyaan_wajib");
    expect(muatan).not.toContain("DP 200rb tak transfer sore iki");
  });

  it("memakai konteks pesanan lama tanpa membocorkan jawaban dan menghitung selisih terpisah dari jumlah", async () => {
    const { generateContent, opsi } = klien();
    generateContent.mockImplementation(async (permintaan) => {
      const ubah = JSON.stringify(permintaan.contents).includes("Tolong tambah 5 Paket A");
      return {
        text: JSON.stringify(ubah ? ekstraksi({
          intent: "ubah", pelanggan: { nama: "Dita", bukti: "Dita" },
          item: [item({ menu: "Paket A", jumlah: 5, bukti: "tambah 5 Paket A" })],
        }) : ekstraksi({ intent: "bukan_pesanan" })),
      };
    });
    const hasil = await jalankanEval({ ...opsi, maks: 4 });
    expect(hasil.rincian.find(({ id }) => id === 5)?.cocok).toMatchObject({
      intent: true, menu: true, jumlah: false, bertanya: false,
    });
    const muatan = JSON.stringify(generateContent.mock.calls[3][0].contents);
    expect(muatan).toContain("Paket A 12");
    expect(muatan).toContain("2026-12-06");
    expect(muatan).not.toContain("Jumlah baru menjadi 17");
  });

  it("melewati media yang belum ada dan menghitung kegagalan ekstraksi sebagai salah", async () => {
    const { generateContent, opsi } = klien();
    generateContent.mockResolvedValue({
      text: "gagal",
      usageMetadata: { promptTokenCount: 6, candidatesTokenCount: 1 },
    });
    const folder = await siapkanFolderData();
    await copyFile(new URL("../docs/data/contoh-uji.jsonl", import.meta.url), join(folder, "contoh-uji.jsonl"));
    const hasil = await jalankanEval({ ...opsi, folderData: folder });
    expect(hasil).toMatchObject({ jumlahDinilai: 15, jumlahGagal: 15 });
    expect(hasil.dilewatiTanpaBerkas).toHaveLength(15);
    expect(hasil.akurasi.find(({ kolom }) => kolom === "intent")).toEqual({
      kolom: "intent", benar: 0, dinilai: 15, persen: 0,
    });
    expect(hasil.total).toMatchObject({ tokenMasuk: 180, tokenKeluar: 30 });
    expect(generateContent).toHaveBeenCalledTimes(30);
  });

  it("mengirim rekaman yang tersedia dengan menu usaha terkait dan tanpa transkrip acuan", async () => {
    const { generateContent, opsi } = klien();
    const folder = await siapkanFolderData();
    await mkdir(join(folder, "media"));
    await writeFile(join(folder, "media/uji-23.ogg"), "audio-uji");
    await writeFile(join(folder, "contoh-uji.jsonl"), JSON.stringify({
      id: 23, jenis_masukan: "suara", isi: "Transkrip acuan bakpia keju", tanggal_terima: "2026-12-04",
      pesanan_ada: null, pertanyaan_wajib: null, jawaban: {
        intent: "pesanan_baru", item: [],
        kirim: { tanggal: null, jam: null, cara: null },
        bayar: { status: null, nominal: null },
      },
    }));
    generateContent.mockResolvedValue({ text: JSON.stringify(ekstraksi({ intent: "bukan_pesanan" })) });
    const hasil = await jalankanEval({ ...opsi, folderData: folder });
    expect(hasil).toMatchObject({ jumlahDinilai: 1, dilewatiTanpaBerkas: [] });
    const muatan = JSON.stringify(generateContent.mock.calls[0][0].contents);
    expect(muatan).toContain("audio/ogg");
    expect(muatan).toContain("Bakpia Keju");
    expect(muatan).not.toContain("Paket A");
    expect(muatan).not.toContain("Transkrip acuan");
  });

  it("membaca --maks sebagai batas positif", () => {
    expect(bacaMaks([])).toBeUndefined();
    expect(bacaMaks(["--maks", "3"])).toBe(3);
    expect(() => bacaMaks(["--maks", "0"])).toThrow();
    expect(() => bacaMaks(["--maks", "2.5"])).toThrow();
    expect(() => bacaMaks(["--max", "2"])).toThrow();
  });
});
