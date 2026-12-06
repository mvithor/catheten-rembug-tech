import { afterEach, describe, expect, it, vi } from "vitest";
import type { KelompokPesan, PesanDiklaim } from "@/lib/layanan/pesan-masuk";
import { sapuPesanMasuk } from "./penyapu";

const { ambilKlaim, simpanHasil, denganKunci, tandai, tandaiSuara, tandaiAmbigu } = vi.hoisted(() => ({
  tandai: vi.fn(),
  tandaiSuara: vi.fn(),
  tandaiAmbigu: vi.fn(),
  ambilKlaim: vi.fn(),
  simpanHasil: vi.fn(),
  denganKunci: vi.fn(),
}));

vi.mock("@/lib/layanan/pesan-masuk", () => ({
  MAKS_PERCOBAAN_PESAN: 3,
  klaimPesanMasuk: ambilKlaim,
  simpanHasilSapuan: simpanHasil,
  denganKunciPenyapu: denganKunci,
  tandaiPutusanDitunda: tandai,
  putusanSudahDitunda: ({ mediaUrl }: { mediaUrl: string | null }) => mediaUrl === "putusan-ditunda",
  tandaiSuaraDitunda: tandaiSuara,
  tandaiAksiAmbigu: tandaiAmbigu,
  aksiSudahAmbigu: ({ mediaUrl }: { mediaUrl: string | null }) => Number(mediaUrl?.match(/^putusan-ambigu:(\d+)$/)?.[1]) || null,
}));

const sekarang = new Date("2026-12-05T04:00:00Z");
const pesan = (id: string, isi: string): PesanDiklaim => ({
  id, isi, tipe: "teks", eventId: `event-${id}`, waMessageId: `wamid.${id}`,
  mediaUrl: null, diterimaPada: sekarang, percobaan: 1,
});
const kelompok = (accountId: string, ...daftar: PesanDiklaim[]): KelompokPesan => ({
  accountId, drafAktif: null, nomorWa: "628000000000", pesan: daftar,
});

