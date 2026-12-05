import { describe, expect, it } from "vitest";
import { kenaliKataAksi } from "./kata-aksi";

describe("kenaliKataAksi", () => {
  it.each([
    ["Satujui", "setujui"], ["Satujui.", "setujui"], ["setuju", "setujui"], ["SETUJUI!!", "setujui"], ["setujuy", "setujui"],
    ["ya", "setujui"], ["Tolak", "tolak"], [" tolak. ", "tolak"],
  ])("%j menjadi %s", (teks, aksi) => {
    expect(kenaliKataAksi(teks)).toBe(aksi);
  });

  it.each([null, "", "...", "setujui tapi jamnya 6", "tolak saja", "tolk", "tilak", "ketujuh", "sesuai", "yaa", "constructor", "situ",
    "setujuan", "sutujuin", "Setuju?", "Ya?", "Tolak?", "setujui？", "setuju2", "ya 2", "s3tujui"])(
    "%j bukan kata aksi",
    (teks) => {
      expect(kenaliKataAksi(teks)).toBeNull();
    },
  );
});
