import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { buatKlienMeta, type KlienWa } from "@/lib/wa";
import { penanganWhatsApp } from "./penangan-whatsapp";
import { pilahPesan } from "./pemilah";

const { kueri, kirimTeks, buatTautanMasuk, putuskanDraf, klien } = vi.hoisted(() => ({
  kueri: { draf: { findOne: vi.fn() }, pesanan: { findOne: vi.fn() } },
  kirimTeks: vi.fn(), buatTautanMasuk: vi.fn(), putuskanDraf: vi.fn(),
  klien: { sekarang: null as unknown },
}));

vi.mock("@/lib/db", () => ({ kueriAkun: () => kueri }));
vi.mock("./setujui", () => ({ putuskanDraf }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienWa: () => klien.sekarang,
}));

const NOMOR = "628000000000";
const TAUTAN = "https://contoh.invalid/masuk?t=abc";
const DRAF = "20000000-0000-4000-8000-000000000000";
const PESANAN = "30000000-0000-4000-8000-000000000000";
// 16.26 dan 10.05 WIB.
const DITOLAK = new Date("2026-12-05T09:26:00Z");
const DISETUJUI = new Date("2026-12-05T03:05:00Z");

const baris = <T extends object>(data: T) => ({ get: () => ({ ...data }), getDataValue: (k: keyof T) => data[k] });
const drafDitolak = baris({ status: "ditolak", orderId: null, disetujuiPada: null, ditolakPada: DITOLAK, updatedAt: DITOLAK });
const drafDisetujui = baris({ status: "disetujui", orderId: PESANAN, disetujuiPada: DISETUJUI, ditolakPada: null, updatedAt: DISETUJUI });
const drafDigantikan = baris({ status: "digantikan", orderId: null, disetujuiPada: null, ditolakPada: null, updatedAt: DITOLAK });

const TEKS_DITOLAK = "*TIDAK DIPROSES · Sudah ditolak*\nDraf ini sudah ditolak pukul 16.26. Tidak ada yang disimpan.\n\n_Teruskan ulang chat-nya bila ingin mencatat lagi._";
const tersimpan = (nama: string) =>
  `*SUDAH TERSIMPAN · ${nama === "ini" ? "Pesanan" : `Pesanan ${nama}`}*\nDisimpan pukul 10.05. Tidak ada yang berubah.\n\nUntuk mengubah atau membatalkan, buka: ${TAUTAN}`;
const TEKS_UBAH_TERSIMPAN = `*SUDAH TERSIMPAN · Pesanan*\nPesanan sudah tersimpan, jadi kartu ini tidak bisa mengubahnya.\n\nUbah lewat tautan ini: ${TAUTAN}`;
const TIDAK_BERLAKU = "*TIDAK DIPROSES · Kartu lama*\nKartu ini sudah tidak berlaku.\n\n_Ketuk tombol pada kartu terbaru._";

let urut = 0;
const pesanBaru = (tipe: "tombol" | "teks", isi: string): KelompokPesan => ({
  accountId: "akun-a",
  nomorWa: NOMOR,
  drafAktif: null,
  pesan: [{
    id: `p${++urut}`, eventId: `e${urut}`, waMessageId: `w${urut}`, tipe, isi,
    mediaUrl: null, diterimaPada: new Date(), percobaan: 1, draftId: tipe === "teks" ? DRAF : null,
  }],
});

async function jalankan(kelompok: KelompokPesan) {
  const rute = pilahPesan(kelompok.pesan[0], null, new Date());
  if (rute.jenis !== "aksi_draf") throw new Error(`rute tak terduga: ${rute.jenis}`);
  await penanganWhatsApp.aksi_draf!(kelompok, rute);
}

