import { createHash } from "node:crypto";
import { Op } from "sequelize";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const token = { create: vi.fn(), findOne: vi.fn(), update: vi.fn() };
const model = { LoginToken: { findOne: vi.fn() }, Account: { findOne: vi.fn() } };
const kueriAkun = vi.fn(() => ({ token }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ model }), kueriAkun }));

const { akunDariTautan, buatTautanMasuk, cobaKodeDemo, masukDenganKodeDemo, pemilikTautan, tujuanMasuk } = await import("./masuk");

const sekarang = new Date("2026-12-05T10:00:00+07:00");
const hex = (teks: string) => createHash("sha256").update(teks).digest("hex");
const baris = (nilai: string) => ({ getDataValue: () => nilai });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_URL", "https://contoh.example");
  vi.stubEnv("DEMO_ACCESS_CODE", "kode-uji");
});
afterEach(() => vi.unstubAllEnvs());

describe("tautan masuk dengan kunci (percobaan ulang)", () => {
  const tujuan = "/pesanan/30000000-0000-4000-8000-000000000000";

  beforeEach(() => vi.stubEnv("SESSION_SECRET", "rahasia-uji"));

  it("kunci yang sama menghasilkan tautan yang sama dan tidak menambah baris selama masih berlaku", async () => {
    token.findOne.mockResolvedValueOnce(null);
    const pertama = await buatTautanMasuk("akun-a", { tujuan, kunci: "setujui:p1", sekarang });
    token.findOne.mockResolvedValueOnce({ getDataValue: () => new Date(sekarang.getTime() + 30 * 60_000) });
    const ulang = await buatTautanMasuk("akun-a", { tujuan, kunci: "setujui:p1", sekarang: new Date(sekarang.getTime() + 5_000) });
    expect(ulang).toBe(pertama);
    expect(token.create).toHaveBeenCalledExactlyOnceWith({
      tokenHash: hex(`${new URL(pertama).searchParams.get("t")}\n${tujuan}`),
      berlakuSampai: new Date(sekarang.getTime() + 30 * 60_000),
    });
    expect(token.update).toHaveBeenCalledOnce();
  });

  it("kunci, akun, atau tujuan berbeda menghasilkan token berbeda; token bukan hash polos dari kunci", async () => {
    token.findOne.mockResolvedValue(null);
    const ambil = async (akun: string, kunci: string, ke = tujuan) =>
      new URL(await buatTautanMasuk(akun, { tujuan: ke, kunci, sekarang })).searchParams.get("t");
    const token1 = await ambil("akun-a", "setujui:p1");
    expect(new Set([token1, await ambil("akun-a", "setujui:p2"), await ambil("akun-b", "setujui:p1"),
      await ambil("akun-a", "setujui:p1", "/pesanan")]).size).toBe(4);
    expect(token1).not.toContain("setujui");
  });

  it("baris kedaluwarsa diperpanjang pada percobaan ulang; token tanpa kunci tetap acak", async () => {
    token.findOne.mockResolvedValue({ getDataValue: () => new Date(sekarang.getTime() - 1) });
    await buatTautanMasuk("akun-a", { tujuan, kunci: "setujui:p1", sekarang });
    expect(token.update).toHaveBeenCalledExactlyOnceWith(
      { berlakuSampai: new Date(sekarang.getTime() + 30 * 60_000) }, { where: { tokenHash: expect.any(String) } },
    );
    expect(token.create).not.toHaveBeenCalled();
    const a = await buatTautanMasuk("akun-a", { tujuan, sekarang });
    const b = await buatTautanMasuk("akun-a", { tujuan, sekarang });
    expect(a).not.toBe(b);
    expect(token.findOne).toHaveBeenCalledTimes(1);
  });

  it("tanpa SESSION_SECRET token berkunci ditolak, bukan ditebak", async () => {
    vi.stubEnv("SESSION_SECRET", "");
    await expect(buatTautanMasuk("akun-a", { tujuan, kunci: "k", sekarang })).rejects.toThrow("SESSION_SECRET");
  });
});

