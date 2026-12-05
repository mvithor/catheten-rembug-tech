import { describe, expect, it } from "vitest";
import { pesanDiteruskan, rujukanMedia, suaraDitunda, tambahPenanda } from "./penanda-pesan";

describe("penanda pesan masuk", () => {
  it("penanda bertumpuk tidak menghilangkan rujukan media", () => {
    const mediaUrl = tambahPenanda(tambahPenanda("meta-media:m1", "diteruskan"), "ditunda");
    expect(mediaUrl).toBe("~ditunda~~diteruskan~meta-media:m1");
    const suara = { tipe: "suara", mediaUrl };
    expect(rujukanMedia(suara)).toBe("meta-media:m1");
    expect(pesanDiteruskan(suara)).toBe(true);
    expect(suaraDitunda(suara)).toBe(true);
  });

  it("teks tanpa media: penanda saja bukan rujukan media", () => {
    const teks = { tipe: "teks", mediaUrl: tambahPenanda(null, "diteruskan") };
    expect(pesanDiteruskan(teks)).toBe(true);
    expect(rujukanMedia(teks)).toBeNull();
    expect(suaraDitunda(teks)).toBe(false);
  });

  it("tombol menyimpan wamid kartu apa adanya dan tidak pernah dianggap terusan", () => {
    const tombol = { tipe: "tombol", mediaUrl: "konteks-wa:wamid.k" };
    expect(rujukanMedia(tombol)).toBe("konteks-wa:wamid.k");
    expect(pesanDiteruskan({ tipe: "tombol", mediaUrl: "~diteruskan~" })).toBe(false);
  });

  it("pesan biasa tidak bertanda", () => {
    expect(pesanDiteruskan({ tipe: "teks", mediaUrl: null })).toBe(false);
    expect(rujukanMedia({ tipe: "suara", mediaUrl: "meta-media:m1" })).toBe("meta-media:m1");
  });
});
