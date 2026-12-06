import { Op, QueryTypes, UniqueConstraintError, type Attributes } from "sequelize";
import type { InboxMessage } from "@/db/models";
import { getDb, kueriAkun } from "@/lib/db";
import type { DrafAktif } from "@/lib/proses/pemilah";
import type { PesanWa } from "@/lib/wa/payload";
import { PENANDA_DITERUSKAN, PENANDA_SUARA_DITUNDA, tambahPenanda } from "./penanda-pesan";

// Tombol tidak punya media. Kolom media_url baris tombol menyimpan wamid kartu yang dibalas
// (context.id), supaya ketukan pada kartu lama dapat dikenali tanpa kolom baru.
const AWALAN_KONTEKS = "konteks-wa:";

// Pesan teks juga tidak punya media. media_url menandai "ya"/"tolak" yang sudah ditunda.
const PENANDA_DITUNDA = "putusan-ditunda";

export function putusanSudahDitunda(pesan: Pick<PesanDiklaim, "tipe" | "mediaUrl">): boolean {
  return pesan.tipe === "teks" && pesan.mediaUrl === PENANDA_DITUNDA;
}

/** Disimpan sebelum balasan dikirim: percobaan ulang hanya mengulang balasan, tidak memutuskan. */
export async function tandaiPutusanDitunda(accountId: string, id: string[]) {
  await kueriAkun(accountId).pesanMasuk.update({ mediaUrl: PENANDA_DITUNDA }, { where: { id: { [Op.in]: id } } });
}

// Teks "ya"/"tolak" saat lebih dari satu kartu menunggu: ditandai bersama jumlahnya, supaya percobaan
// ulang mengulang jawaban yang sama dan tidak memutus kartu yang kebetulan tinggal satu.
const AWALAN_AMBIGU = "putusan-ambigu:";

/** Jumlah kartu menunggu saat pesan ini ditandai ambigu; null bila belum ditandai. */
export function aksiSudahAmbigu(pesan: Pick<PesanDiklaim, "tipe" | "mediaUrl">): number | null {
  if (pesan.tipe !== "teks" || !pesan.mediaUrl?.startsWith(AWALAN_AMBIGU)) return null;
  const jumlah = Number(pesan.mediaUrl.slice(AWALAN_AMBIGU.length));
  return Number.isInteger(jumlah) && jumlah > 1 ? jumlah : null;
}

export async function tandaiAksiAmbigu(accountId: string, id: string[], jumlah: number) {
  await kueriAkun(accountId).pesanMasuk.update({ mediaUrl: `${AWALAN_AMBIGU}${jumlah}` }, { where: { id: { [Op.in]: id } } });
}

/** Suara ditandai lewat awalan media_url agar rujukan medianya tetap ada. */
export async function tandaiSuaraDitunda(accountId: string, id: string[]) {
  await kueriAkun(accountId).pesanMasuk.update(
    { mediaUrl: getDb().sequelize.literal(`'${tambahPenanda(null, PENANDA_SUARA_DITUNDA)}' || COALESCE(media_url, '')`) as unknown as string },
    { where: { id: { [Op.in]: id }, tipe: "suara" } },
  );
}

/** wamid kartu tempat tombol ditekan, bila payload membawanya. */
export function konteksTombol(pesan: Pick<PesanDiklaim, "tipe" | "mediaUrl">): string | null {
  if (pesan.tipe !== "tombol" || !pesan.mediaUrl?.startsWith(AWALAN_KONTEKS)) return null;
  return pesan.mediaUrl.slice(AWALAN_KONTEKS.length) || null;
}

export async function simpanPesanWhatsApp(accountId: string, eventId: string, pesan: PesanWa, diterimaPada: Date) {
  try {
    await kueriAkun(accountId).pesanMasuk.create({
      eventId,
      waMessageId: pesan.wamid,
      sumber: "whatsapp",
      tipe: pesan.tipe,
      isi: pesan.isi,
      mediaUrl: pesan.tipe === "tombol"
        ? (pesan.konteksWamid ? `${AWALAN_KONTEKS}${pesan.konteksWamid}` : null)
        : pesan.diteruskan ? tambahPenanda(pesan.mediaUrl, PENANDA_DITERUSKAN) : pesan.mediaUrl,
      nomorPengirim: pesan.from,
      // Balasan (geser) pada pesan bot. Tombol menyimpan konteksnya di media_url seperti sebelumnya.
      konteksWaId: pesan.tipe === "tombol" ? null : pesan.konteksWamid ?? null,
      diterimaPada,
      status: "baru",
    });
    return true;
  } catch (galat) {
    if (galat instanceof UniqueConstraintError && Object.hasOwn(galat.fields, "event_id")) return false;
    throw galat;
  }
}

