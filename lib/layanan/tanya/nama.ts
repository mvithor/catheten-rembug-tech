// Sasaran pertanyaan tidak ditebak (Spek 12): tidak ada, satu, atau daftar pilihan.
// Nama yang hanya mirip disarankan, tidak dipilih.
import type { ModelDb } from "@/db/models";
import { kueriAkun } from "@/lib/db";
import { rapikan, tanpaSapaan } from "@/lib/periksa/sasaran";

const MAKS_SARAN = 3;

const kataInti = (nama: string) => (tanpaSapaan(nama) || rapikan(nama)).split(" ").filter(Boolean);

/** Cocok bila semua kata inti nama yang dicari (tanpa sapaan) ada di salah satu nama. */
export function namaCocok(cari: string, nama: string[]): boolean {
  const inti = kataInti(cari);
  if (!inti.length) return false;
  return nama.some((satu) => {
    const kata = new Set(rapikan(satu).split(" "));
    return inti.every((k) => kata.has(k));
  });
}

/** Beda paling banyak satu huruf: ditambah, dibuang, atau diganti. */
function bedaSatu(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 3 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (a[i] === b[i]) i += 1;
  const lewatiA = a.length >= b.length ? 1 : 0;
  const lewatiB = b.length >= a.length ? 1 : 0;
  return a.slice(i + lewatiA) === b.slice(i + lewatiB);
}

function namaMirip(cari: string, nama: string): boolean {
  const inti = kataInti(cari);
  const kata = kataInti(nama);
  return inti.length > 0 && inti.every((k) => kata.some((satu) => bedaSatu(k, satu)));
}

// "Kak", "Mbah", dan "Dik" tidak menunjukkan jenis kelamin.
const SAPAAN_PEREMPUAN = new Set(["bu", "ibu", "mbak", "mba", "mb", "bude", "budhe", "bulik", "bulek", "tante", "bun", "bunda"]);
const SAPAAN_LAKI = new Set(["pak", "pa", "bapak", "mas", "pakde", "pakdhe", "om"]);

function kelaminSapaan(nama: string): "p" | "l" | null {
  const [awal] = rapikan(nama).split(" ");
  return SAPAAN_PEREMPUAN.has(awal) ? "p" : SAPAAN_LAKI.has(awal) ? "l" : null;
}

/** "Bu Sari" bukan "Pak Sari". Nama tanpa sapaan cocok dengan yang mana pun. */
function sapaanBertentangan(cari: string, nama: string[]): boolean {
  const diminta = kelaminSapaan(cari);
  if (!diminta) return false;
  const kelamin = nama.filter((satu) => namaCocok(cari, [satu])).map(kelaminSapaan);
  return !kelamin.includes(diminta) && kelamin.some((satu) => satu !== null);
}

/** Nama lengkap didahulukan; yang sapaannya bertentangan hanya disarankan, tidak dipilih. */
export function pilihNama<T>(cari: string, calon: T[], namaDari: (satu: T) => string[]) {
  const penuh = rapikan(cari);
  const persis = calon.filter((satu) => namaDari(satu).some((nama) => rapikan(nama) === penuh));
  const senama = persis.length ? persis : calon.filter((satu) => namaCocok(cari, namaDari(satu)));
  const cocok = senama.filter((satu) => !sapaanBertentangan(cari, namaDari(satu)));
  const mirip = cocok.length ? [] : (senama.length
    ? senama
    : calon.filter((satu) => namaDari(satu).some((nama) => namaMirip(cari, nama)))
  ).slice(0, MAKS_SARAN);
  return { cocok, mirip };
}

export type Orang = { nama: string; semuaNama: string[]; idPesanan: string[] };

export type HasilOrang =
  | { status: "satu"; orang: Orang }
  | { status: "pilih"; pilihan: string[] }
  | { status: "tidak_ada"; saran: string[] };

/**
 * Pemilik pesanan yang dimaksud: pelanggan (nama dan nama lain) beserta nama yang tercatat di
 * pesanan, termasuk pesanan tanpa data pelanggan. Dua kueri, berapa pun barisnya.
 */
export async function cariOrang(accountId: string, cari: string, model?: ModelDb): Promise<HasilOrang> {
  const kueri = kueriAkun(accountId, model);
  const [barisPelanggan, barisPesanan] = await Promise.all([
    kueri.pelanggan.findAll({ attributes: ["id", "nama", "namaLain"] }),
    kueri.pesanan.findAll({ attributes: ["id", "namaTampil", "customerId"] }),
  ]);
  const pelanggan = new Map(barisPelanggan.map((baris) => baris.get({ plain: true })).map((satu) => [satu.id, satu]));

  // Nama tampil yang sama dianggap orang yang sama.
  const orang = new Map<string, Orang>();
  function catat(nama: string, lain: string[]) {
    const kunci = rapikan(nama);
    const ada = orang.get(kunci) ?? { nama, semuaNama: [nama], idPesanan: [] };
    ada.semuaNama.push(...lain);
    orang.set(kunci, ada);
    return ada;
  }
  for (const { nama, namaLain } of pelanggan.values()) catat(nama, namaLain);
  for (const baris of barisPesanan) {
    const { id, namaTampil, customerId } = baris.get({ plain: true });
    const pemilik = customerId ? pelanggan.get(customerId) : undefined;
    catat(pemilik?.nama ?? namaTampil, [namaTampil]).idPesanan.push(id);
  }

  const { cocok, mirip } = pilihNama(cari, [...orang.values()], (satu) => satu.semuaNama);
  if (cocok.length === 1) return { status: "satu", orang: cocok[0] };
  if (cocok.length) return { status: "pilih", pilihan: cocok.map((satu) => satu.nama) };
  return { status: "tidak_ada", saran: mirip.map((satu) => satu.nama) };
}