describe("tautan masuk", () => {
  it("menyimpan hanya hash, berlaku 30 menit, dan menaut ke /masuk", async () => {
    const tautan = new URL(await buatTautanMasuk("akun-a", { sekarang }));
    const mentah = tautan.searchParams.get("t")!;
    expect(`${tautan.origin}${tautan.pathname}`).toBe("https://contoh.example/masuk");
    expect(tautan.searchParams.has("ke")).toBe(false);
    expect(kueriAkun).toHaveBeenCalledExactlyOnceWith("akun-a");
    expect(token.create).toHaveBeenCalledExactlyOnceWith({
      tokenHash: hex(mentah),
      berlakuSampai: new Date(sekarang.getTime() + 30 * 60_000),
    });
    expect(JSON.stringify(token.create.mock.calls)).not.toContain(mentah);
  });

  it("mencari lewat hash dan hanya token yang belum habis", async () => {
    model.LoginToken.findOne.mockResolvedValueOnce(baris("akun-a")).mockResolvedValueOnce(null);
    expect(await akunDariTautan("abc", "/", sekarang)).toBe("akun-a");
    expect(model.LoginToken.findOne.mock.calls[0][0].where).toEqual({
      tokenHash: hex("abc"), berlakuSampai: { [Op.gt]: sekarang },
    });
    expect(await akunDariTautan("abc", "/", sekarang)).toBeNull();
  });

  it("tujuan ikut di URL dan di hash, sehingga tujuan yang diganti tidak cocok", async () => {
    const tujuan = "/pesanan/30000000-0000-4000-8000-000000000000";
    const tautan = new URL(await buatTautanMasuk("akun-a", { tujuan, sekarang }));
    const mentah = tautan.searchParams.get("t")!;
    expect(tautan.searchParams.get("ke")).toBe(tujuan);
    const { tokenHash } = token.create.mock.calls[0][0];
    expect(tokenHash).toBe(hex(`${mentah}\n${tujuan}`));
    expect(tokenHash).not.toBe(hex(mentah));

    model.LoginToken.findOne.mockResolvedValue(null);
    await akunDariTautan(mentah, tujuan, sekarang);
    await akunDariTautan(mentah, "/cek", sekarang);
    const dicari = model.LoginToken.findOne.mock.calls.map(([q]) => q.where.tokenHash);
    expect(dicari).toEqual([tokenHash, hex(`${mentah}\n/cek`)]);
  });

  it("akunDariTautan menormalkan tujuan sendiri", async () => {
    const id = "30000000-0000-4000-8000-000000000000";
    model.LoginToken.findOne.mockResolvedValue(null);
    await akunDariTautan("abc", `/PESANAN/${id}`, sekarang);
    await akunDariTautan("abc", "https://jahat.example/", sekarang);
    const dicari = model.LoginToken.findOne.mock.calls.map(([q]) => q.where.tokenHash);
    expect(dicari).toEqual([hex(`abc\n/pesanan/${id}`), hex("abc")]);
  });

  it("pemilikTautan mencari lewat hash bertujuan tanpa batas waktu", async () => {
    model.LoginToken.findOne.mockResolvedValueOnce(baris("akun-a")).mockResolvedValueOnce(null);
    expect(await pemilikTautan("abc", "/cek")).toBe("akun-a");
    expect(model.LoginToken.findOne.mock.calls[0][0].where).toEqual({ tokenHash: hex("abc\n/cek") });
    expect(await pemilikTautan("abc", "//jahat.example")).toBeNull();
    expect(model.LoginToken.findOne.mock.calls[1][0].where).toEqual({ tokenHash: hex("abc") });
  });

  it("tujuan di luar daftar diabaikan dan tautan memakai /", async () => {
    const tautan = new URL(await buatTautanMasuk("akun-a", { tujuan: "https://jahat.example/", sekarang }));
    expect(tautan.searchParams.has("ke")).toBe(false);
    expect(token.create.mock.calls[0][0].tokenHash).toBe(hex(tautan.searchParams.get("t")!));
  });
});

describe("daftar tujuan masuk", () => {
  const id = "30000000-0000-4000-8000-00000000abcd";
  it("menerima jalur internal yang dikenal", () => {
    for (const jalur of ["/", "/cek", `/cek/${id}`, "/pesanan", `/pesanan/${id}`, "/penjualan", "/pelanggan", "/menu"]) expect(tujuanMasuk(jalur), jalur).toBe(jalur);
    expect(tujuanMasuk(`/PESANAN/${id.toUpperCase()}`)).toBe(`/pesanan/${id}`);
  });

  it("menolak tujuan jahat atau tak dikenal", () => {
    for (const jahat of [
      null, undefined, "", "//jahat.example", "https://jahat.example/pesanan", "/\\jahat.example",
      "/pesanan/../menu", "/pesanan/bukan-uuid", `/pesanan/${id}/x`, `/pesanan/${id}?x=1`, "/pesanan/", "/menu/",
      `/menu/${id}`, "/pelanggan?cari=x", "/penjualan/../pengaturan", "//menu", "/menu.jahat.example", "/penjualanx",
      "/cek#x", "javascript:alert(1)", `/%2F%2Fjahat.example`, "/pengaturan", `/pesanan/${id}\n`,
    ]) expect(tujuanMasuk(jahat), String(jahat)).toBe("/");
  });
});

describe("kode akun demo", () => {
  it("menerima sepuluh percobaan per IP dalam lima menit", () => {
    const waktu = sekarang.getTime();
    const ipSatu = new Headers({ "x-forwarded-for": "198.51.100.55, 192.0.2.10" });
    const ipSama = new Headers({ "x-forwarded-for": "198.51.100.56, 192.0.2.10" });
    const ipLain = new Headers({ "x-forwarded-for": "192.0.2.20" });
    for (let i = 0; i < 10; i += 1) expect(cobaKodeDemo(ipSatu, waktu)).toBeNull();
    expect(cobaKodeDemo(ipSama, waktu)).toBe(300);
    expect(cobaKodeDemo(ipLain, waktu)).toBeNull();
    expect(cobaKodeDemo(ipSatu, waktu + 300_000)).toBeNull();
  });

  it("hanya membuka akun demo=true bila kode cocok", async () => {
    model.Account.findOne.mockResolvedValue(baris("akun-demo"));
    expect(await masukDenganKodeDemo("kode-uji")).toEqual({ status: "ok", accountId: "akun-demo" });
    expect(model.Account.findOne.mock.calls[0][0].where).toEqual({ demo: true });
  });

  it("tidak menyentuh database bila kode salah atau belum diatur", async () => {
    expect(await masukDenganKodeDemo("salah")).toEqual({ status: "salah" });
    vi.stubEnv("DEMO_ACCESS_CODE", "");
    expect(await masukDenganKodeDemo("")).toEqual({ status: "belum_siap" });
    expect(model.Account.findOne).not.toHaveBeenCalled();
  });
});
