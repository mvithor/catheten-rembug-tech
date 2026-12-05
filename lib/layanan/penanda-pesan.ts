// Penanda pesan masuk tanpa kolom baru. Baris teks, suara, dan foto boleh diawali penanda "~nama~"
// di kolom media_url (bisa lebih dari satu); sisanya rujukan media asli. Fungsi murni.
type PesanBertanda = { tipe: string; mediaUrl: string | null };

const POLA_PENANDA = /^~([a-z-]+)~/;
export const PENANDA_DITERUSKAN = "diteruskan";
export const PENANDA_SUARA_DITUNDA = "ditunda";

function urai(mediaUrl: string | null) {
  const tanda = new Set<string>();
  let sisa = mediaUrl ?? "";
  for (let cocok = POLA_PENANDA.exec(sisa); cocok; cocok = POLA_PENANDA.exec(sisa)) {
    tanda.add(cocok[1]);
    sisa = sisa.slice(cocok[0].length);
  }
  return { tanda, rujukan: sisa || null };
}

export const tambahPenanda = (mediaUrl: string | null, nama: string) => `~${nama}~${mediaUrl ?? ""}`;

/** Rujukan media tanpa penanda, untuk diunduh atau ditampilkan. */
export const rujukanMedia = (pesan: PesanBertanda) => pesan.tipe === "tombol" ? pesan.mediaUrl : urai(pesan.mediaUrl).rujukan;

/** Pesan yang diteruskan dari chat lain (payload WhatsApp context.forwarded). */
export const pesanDiteruskan = (pesan: PesanBertanda) => pesan.tipe !== "tombol" && urai(pesan.mediaUrl).tanda.has(PENANDA_DITERUSKAN);

/** Suara yang datang setelah pesan baru dalam satu sapuan: kata aksinya tidak memutus draf. */
export const suaraDitunda = (pesan: PesanBertanda) => pesan.tipe === "suara" && urai(pesan.mediaUrl).tanda.has(PENANDA_SUARA_DITUNDA);
