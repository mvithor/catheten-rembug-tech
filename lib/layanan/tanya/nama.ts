// Sasaran pertanyaan tidak ditebak (Spek 12): tidak ada, satu, atau daftar pilihan.
// Nama yang hanya mirip disarankan, tidak dipilih.
import type { ModelDb } from "@/db/models";
import { kueriAkun } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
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

/**
 * Daftar pilihan dengan pembeda: alamat bila ada. Bila namanya sama dan alamat kosong, dipakai
 * pembeda cadangan. `senama` berarti menyebut nama saja tidak cukup untuk memilih.
 */
export function labelPilihan<T>(
  calon: T[],
  nama: (satu: T) => string,
  alamat: (satu: T) => string | null | undefined,
  cadangan: (satu: T) => string,
) {
  const hitung = new Map<string, number>();
  for (const satu of calon) hitung.set(rapikan(nama(satu)), (hitung.get(rapikan(nama(satu))) ?? 0) + 1);
  const ganda = (satu: T) => hitung.get(rapikan(nama(satu)))! > 1;
  return {
    pilihan: calon.map((satu) => {
      const pembeda = alamat(satu) || (ganda(satu) ? cadangan(satu) : null);
      return pembeda ? `${nama(satu)} (${pembeda})` : nama(satu);
    }),
    senama: calon.some(ganda),
  };
}

export type Orang = {
  nama: string;
  semuaNama: string[];
  alamat: string | null;
  telepon: string | null;
  /** Pesanan yang tidak dibatalkan. */
  idPesanan: string[];
  /** Hanya untuk riwayat; tidak ikut dicocokkan. */
  idBatal: string[];
  kirimTerakhir: string;
};

export type HasilOrang =
  | { status: "satu"; orang: Orang }
  | { status: "pilih"; pilihan: string[]; senama: boolean }
  | { status: "tidak_ada"; saran: string[] };

/**
 * Pemilik pesanan yang dimaksud, dibedakan per pelanggan (customerId) seperti halaman Pelanggan.
 * Pesanan tanpa data pelanggan digabung ke satu-satunya pelanggan senama, selain itu berdiri
 * sendiri. Pelanggan yang tidak punya pesanan selain yang batal tidak dicocokkan atau disarankan,
 * kecuali untuk riwayat (`sertakanBatal`) bila tidak ada orang lain yang cocok.
 * Dua kueri, berapa pun barisnya.
 */
export async function cariOrang(
  accountId: string, cari: string, model?: ModelDb, sertakanBatal = false,
): Promise<HasilOrang> {
  const kueri = kueriAkun(accountId, model);
  const [barisPelanggan, barisPesanan] = await Promise.all([
    kueri.pelanggan.findAll({ attributes: ["id", "nama", "namaLain", "alamat", "telepon"] }),
    kueri.pesanan.findAll({ attributes: ["id", "namaTampil", "customerId", "status", "tanggalKirim"] }),
  ]);
  const pelanggan = new Map(barisPelanggan.map((baris) => baris.get({ plain: true })).map((satu) => [satu.id, satu]));
  const senama = new Map<string, string[]>();
  for (const { id, nama } of pelanggan.values()) senama.set(rapikan(nama), [...senama.get(rapikan(nama)) ?? [], id]);

  const pesanan = barisPesanan.map((baris) => baris.get({ plain: true })).map((satu) => {
    const sama = senama.get(rapikan(satu.namaTampil));
    const idPelanggan = satu.customerId && pelanggan.has(satu.customerId)
      ? satu.customerId
      : sama?.length === 1 ? sama[0] : null;
    return { ...satu, idPelanggan, kunci: idPelanggan ?? `nama:${rapikan(satu.namaTampil)}` };
  });

  const orang = new Map<string, Orang>();
  const hanyaBatal = new Map<string, Orang>();
  const berpesanan = new Set(pesanan.filter(({ status }) => status !== "batal").map(({ kunci }) => kunci));
  for (const { id, namaTampil, tanggalKirim, status, idPelanggan, kunci } of pesanan) {
    const tujuan = berpesanan.has(kunci) ? orang : hanyaBatal;
    if (status === "batal" && (tujuan === orang || !sertakanBatal)) continue;
    const data = idPelanggan ? pelanggan.get(idPelanggan) : undefined;
    const satu = tujuan.get(kunci) ?? {
      nama: data?.nama ?? namaTampil,
      semuaNama: data ? [data.nama, ...data.namaLain] : [],
      alamat: data?.alamat ?? null,
      telepon: data?.telepon ?? null,
      idPesanan: [],
      idBatal: [],
      kirimTerakhir: tanggalKirim,
    };
    satu.semuaNama.push(namaTampil);
    (status === "batal" ? satu.idBatal : satu.idPesanan).push(id);
    if (tanggalKirim > satu.kirimTerakhir) satu.kirimTerakhir = tanggalKirim;
    tujuan.set(kunci, satu);
  }
  for (const { id, status, kunci } of pesanan) {
    if (status === "batal") orang.get(kunci)?.idBatal.push(id);
  }

  let { cocok, mirip } = pilihNama(cari, [...orang.values()], (satu) => satu.semuaNama);
  if (!cocok.length && hanyaBatal.size) {
    const batal = pilihNama(cari, [...hanyaBatal.values()], (satu) => satu.semuaNama);
    if (batal.cocok.length) ({ cocok, mirip } = batal);
  }
  if (cocok.length === 1) return { status: "satu", orang: cocok[0] };
  if (cocok.length) {
    return {
      status: "pilih",
      ...labelPilihan(cocok, (satu) => satu.nama, (satu) => satu.alamat,
        (satu) => satu.telepon || `kiriman terakhir ${formatTanggal(satu.kirimTerakhir)}`),
    };
  }
  return { status: "tidak_ada", saran: [...new Set(mirip.map((satu) => satu.nama))] };
}