// Klien tiruan untuk dua penyedia: Kirimdev (kunci diteruskan) dan Meta asli dengan fetch tiruan.
const fetchMeta = vi.fn();
const penyedia = {
  kirimdev: () => ({ kirimTeks }) as unknown as KlienWa,
  meta: () => buatKlienMeta({ token: "uji", phoneNumberId: "123", fetch: fetchMeta }),
};
function balasanTerkirim(nama: keyof typeof penyedia): { ke: string; teks: string }[] {
  if (nama === "kirimdev") return kirimTeks.mock.calls.map(([ke, teks]) => ({ ke, teks }));
  return fetchMeta.mock.calls.map(([, init]) => {
    const badan = JSON.parse(String((init as RequestInit).body));
    return { ke: badan.to, teks: badan.text.body };
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  kirimTeks.mockResolvedValue({ ok: true, wamid: null });
  fetchMeta.mockImplementation(async () => new Response(JSON.stringify({ messages: [{ id: "wamid.uji" }] })));
  buatTautanMasuk.mockResolvedValue(TAUTAN);
  kueri.pesanan.findOne.mockResolvedValue(baris({ namaTampil: "Bu Uji" }));
});

type Baris = [string, "tombol" | "teks", string, unknown, unknown, string];
const TABEL: Baris[] = [
  ["tombol tolak, draf ditolak oleh pesan lain", "tombol", `tolak:${DRAF}`, { status: "ditolak", balas: false }, drafDitolak, TEKS_DITOLAK],
  ["tombol setujui, draf ditolak", "tombol", `setujui:${DRAF}`, { status: "sudah_diputus" }, drafDitolak, TEKS_DITOLAK],
  ["tombol ubah, draf ditolak", "tombol", `ubah:${DRAF}`, null, drafDitolak, TEKS_DITOLAK],
  ["teks ya, draf ditolak", "teks", "ya", { status: "sudah_diputus" }, drafDitolak, TEKS_DITOLAK],
  ["teks tolak, draf ditolak", "teks", "tolak", { status: "ditolak", balas: false }, drafDitolak, TEKS_DITOLAK],
  ["tombol setujui, draf disetujui", "tombol", `setujui:${DRAF}`, { status: "disetujui", orderId: PESANAN, balas: false }, drafDisetujui, tersimpan("Bu Uji")],
  ["tombol tolak, draf disetujui", "tombol", `tolak:${DRAF}`, { status: "sudah_diputus" }, drafDisetujui, tersimpan("Bu Uji")],
  ["teks setujui, draf disetujui", "teks", "setujui", { status: "disetujui", orderId: PESANAN, balas: false }, drafDisetujui, tersimpan("Bu Uji")],
  ["tombol ubah, draf disetujui", "tombol", `ubah:${DRAF}`, null, drafDisetujui, TEKS_UBAH_TERSIMPAN],
  ["tombol setujui, draf tidak ada", "tombol", `setujui:${DRAF}`, { status: "tidak_ada" }, null, TIDAK_BERLAKU],
  ["tombol ubah, draf tidak ada atau milik akun lain", "tombol", `ubah:${DRAF}`, null, null, TIDAK_BERLAKU],
  ["tombol tolak, draf digantikan", "tombol", `tolak:${DRAF}`, { status: "sudah_diputus" }, drafDigantikan, TIDAK_BERLAKU],
  ["tombol setujui, id draf rusak", "tombol", "setujui:bukan-uuid", null, null, TIDAK_BERLAKU],
];

describe.each(["kirimdev", "meta"] as const)("kartu yang sudah diputus selalu dibalas (%s)", (nama) => {
  beforeEach(() => {
    klien.sekarang = penyedia[nama]();
  });

  it.each(TABEL)("%s", async (_judul, tipe, isi, hasil, draf, harapan) => {
    putuskanDraf.mockResolvedValue(hasil);
    kueri.draf.findOne.mockResolvedValue(draf);
    await jalankan(pesanBaru(tipe, isi));
    expect(balasanTerkirim(nama)).toEqual([{ ke: NOMOR, teks: harapan }]);
  });

  it.each([`tolak:${DRAF}`, `ubah:${DRAF}`])("%s pada kartu tersimpan menaut ke /pesanan/<id>", async (isi) => {
    putuskanDraf.mockResolvedValue({ status: "sudah_diputus" });
    kueri.draf.findOne.mockResolvedValue(drafDisetujui);
    await jalankan(pesanBaru("tombol", isi));
    expect(buatTautanMasuk).toHaveBeenCalledExactlyOnceWith("akun-a", { tujuan: `/pesanan/${PESANAN}` });
  });

  it("nama 'Tanpa nama' menjadi 'Pesanan ini'", async () => {
    putuskanDraf.mockResolvedValue({ status: "sudah_diputus" });
    kueri.draf.findOne.mockResolvedValue(drafDisetujui);
    kueri.pesanan.findOne.mockResolvedValue(baris({ namaTampil: "Tanpa nama" }));
    await jalankan(pesanBaru("tombol", `tolak:${DRAF}`));
    expect(balasanTerkirim(nama)).toEqual([{ ke: NOMOR, teks: tersimpan("ini") }]);
  });
});

describe("idempoten per pesan", () => {
  it("Meta: pesan yang sama diproses dua kali hanya dibalas sekali", async () => {
    klien.sekarang = penyedia.meta();
    putuskanDraf.mockResolvedValue({ status: "ditolak", balas: false });
    kueri.draf.findOne.mockResolvedValue(drafDitolak);
    const kelompok = pesanBaru("tombol", `tolak:${DRAF}`);
    await jalankan(kelompok);
    await jalankan(kelompok);
    expect(balasanTerkirim("meta")).toEqual([{ ke: NOMOR, teks: TEKS_DITOLAK }]);
  });

  it("Kirimdev: pesan yang sama memakai kunci yang sama; dua ketukan memakai dua kunci", async () => {
    klien.sekarang = penyedia.kirimdev();
    putuskanDraf.mockResolvedValue({ status: "ditolak", balas: false });
    kueri.draf.findOne.mockResolvedValue(drafDitolak);
    const pertama = pesanBaru("tombol", `tolak:${DRAF}`);
    const kedua = pesanBaru("tombol", `tolak:${DRAF}`);
    await jalankan(pertama);
    await jalankan(pertama);
    await jalankan(kedua);
    const kunci = kirimTeks.mock.calls.map(([, , k]) => k);
    expect(kunci).toEqual([`tolak:${pertama.pesan[0].id}`, `tolak:${pertama.pesan[0].id}`, `tolak:${kedua.pesan[0].id}`]);
  });
});
