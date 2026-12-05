// Butir 4: pelanggan saat Setujui dicocokkan dengan semua yang senama, dan alamat disimpan.
import { describe, expect, it, vi } from "vitest";
import type { kueriAkun } from "@/lib/db";
import { cariAtauBuatPelanggan } from "./pelanggan";

vi.mock("@/lib/db", () => ({ kueriAkun: vi.fn(), getDb: vi.fn() }));

const transaction = { LOCK: { NO_KEY_UPDATE: "NO_KEY_UPDATE" } } as never;
const model = <T extends object>(nilai: T) => ({ get: () => nilai, getDataValue: (kunci: keyof T) => nilai[kunci] });

function kueriUji(pelanggan: { id: string; nama: string; namaLain: string[]; alamat: string | null }[]) {
  const create = vi.fn(async (nilai: object) => model({ id: "baru", ...nilai }));
  const kueri = {
    akun: { findOne: vi.fn(async () => null) },
    pelanggan: { findAll: vi.fn(async () => pelanggan.map(model)), create },
  } as unknown as ReturnType<typeof kueriAkun>;
  return { kueri, create };
}

describe("cariAtauBuatPelanggan", () => {
  it("pelanggan pertama disimpan beserta alamat pesanannya", async () => {
    const { kueri, create } = kueriUji([]);
    await expect(cariAtauBuatPelanggan(kueri, "Bu Rina", transaction, { alamat: " Jl. Melati 12 " })).resolves.toBe("baru");
    expect(create).toHaveBeenCalledWith({ nama: "Bu Rina", telepon: null, alamat: "Jl. Melati 12" }, { transaction });
  });

  it("dari beberapa pelanggan senama, yang alamatnya sama dipilih; bila tidak ada, yang pertama", async () => {
    const { kueri, create } = kueriUji([
      { id: "p1", nama: "Bu Rina", namaLain: [], alamat: "Jl. Melati 12" },
      { id: "p2", nama: "Bu Rina", namaLain: [], alamat: "Jl. Kaliurang 5" },
    ]);
    await expect(cariAtauBuatPelanggan(kueri, "bu rina", transaction, { alamat: "Kaliurang No. 5" })).resolves.toBe("p2");
    await expect(cariAtauBuatPelanggan(kueri, "Bu Rina", transaction, { alamat: "Jl. Gejayan 9" })).resolves.toBe("p1");
    expect(create).not.toHaveBeenCalled();
  });

  it("pilihan pelanggan baru membuat baris baru walau senama", async () => {
    const { kueri, create } = kueriUji([{ id: "p1", nama: "Bu Rina", namaLain: [], alamat: "Jl. Melati 12" }]);
    await expect(cariAtauBuatPelanggan(kueri, "Bu Rina", transaction, { baru: true, alamat: "Jl. Kaliurang 5" })).resolves.toBe("baru");
    expect(create).toHaveBeenCalledOnce();
  });
});