export type PesanDiklaim = Pick<Attributes<InboxMessage>,
  "id" | "eventId" | "waMessageId" | "tipe" | "isi" | "mediaUrl" | "diterimaPada" | "percobaan">
  & {
    draftId?: string | null;
    /** Draf yang kartunya dibalas (geser) pemilik, versi kartu mana pun. Null bila bukan balasan ke kartu. */
    drafKonteks?: { id: string; status: string } | null;
    /** wamid pesan bot yang dibalas (context.id) untuk teks, suara, dan foto. */
    konteksWaId?: string | null;
    /** Waktu baris pesan ditulis di server (created_at), satu jam dengan created_at draf. */
    disimpanPada?: Date;
  };

/** Satu kelompok = pesan satu akun dari satu nomor pengirim. */
export type KelompokPesan = {
  accountId: string;
  /** Nomor pengirim pesan; semua balasan bot dikirim ke sini. */
  nomorWa: string;
  /** diperbaruiPada: updated_at draf, bergeser saat kartu versi terkini dicatat terkirim atau isinya dikoreksi. */
  drafAktif: (DrafAktif & { diperbaruiPada?: Date }) | null;
  pesan: PesanDiklaim[];
};

export type HasilPesan = Pick<PesanDiklaim, "id" | "percobaan"> & {
  accountId: string;
  hasil: "selesai" | "galat" | "tunda";
};

type BarisKlaim = Omit<PesanDiklaim, "draftId"> & {
  accountId: string;
  nomorWa: string;
  drafTertautId: string | null;
} & (
  | { draftId: string; drafDibuatPada: Date; drafDiperbaruiPada: Date; pertanyaan: string[] }
  | { draftId: null; drafDibuatPada: null; drafDiperbaruiPada: null; pertanyaan: null }
) & { jumlahMenunggu: number; drafKonteksId: string | null; drafKonteksStatus: string | null };

export const MAKS_PERCOBAAN_PESAN = 3;

// Kunci ini tetap hidup selama satu sapuan. Klaim dan hasil disimpan di luar transaksi
// kunci agar hitungan percobaan bertahan saat proses berhenti mendadak.
export async function denganKunciPenyapu(lakukan: () => Promise<void>) {
  const { sequelize } = getDb();
  await sequelize.transaction(async (transaction) => {
    const [kunci] = await sequelize.query<{ didapat: boolean }>(
      "SELECT pg_try_advisory_xact_lock(hashtextextended('catheten:penyapu-pesan', 0)) AS didapat",
      { type: QueryTypes.SELECT, transaction },
    );
    if (kunci.didapat) await lakukan();
  });
}

/** Jendela tenang: nomor diklaim setelah tidak ada pesan baru selama ini, supaya potongan satu pesanan terkumpul. */
export const JENDELA_TENANG_DETIK = 8;
/**
 * Batas tunggu maksimal: bila pesan tertua yang menunggu di satu nomor sudah lebih lama dari ini, nomor
 * itu diklaim walaupun pesan masih terus masuk, supaya rentetan tiap beberapa detik tidak menahan
 * semuanya. Saat batas ini yang memicu, hanya pesan yang umurnya sendiri sudah JENDELA_TENANG_DETIK
 * diklaim; pesan yang lebih segar ("ya", "setujui", potongan susulan) menunggu giliran berikutnya,
 * jadi tidak ikut ditarik sebelum kartu dari pesan sebelumnya terkirim. Akibat yang diterima: potongan
 * satu pesanan yang terpisah lebih dari 20 detik bisa menjadi dua kartu.
 */
export const TUNGGU_MAKSIMAL_DETIK = 20;

