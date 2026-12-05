import { describe, expect, it } from "vitest";
import type { TanyaPesanan } from "@/lib/kontrak";
import { rapikanTanya } from "./formulir";
import { namaCocok, pilihNama } from "./nama";
import { statusCocok } from "./pesanan";

const tanya = (ubahan: Partial<TanyaPesanan> = {}): TanyaPesanan => ({
  jenis: "pesanan", nama: null, tanggal_dari: null, tanggal_sampai: null,
  status_bayar: null, topik: null, menu: null, ...ubahan,
});

describe("formulir tanya dari AI", () => {
  it("merapikan nama kosong dan menukar rentang terbalik", () => {
    expect(rapikanTanya(tanya({ nama: "  ", tanggal_dari: "2026-12-06", tanggal_sampai: "2026-11-30" }))).toEqual({
      jenis: "pesanan", nama: null, dari: "2026-11-30", sampai: "2026-12-06", statusBayar: null, topik: null, menu: null,
    });
    expect(rapikanTanya(null)).toMatchObject({ jenis: "pesanan", nama: null, dari: null, sampai: null });
  });

  it("nama dan menu dari AI dibatasi: satu baris, tanpa format, paling panjang 60", () => {
    const hasil = rapikanTanya(tanya({ nama: ` *Bu*\nRina ${"x".repeat(200)}`, menu: "_ _" }));
    expect(hasil.nama!.startsWith("Bu Rina x")).toBe(true);
    expect(hasil.nama).toHaveLength(60);
    expect(hasil.menu).toBeNull();
  });

  it.each([
    ["Bu Rina", ["Rina"], true],
    ["rina", ["Bu Rina Wati"], true],
    ["Bu Rina", ["Ibu R", "bu rina"], true],
    ["Bu Rina", ["Bu Rini"], false],
    ["Rina Wati", ["Bu Rina"], false],
    ["", ["Bu Rina"], false],
  ] as const)("nama %j cocok dengan %j: %s", (cari, nama, harap) => {
    expect(namaCocok(cari, [...nama])).toBe(harap);
  });

  it("nama lengkap didahulukan; nama mirip hanya disarankan", () => {
    const daftar = ["Bu Sari", "Pak Sari", "Bu Rina"];
    expect(pilihNama("Bu Sari", daftar, (n) => [n]).cocok).toEqual(["Bu Sari"]);
    expect(pilihNama("Sari", daftar, (n) => [n]).cocok).toEqual(["Bu Sari", "Pak Sari"]);
    expect(pilihNama("Bu Rini", daftar, (n) => [n])).toEqual({ cocok: [], mirip: ["Bu Rina"] });
    expect(pilihNama("Mbak Dewi", daftar, (n) => [n])).toEqual({ cocok: [], mirip: [] });
  });

  it("sapaan jenis kelamin yang berbeda hanya disarankan", () => {
    const pilih = (cari: string, daftar: string[]) => pilihNama(cari, daftar, (n) => [n]);
    expect(pilih("Bu Sari", ["Pak Sari"])).toEqual({ cocok: [], mirip: ["Pak Sari"] });
    expect(pilih("Mas Dewi", ["Mbak Dewi"])).toEqual({ cocok: [], mirip: ["Mbak Dewi"] });
    expect(pilih("Bu Sari", ["Pak Sari", "Mbak Sari"]).cocok).toEqual(["Mbak Sari"]);
    // Tanpa sapaan di salah satu sisi, atau sapaan netral, tetap cocok.
    expect(pilih("Sari", ["Pak Sari"]).cocok).toEqual(["Pak Sari"]);
    expect(pilih("Bu Sari", ["Sari"]).cocok).toEqual(["Sari"]);
    expect(pilih("Kak Sari", ["Pak Sari"]).cocok).toEqual(["Pak Sari"]);
    expect(pilih("Ibu Sari", ["Bu Sari"]).cocok).toEqual(["Bu Sari"]);
    // Nama lain tanpa sapaan tidak membatalkan pertentangan; nama lain bersapaan sama membatalkan.
    expect(pilihNama("Bu Sari", [["Pak Sari", "Sari"]], (n) => n).cocok).toEqual([]);
    expect(pilihNama("Bu Sari", [["Pak Sari", "Ibu Sari"]], (n) => n).cocok).toHaveLength(1);
  });

  it.each([
    ["belum_bayar", null, true],
    ["lunas", "belum_lunas", false],
    ["dp", "belum_lunas", true],
    ["belum_bayar", "belum_lunas", true],
    ["dp", "lunas", false],
    ["lunas", "lunas", true],
    ["belum_bayar", "dp", false],
  ] as const)("status %s dengan saringan %s: %s", (status, saring, harap) => {
    expect(statusCocok(status, saring)).toBe(harap);
  });
});