describe("sapuPesanMasuk", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("tidak mengklaim bila sapuan lain memiliki kunci", async () => {
    await sapuPesanMasuk({});
    expect(denganKunci).toHaveBeenCalledTimes(1);
    expect(ambilKlaim).not.toHaveBeenCalled();
    expect(simpanHasil).not.toHaveBeenCalled();
  });

  it("mengelompokkan pesan per akun dan menyimpan semua hasil dalam satu panggilan", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    ambilKlaim.mockResolvedValue([
      kelompok("akun-a", pesan("1", "pesanan"), pesan("2", "hari ini"), pesan("3", "alamat")),
      kelompok("akun-b", pesan("4", "pesanan"), pesan("5", "rekap")),
    ]);
    const drafBaru = vi.fn().mockResolvedValue(undefined);
    const hariIni = vi.fn().mockRejectedValue(new Error("isi-pesan-privat"));

    await sapuPesanMasuk({ draf_baru: drafBaru, hari_ini: hariIni });

    expect(drafBaru.mock.calls.map(([konteks]) => [konteks.accountId, konteks.pesan.map(({ id }: PesanDiklaim) => id)]))
      .toEqual([["akun-a", ["1"]], ["akun-a", ["3"]], ["akun-b", ["4"]]]);
    expect(hariIni).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ accountId: "akun-a", pesan: [pesan("2", "hari ini")] }),
      { jenis: "hari_ini" },
    );
    expect(simpanHasil).toHaveBeenCalledExactlyOnceWith([
      { accountId: "akun-a", id: "1", percobaan: 1, hasil: "selesai" },
      { accountId: "akun-a", id: "2", percobaan: 1, hasil: "galat" },
      { accountId: "akun-a", id: "3", percobaan: 1, hasil: "selesai" },
      { accountId: "akun-b", id: "4", percobaan: 1, hasil: "selesai" },
      { accountId: "akun-b", id: "5", percobaan: 1, hasil: "tunda" },
    ]);
    expect(ambilKlaim).toHaveBeenCalledTimes(1);
  });

  it("S2 menjaga urutan koreksi, ya, lalu koreksi; ya sesudah pesan baru tidak diikat ke draf lama", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    ambilKlaim.mockResolvedValue([{ ...kelompok("akun-a", pesan("1", "revisi 25"), pesan("2", "ya"), pesan("3", "jadi 30")),
      drafAktif: { id: "draf-sama", dibuatPada: sekarang, pertanyaan: [] },
    }]);
    const urutan: string[] = [];
    const koreksi = async (satu: KelompokPesan) => { urutan.push(satu.pesan.map((p) => p.id).join(",")); };
    vi.useFakeTimers({ now: sekarang });
    try {
      await sapuPesanMasuk({ jawaban_draf: koreksi, putusan_ditunda: koreksi, aksi_draf: async () => { urutan.push("aksi"); } });
    } finally {
      vi.useRealTimers();
    }
    expect(urutan).toEqual(["1", "2", "3"]);
  });

  it("B8 pesanan baru lalu ya atau tolak tidak memutuskan draf lama; ya di depan tetap diproses", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    const drafAktif = { id: "draf-lama", dibuatPada: sekarang, pertanyaan: [] };
    ambilKlaim.mockResolvedValue([
      { ...kelompok("akun-a", pesan("1", "Pak Darto pesan 30"), pesan("2", "ya"), pesan("3", "tolak")), drafAktif },
      { ...kelompok("akun-b", pesan("4", "ya"), pesan("5", "Bu Ani pesan 10")), drafAktif },
      { ...kelompok("akun-c", pesan("6", "hari ini"), pesan("7", "ya")), drafAktif },
    ]);
    const aksi = vi.fn();
    const tunda = vi.fn();
    vi.useFakeTimers({ now: sekarang });
    try {
      await sapuPesanMasuk({ jawaban_draf: vi.fn(), hari_ini: vi.fn(), aksi_draf: aksi, putusan_ditunda: tunda });
    } finally {
      vi.useRealTimers();
    }
    const id = (fn: typeof aksi) => fn.mock.calls.map(([k]) => k.pesan[0].id);
    expect(id(aksi)).toEqual(["4", "7"]);
    expect(id(tunda)).toEqual(["2", "3"]);
  });

  it("B8 ya yang ditunda ditandai sebelum balasan; percobaan ulang tetap tidak memutuskan", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    const drafAktif = { id: "draf-lama", dibuatPada: sekarang, pertanyaan: [] };
    const urutan: string[] = [];
    tandai.mockImplementation(async (_akun, id) => { urutan.push(`tandai:${id}`); });
    const aksi = vi.fn();
    const tunda = vi.fn().mockImplementation(async () => { urutan.push("balas"); throw new Error("kirim gagal"); });
    ambilKlaim.mockResolvedValueOnce([{ ...kelompok("akun-a", pesan("1", "Pak Darto pesan 30"), pesan("2", "ya")), drafAktif }])
      .mockResolvedValueOnce([{ ...kelompok("akun-a", { ...pesan("2", "ya"), mediaUrl: "putusan-ditunda", percobaan: 2 }), drafAktif }]);
    const penangan = { jawaban_draf: vi.fn(), draf_baru: vi.fn(), aksi_draf: aksi, putusan_ditunda: tunda };
    vi.useFakeTimers({ now: sekarang });
    try {
      await sapuPesanMasuk(penangan);
      await sapuPesanMasuk(penangan);
    } finally {
      vi.useRealTimers();
    }
    expect(urutan).toEqual(["tandai:2", "balas", "balas"]);
    expect(tandai).toHaveBeenCalledExactlyOnceWith("akun-a", ["2"]);
    expect(aksi).not.toHaveBeenCalled();
  });

  it("S2 hanya mencoba balasan cadangan pada percobaan terakhir, termasuk jalur galat non-AI", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    ambilKlaim.mockResolvedValue([kelompok("akun-a", { ...pesan("1", "hari ini"), percobaan: 2 },
      { ...pesan("2", "hari ini"), percobaan: 3 }, { ...pesan("3", "web"), percobaan: 3 })]);
    const gagal = new Error("gagal layanan tiruan");
    const cadangan = vi.fn().mockResolvedValue(undefined);
    await sapuPesanMasuk({ hari_ini: vi.fn().mockRejectedValue(gagal), tautan_masuk: vi.fn().mockResolvedValue(undefined), gagal_terakhir: cadangan });
    expect(cadangan).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ nomorWa: "628000000000",
      pesan: [expect.objectContaining({ id: "2", percobaan: 3 })] }), gagal);
    expect(simpanHasil.mock.calls[0][0].map(({ hasil }: { hasil: string }) => hasil)).toEqual(["galat", "galat", "selesai"]);
  });

  it("draf aktif per nomor: A menjawab drafnya, B membuat draf baru dan teks ya dari B tidak menyetujui draf A", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    const drafA = { id: "draf-a", pertanyaan: ["Jam berapa?"], dibuatPada: new Date(sekarang.getTime() - 60_000) };
    ambilKlaim.mockResolvedValue([
      { accountId: "akun-a", nomorWa: "628000000001", drafAktif: drafA, pesan: [pesan("1", "jam 10")] },
      { accountId: "akun-a", nomorWa: "628000000002", drafAktif: null,
        pesan: [pesan("2", "Mbak Ayu snack box 20 besok"), pesan("3", "ya")] },
    ]);
    const jawaban = vi.fn().mockResolvedValue(undefined);
    const drafBaru = vi.fn().mockResolvedValue(undefined);
    const aksi = vi.fn().mockResolvedValue(undefined);

    vi.useFakeTimers({ now: sekarang });
    try {
      await sapuPesanMasuk({ jawaban_draf: jawaban, draf_baru: drafBaru, aksi_draf: aksi });
    } finally {
      vi.useRealTimers();
    }

    expect(jawaban).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ nomorWa: "628000000001", pesan: [pesan("1", "jam 10")] }),
      { jenis: "jawaban_draf", draftId: "draf-a" },
    );
    expect(drafBaru).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ nomorWa: "628000000002", pesan: [pesan("2", "Mbak Ayu snack box 20 besok"), pesan("3", "ya")] }),
      { jenis: "draf_baru" },
    );
    expect(aksi).not.toHaveBeenCalled();
  });

  it("dua kartu menunggu: ya dijawab ambigu tanpa memutus, ditandai bersama jumlahnya, dan stabil pada percobaan ulang", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    const drafAktif = { id: "draf-baru", dibuatPada: sekarang, pertanyaan: [], jumlahMenunggu: 2 };
    ambilKlaim
      .mockResolvedValueOnce([{ ...kelompok("akun-a", pesan("1", "ya")), drafAktif }])
      .mockResolvedValueOnce([{ ...kelompok("akun-a", { ...pesan("1", "ya"), mediaUrl: "putusan-ambigu:2", percobaan: 2 }),
        drafAktif: { ...drafAktif, jumlahMenunggu: 1 } }]);
    const aksi = vi.fn();
    const ambigu = vi.fn().mockRejectedValueOnce(new Error("kirim gagal")).mockResolvedValue(undefined);
    vi.useFakeTimers({ now: sekarang });
    try {
      await sapuPesanMasuk({ aksi_draf: aksi, aksi_ambigu: ambigu });
      await sapuPesanMasuk({ aksi_draf: aksi, aksi_ambigu: ambigu });
    } finally {
      vi.useRealTimers();
    }
    expect(aksi).not.toHaveBeenCalled();
    expect(ambigu.mock.calls.map(([, rute]) => rute)).toEqual([{ jenis: "aksi_ambigu", jumlah: 2 }, { jenis: "aksi_ambigu", jumlah: 2 }]);
    expect(tandaiAmbigu).toHaveBeenCalledExactlyOnceWith("akun-a", ["1"], 2);
  });

  it("satu kartu menunggu atau pesan tertaut draf (percobaan ulang putusan): ya tetap memutus", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    const drafAktif = { id: "draf-a", dibuatPada: sekarang, pertanyaan: [], jumlahMenunggu: 1 };
    ambilKlaim.mockResolvedValue([
      { ...kelompok("akun-a", pesan("1", "ya")), drafAktif },
      { ...kelompok("akun-b", { ...pesan("2", "ya"), draftId: "draf-b" }), drafAktif: { ...drafAktif, jumlahMenunggu: 3 } },
    ]);
    const aksi = vi.fn();
    const ambigu = vi.fn();
    vi.useFakeTimers({ now: sekarang });
    try {
      await sapuPesanMasuk({ aksi_draf: aksi, aksi_ambigu: ambigu });
    } finally {
      vi.useRealTimers();
    }
    expect(aksi.mock.calls.map(([, rute]) => rute)).toEqual([
      { jenis: "aksi_draf", aksi: "setujui", draftId: "draf-a" },
      { jenis: "aksi_draf", aksi: "setujui", draftId: "draf-b" },
    ]);
    expect(ambigu).not.toHaveBeenCalled();
  });

  it("suara sesudah pesan baru dalam satu batch ditandai ditunda sebelum diproses; suara di depan tidak", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    const drafAktif = { id: "draf-lama", dibuatPada: sekarang, pertanyaan: [], jumlahMenunggu: 1 };
    const suara = (id: string) => ({ ...pesan(id, ""), tipe: "suara" as const, isi: null, mediaUrl: "meta-media:m1" });
    ambilKlaim.mockResolvedValue([
      { ...kelompok("akun-a", pesan("1", "Pak Darto pesan 30"), suara("2")), drafAktif },
      { ...kelompok("akun-b", suara("3"), pesan("4", "Bu Ani pesan 10")), drafAktif },
    ]);
    const jawaban = vi.fn();
    vi.useFakeTimers({ now: sekarang });
    try {
      await sapuPesanMasuk({ jawaban_draf: jawaban });
    } finally {
      vi.useRealTimers();
    }
    expect(tandaiSuara).toHaveBeenCalledExactlyOnceWith("akun-a", ["2"]);
    const mediaUrl = (akun: string, id: string) => jawaban.mock.calls
      .map(([k]) => k).filter((k) => k.accountId === akun).flatMap((k) => k.pesan).find((p: PesanDiklaim) => p.id === id)?.mediaUrl;
    expect(mediaUrl("akun-a", "2")).toBe("~ditunda~meta-media:m1");
    expect(mediaUrl("akun-b", "3")).toBe("meta-media:m1");
  });

  it("pesan terusan \"Ya\" dari pelanggan bukan putusan: diproses seperti pesan biasa", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    const drafAktif = { id: "draf-a", dibuatPada: sekarang, pertanyaan: [], jumlahMenunggu: 1 };
    ambilKlaim.mockResolvedValue([{ ...kelompok("akun-a", { ...pesan("1", "Ya"), mediaUrl: "~diteruskan~" }), drafAktif }]);
    const aksi = vi.fn();
    const jawaban = vi.fn();
    vi.useFakeTimers({ now: sekarang });
    try {
      await sapuPesanMasuk({ aksi_draf: aksi, jawaban_draf: jawaban });
    } finally {
      vi.useRealTimers();
    }
    expect(aksi).not.toHaveBeenCalled();
    expect(jawaban).toHaveBeenCalledOnce();
  });

  describe("pagar pesan yang tiba sebelum kartu", () => {
    const tiba = (dtk: number) => new Date(sekarang.getTime() + dtk * 1000);
    async function sapuSatu(isi: PesanDiklaim, dibuatPada: Date, diperbaruiPada?: Date) {
      denganKunci.mockImplementation((jalan) => jalan());
      const drafAktif = { id: "draf-a", dibuatPada, ...(diperbaruiPada ? { diperbaruiPada } : {}), pertanyaan: [], jumlahMenunggu: 1 };
      ambilKlaim.mockResolvedValue([{ ...kelompok("akun-a", isi), drafAktif }]);
      const aksi = vi.fn();
      const ditunda = vi.fn();
      const jawaban = vi.fn();
      vi.useFakeTimers({ now: tiba(30) });
      try {
        await sapuPesanMasuk({ aksi_draf: aksi, putusan_ditunda: ditunda, jawaban_draf: jawaban });
      } finally {
        vi.useRealTimers();
      }
      return { aksi, ditunda, jawaban };
    }

    it("kartu dibuat setelah \"ya\" disimpan: ditunda, tidak memutus", async () => {
      const { aksi, ditunda } = await sapuSatu({ ...pesan("1", "ya"), disimpanPada: tiba(0) }, tiba(5));
      expect(aksi).not.toHaveBeenCalled();
      expect(ditunda).toHaveBeenCalledTimes(1);
      expect(tandai).toHaveBeenCalledExactlyOnceWith("akun-a", ["1"]);
    });

    it("\"ya\" disimpan setelah kartu dibuat: diputus seperti biasa", async () => {
      const { aksi, ditunda } = await sapuSatu({ ...pesan("1", "ya"), disimpanPada: tiba(10) }, tiba(5));
      expect(ditunda).not.toHaveBeenCalled();
      expect(aksi.mock.calls.map(([, rute]) => rute)).toEqual([{ jenis: "aksi_draf", aksi: "setujui", draftId: "draf-a" }]);
    });

    it("cap waktu Meta (diterima_pada) yang mundur tidak memengaruhi: yang dipakai waktu tulis server", async () => {
      const { aksi, ditunda } = await sapuSatu({ ...pesan("1", "ya"), diterimaPada: tiba(-60), disimpanPada: tiba(10) }, tiba(5));
      expect(ditunda).not.toHaveBeenCalled();
      expect(aksi).toHaveBeenCalledTimes(1);
    });

    it("suara yang disimpan sebelum kartu ditandai ditunda; sesudah kartu tidak", async () => {
      const suara = (id: string, dtk: number): PesanDiklaim => ({ ...pesan(id, ""), tipe: "suara", mediaUrl: "media-1", disimpanPada: tiba(dtk) });
      const sebelum = await sapuSatu(suara("1", 0), tiba(5));
      expect(tandaiSuara).toHaveBeenCalledExactlyOnceWith("akun-a", ["1"]);
      expect(sebelum.jawaban).toHaveBeenCalledTimes(1);
      vi.resetAllMocks();
      const sesudah = await sapuSatu(suara("2", 10), tiba(5));
      expect(tandaiSuara).not.toHaveBeenCalled();
      expect(sesudah.jawaban).toHaveBeenCalledTimes(1);
    });

    it("1a: batal dimulai sebelum AI (created_at mundur), \"ya\" masuk saat AI membaca: ditunda sampai kartu tercatat terkirim", async () => {
      const { aksi, ditunda } = await sapuSatu({ ...pesan("1", "ya"), disimpanPada: tiba(2) }, tiba(0), tiba(5));
      expect(aksi).not.toHaveBeenCalled();
      expect(ditunda).toHaveBeenCalledTimes(1);
    });

    it("1b: \"ya\" saat AI membaca koreksi atas kartu lama: ditunda karena kartu v2 terkirim sesudahnya", async () => {
      const { aksi, ditunda } = await sapuSatu({ ...pesan("1", "ya"), disimpanPada: tiba(-30) }, tiba(-120), tiba(-25));
      expect(aksi).not.toHaveBeenCalled();
      expect(ditunda).toHaveBeenCalledTimes(1);
    });

    it("1c: kartu gagal lalu dikirim ulang; \"ya\" 100 ms setelah draf disimpan tetap ditunda", async () => {
      const { aksi, ditunda } = await sapuSatu({ ...pesan("1", "ya"), disimpanPada: new Date(tiba(0).getTime() + 100) }, tiba(0), tiba(12));
      expect(aksi).not.toHaveBeenCalled();
      expect(ditunda).toHaveBeenCalledTimes(1);
    });

    it("\"ya\" sah setelah kartu versi terkini terkirim tetap memutus (tidak ditunda selamanya)", async () => {
      const { aksi, ditunda } = await sapuSatu({ ...pesan("1", "ya"), disimpanPada: tiba(13) }, tiba(0), tiba(12));
      expect(ditunda).not.toHaveBeenCalled();
      expect(aksi.mock.calls.map(([, rute]) => rute)).toEqual([{ jenis: "aksi_draf", aksi: "setujui", draftId: "draf-a" }]);
    });
  });
});