// Sapuan lintas akun tetap menautkan setiap baris lewat account_id. Klaim sekaligus
// mengambil draf aktif per akun dan nomor pengirim dalam satu kueri, tanpa muat per pesan.
// Pesan lama tanpa nomor_pengirim dianggap dari nomor utama. Draf aktif hanya draf yang
// kartunya dikirim ke nomor pengirim; draf web (nomor_wa null) tidak pernah dipilih.
// Kesiapan dihitung per nomor efektif (akun + nomor balas): pesan nomor lain dalam akun yang sama,
// termasuk percobaan ulang lama, tidak pernah menarik pesan segar nomor ini.
export async function klaimPesanMasuk(): Promise<KelompokPesan[]> {
  const baris = await getDb().sequelize.query<BarisKlaim>(`
    WITH menunggu AS (
      SELECT pesan.id, pesan.account_id, COALESCE(pesan.nomor_pengirim, akun.nomor_wa) AS nomor_balas,
             GREATEST(pesan.diterima_pada, pesan.created_at) AS tiba
      FROM public.inbox_messages AS pesan
      JOIN public.accounts AS akun ON akun.id = pesan.account_id
      WHERE pesan.sumber = 'whatsapp' AND pesan.status IN ('baru', 'diproses')
    ), nomor_siap AS (
      SELECT account_id, nomor_balas,
             MAX(tiba) < CURRENT_TIMESTAMP - make_interval(secs => $tenang) AS tenang
      FROM menunggu
      GROUP BY account_id, nomor_balas
      HAVING MAX(tiba) < CURRENT_TIMESTAMP - make_interval(secs => $tenang)
          OR MIN(tiba) < CURRENT_TIMESTAMP - make_interval(secs => $maksTunggu)
    ), pilihan AS (
      SELECT menunggu.id, menunggu.account_id, menunggu.nomor_balas
      FROM menunggu
      JOIN nomor_siap AS siap ON siap.account_id = menunggu.account_id AND siap.nomor_balas = menunggu.nomor_balas
      -- Dipicu batas maksimal: pesan yang lebih segar dari jendela tenang tetap menunggu.
      WHERE siap.tenang OR menunggu.tiba < CURRENT_TIMESTAMP - make_interval(secs => $tenang)
    ), klaim AS (
      UPDATE public.inbox_messages AS pesan
      SET status = CASE WHEN pesan.percobaan >= $maks THEN 'gagal' ELSE 'diproses' END::public.enum_inbox_messages_status,
          percobaan = LEAST(pesan.percobaan + 1, $maks),
          galat = CASE WHEN pesan.percobaan >= $maks THEN 'Batas percobaan tercapai.' ELSE NULL END,
          updated_at = CURRENT_TIMESTAMP
      FROM pilihan
      WHERE pesan.account_id = pilihan.account_id AND pesan.id = pilihan.id
        AND pesan.sumber = 'whatsapp' AND pesan.status IN ('baru', 'diproses')
      RETURNING pesan.*, pilihan.nomor_balas
    ), pengirim AS (
      SELECT DISTINCT klaim.account_id, klaim.nomor_balas FROM klaim
    ), konteks AS (
      SELECT pengirim.account_id, pengirim.nomor_balas, draf.id AS draft_id, draf.created_at, draf.updated_at, draf.pertanyaan,
             COALESCE(draf.jumlah, 0) AS jumlah
      FROM pengirim
      LEFT JOIN LATERAL (
        SELECT id, created_at, updated_at, pertanyaan, COUNT(*) OVER () AS jumlah FROM public.drafts
        WHERE account_id = pengirim.account_id AND status = 'menunggu'
          AND nomor_wa = pengirim.nomor_balas
        ORDER BY created_at DESC, id DESC LIMIT 1
      ) AS draf ON TRUE
    )
    SELECT pesan.id, pesan.event_id AS "eventId", pesan.wa_message_id AS "waMessageId", pesan.tipe, pesan.isi,
           pesan.media_url AS "mediaUrl", pesan.draft_id AS "drafTertautId", pesan.konteks_wa_id AS "konteksWaId",
           pesan.diterima_pada AS "diterimaPada", pesan.created_at AS "disimpanPada", pesan.percobaan,
           akun.account_id AS "accountId", akun.nomor_balas AS "nomorWa", akun.draft_id AS "draftId",
           akun.created_at AS "drafDibuatPada", akun.updated_at AS "drafDiperbaruiPada", akun.pertanyaan, akun.jumlah::int AS "jumlahMenunggu",
           rujuk.id AS "drafKonteksId", rujuk.status AS "drafKonteksStatus"
    FROM klaim AS pesan
    JOIN konteks AS akun ON akun.account_id = pesan.account_id AND akun.nomor_balas = pesan.nomor_balas
    LEFT JOIN LATERAL (
      SELECT draf.id, draf.status FROM public.drafts AS draf
      WHERE pesan.konteks_wa_id IS NOT NULL AND draf.account_id = pesan.account_id
        AND draf.nomor_wa = pesan.nomor_balas
        AND (draf.kartu_wa_id = pesan.konteks_wa_id OR pesan.konteks_wa_id = ANY(draf.kartu_wa_lama))
      ORDER BY draf.created_at DESC, draf.id DESC LIMIT 1
    ) AS rujuk ON TRUE
    WHERE pesan.status = 'diproses'
    ORDER BY pesan.account_id, pesan.nomor_balas, pesan.diterima_pada, pesan.created_at, pesan.id
  `, { type: QueryTypes.SELECT, bind: { maks: MAKS_PERCOBAAN_PESAN, tenang: JENDELA_TENANG_DETIK, maksTunggu: TUNGGU_MAKSIMAL_DETIK } });

  const kelompok = new Map<string, KelompokPesan>();
  for (const { accountId, nomorWa, draftId, drafTertautId, drafDibuatPada, drafDiperbaruiPada, pertanyaan, jumlahMenunggu, drafKonteksId, drafKonteksStatus, ...mentah } of baris) {
    const pesan = drafKonteksId && drafKonteksStatus ? { ...mentah, drafKonteks: { id: drafKonteksId, status: drafKonteksStatus } } : mentah;
    const kunci = `${accountId}:${nomorWa}`;
    let akun = kelompok.get(kunci);
    if (!akun) {
      akun = {
        accountId,
        nomorWa,
        drafAktif: draftId ? { id: draftId, dibuatPada: drafDibuatPada, diperbaruiPada: drafDiperbaruiPada, pertanyaan, jumlahMenunggu } : null,
        pesan: [],
      };
      kelompok.set(kunci, akun);
    }
    akun.pesan.push(drafTertautId ? { ...pesan, draftId: drafTertautId } : pesan);
  }
  return [...kelompok.values()];
}

