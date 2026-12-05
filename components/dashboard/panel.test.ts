import { describe, expect, it } from "vitest";
import { bacaPilihanPanel, panelTerbuka } from "./panel";

describe("pilihan panel samping", () => {
  it("membaca cookie sidebar_state", () => {
    expect(bacaPilihanPanel("true")).toBe(true);
    expect(bacaPilihanPanel("false")).toBe(false);
    expect(bacaPilihanPanel(undefined)).toBeUndefined();
    expect(bacaPilihanPanel("lain")).toBeUndefined();
  });

  it("mulai ciut di layar sempit hanya bila belum ada pilihan", () => {
    expect(panelTerbuka(undefined, true)).toBe(false);
    expect(panelTerbuka(undefined, false)).toBe(true);
    expect(panelTerbuka(true, true)).toBe(true);
    expect(panelTerbuka(false, false)).toBe(false);
  });
});
