import { describe, expect, it } from "vitest";
import { kenaliKataAksi } from "./kata-aksi";

describe("kenaliKataAksi", () => {
  it.each([
    ["Satujui", "setujui"], ["Satujui.", "setujui"], ["setuju", "setujui"], ["SETUJUI!!", "setujui"], ["sutujuin", "setujui"],
    ["ya", "setujui"], ["Tolak", "tolak"], [" tolak. ", "tolak"],
  ])("%j menjadi %s", (teks, aksi) => {
    expect(kenaliKataAksi(teks)).toBe(aksi);
  });

  it.each([null, "", "...", "setujui tapi jamnya 6", "tolak saja", "tolk", "tilak", "ketujuh", "sesuai", "yaa", "constructor", "situ"])(
    "%j bukan kata aksi",
    (teks) => {
      expect(kenaliKataAksi(teks)).toBeNull();
    },
  );
});