/**
 * Menutup pesan satu sub-kelompok yang sudah selesai diproses, sebelum sub-kelompok berikutnya.
 * Bila yang berikutnya gagal, percobaan ulang hanya mengulang yang gagal.
 */
export async function tandaiPesanSelesai(accountId: string, id: string[]) {
  if (!id.length) return;
  await kueriAkun(accountId).pesanMasuk.update({ status: "selesai", galat: null }, { where: { id: { [Op.in]: id }, status: "diproses" } });
}

export async function simpanHasilSapuan(hasil: HasilPesan[]) {
  if (!hasil.length) return;
  await getDb().sequelize.query(`
    UPDATE public.inbox_messages AS pesan
    SET status = CASE
          WHEN catatan.hasil = 'selesai' THEN 'selesai'
          WHEN catatan.hasil = 'galat' AND pesan.percobaan >= $maks THEN 'gagal'
          ELSE 'baru'
        END::public.enum_inbox_messages_status,
        percobaan = pesan.percobaan - CASE WHEN catatan.hasil = 'tunda' THEN 1 ELSE 0 END,
        galat = CASE WHEN catatan.hasil = 'galat' THEN 'Penangan pesan gagal.' ELSE NULL END,
        updated_at = CURRENT_TIMESTAMP
    FROM jsonb_to_recordset($hasil::jsonb) AS catatan(id uuid, "accountId" uuid, percobaan int, hasil text)
    WHERE pesan.account_id = catatan."accountId" AND pesan.id = catatan.id
      AND pesan.status = 'diproses' AND pesan.percobaan = catatan.percobaan
  `, { bind: { hasil: JSON.stringify(hasil), maks: MAKS_PERCOBAAN_PESAN } });
}
