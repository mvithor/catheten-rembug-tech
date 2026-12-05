import { createHash } from "node:crypto";
import { Op } from "sequelize";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const token = { create: vi.fn() };
const model = { LoginToken: { findOne: vi.fn() }, Account: { findOne: vi.fn() } };
const kueriAkun = vi.fn(() => ({ token }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ model }), kueriAkun }));

const { akunDariTautan, buatTautanMasuk, cobaKodeDemo, masukDenganKodeDemo } = await import("./masuk");

const sekarang = new Date("2026-12-05T10:00:00+07:00");
const hex = (teks: string) => createHash("sha256").update(teks).digest("hex");
const baris = (nilai: string) => ({ getDataValue: () => nilai });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APP_URL", "https://contoh.example");
  vi.stubEnv("DEMO_ACCESS_CODE", "kode-uji");
});
afterEach(() => vi.unstubAllEnvs());

describe("tautan masuk", () => {
  it("menyimpan hanya hash, berlaku 30 menit, dan menaut ke /masuk", async () => {
    const tautan = new URL(await buatTautanMasuk("akun-a", sekarang));
    const mentah = tautan.searchParams.get("t")!;
    expect(`${tautan.origin}${tautan.pathname}`).toBe("https://contoh.example/masuk");
    expect(kueriAkun).toHaveBeenCalledExactlyOnceWith("akun-a");
    expect(token.create).toHaveBeenCalledExactlyOnceWith({
      tokenHash: hex(mentah),
      berlakuSampai: new Date(sekarang.getTime() + 30 * 60_000),
    });
    expect(JSON.stringify(token.create.mock.calls)).not.toContain(mentah);
  });

  it("mencari lewat hash dan hanya token yang belum habis", async () => {
    model.LoginToken.findOne.mockResolvedValueOnce(baris("akun-a")).mockResolvedValueOnce(null);
    expect(await akunDariTautan("abc", sekarang)).toBe("akun-a");
    expect(model.LoginToken.findOne.mock.calls[0][0].where).toEqual({
      tokenHash: hex("abc"), berlakuSampai: { [Op.gt]: sekarang },
    });
    expect(await akunDariTautan("abc", sekarang)).toBeNull();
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
