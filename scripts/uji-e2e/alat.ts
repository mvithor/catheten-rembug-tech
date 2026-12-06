// Alat uji ujung ke ujung: webhook Meta bertanda tangan -> penyapu -> AI -> balasan bot yang direkam.
// HANYA untuk database lokal. WhatsApp ditiru di dalam proses; tidak ada pesan yang benar-benar terkirim.
import { createHmac, randomUUID } from "node:crypto";
import { QueryTypes } from "sequelize";
import { jalankanDemo } from "../../db/demo/simpan-demo";
import { cariAkunDenganNomor, getDb } from "@/lib/db";
import { penanganWhatsApp } from "@/lib/proses/penangan-whatsapp";
import { sapuPesanMasuk } from "@/lib/proses/penyapu";
import { terimaWebhookMeta } from "@/lib/proses/webhook-meta";

export const PEMILIK = "6281200000001";
const ID_NOMOR_BISNIS = "100000000000001";
const RAHASIA = "rahasia-uji-lokal";

export function siapkanLingkungan() {
  const url = new URL(process.env.DATABASE_URL ?? "postgres://kosong");
  if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
    throw new Error("Uji ujung ke ujung hanya boleh memakai database lokal.");
  }
  Object.assign(process.env, {
    WA_PENYEDIA: "meta", META_APP_SECRET: RAHASIA, META_WA_PHONE_NUMBER_ID: ID_NOMOR_BISNIS,
    META_WA_TOKEN: "token-uji", META_VERIFY_TOKEN: "verifikasi-uji", CATHETEN_WA_NUMBER: "15550000001",
    BATAS_AI_PER_JAM: "5000", SEED_OWNER_WA: PEMILIK, SESSION_SECRET: process.env.SESSION_SECRET ?? "rahasia-sesi-uji-lokal-0123456789abcdef", APP_URL: process.env.APP_URL ?? "https://uji.lokal",
  });
}

/** `teks` tanpa tanda format WhatsApp (* _ ~) supaya pemeriksaan tidak bergantung pada tebal/miring; `mentah` apa adanya. */
export type Keluar = { ke: string; jenis: "teks" | "kartu"; teks: string; mentah: string; tombol: string[]; wamid: string };
const polos = (teks: string) => teks.replace(/[*_~]/g, "");
const keluar: Keluar[] = [];
const media = new Map<string, { data: Uint8Array; mime: string }>();
let nomorKeluar = 0;
/** Bila diisi, kiriman berikutnya ke Meta gagal sebanyak nilai ini (meniru gangguan jaringan). */
export const gangguan = { gagalKirim: 0 };

const json = (isi: unknown, status = 200) =>
  new Response(JSON.stringify(isi), { status, headers: { "content-type": "application/json" } });

export function pasangWhatsAppTiruan() {
  const asli = globalThis.fetch;
  globalThis.fetch = (async (masukan: RequestInfo | URL, init?: RequestInit) => {
    const alamat = typeof masukan === "string" ? masukan : masukan instanceof URL ? masukan.href : masukan.url;
    if (alamat.startsWith("https://graph.facebook.com/")) {
      if (init?.method === "POST") {
        const badan = JSON.parse(String(init.body));
        if (badan.status === "read") return json({ success: true });
        if (gangguan.gagalKirim > 0) {
          gangguan.gagalKirim -= 1;
          return json({ error: "tiruan" }, 500);
        }
        const wamid = `wamid.keluar.${++nomorKeluar}`;
        const kartu = badan.type === "interactive";
        const mentah: string = kartu ? badan.interactive.body.text : badan.text.body;
        keluar.push({
          ke: badan.to, wamid, jenis: kartu ? "kartu" : "teks", mentah, teks: polos(mentah),
          tombol: kartu ? badan.interactive.action.buttons.map((t: { reply: { id: string } }) => t.reply.id) : [],
        });
        return json({ messages: [{ id: wamid }] });
      }
      const id = decodeURIComponent(alamat.split("/").pop()!);
      const berkas = media.get(id);
      return berkas ? json({ url: `https://lookaside.fbsbx.com/uji/${id}`, mime_type: berkas.mime }) : json({}, 404);
    }
    if (alamat.startsWith("https://lookaside.fbsbx.com/uji/")) {
      const berkas = media.get(decodeURIComponent(alamat.split("/").pop()!));
      return berkas ? new Response(Buffer.from(berkas.data), { headers: { "content-type": berkas.mime } }) : json({}, 404);
    }
    return asli(masukan, init);
  }) as typeof fetch;
}

export type Masuk = {
  dari?: string; teks?: string; tombol?: string; suara?: Uint8Array; foto?: Uint8Array; caption?: string;
  mime?: string; diteruskan?: boolean; balasKe?: string; jenisLain?: string; wamid?: string;
};

/** Mengirim satu POST webhook berisi satu atau beberapa pesan. Mengembalikan status HTTP dan wamid. */
export async function masuk(pesan: Masuk | Masuk[], opsi: { tandaTangan?: string } = {}) {
  const daftar = (Array.isArray(pesan) ? pesan : [pesan]).map((satu) => {
    const wamid = satu.wamid ?? `wamid.masuk.${randomUUID()}`;
    const dasar: Record<string, unknown> = {
      from: satu.dari ?? PEMILIK, id: wamid, timestamp: String(Math.floor(Date.now() / 1000)),
    };
    if (satu.diteruskan || satu.balasKe) {
      dasar.context = { ...(satu.balasKe ? { id: satu.balasKe } : {}), ...(satu.diteruskan ? { forwarded: true } : {}) };
    }
    if (satu.tombol) Object.assign(dasar, { type: "interactive", interactive: { type: "button_reply", button_reply: { id: satu.tombol, title: "x" } } });
    else if (satu.suara || satu.foto) {
      const id = `media-${randomUUID()}`;
      const jenis = satu.suara ? "audio" : "image";
      const mime = satu.mime ?? (satu.suara ? "audio/ogg" : "image/png");
      media.set(id, { data: (satu.suara ?? satu.foto)!, mime });
      Object.assign(dasar, { type: jenis, [jenis]: { id, mime_type: mime, ...(satu.caption ? { caption: satu.caption } : {}) } });
    } else if (satu.jenisLain) Object.assign(dasar, { type: satu.jenisLain, [satu.jenisLain]: { id: "x" } });
    else Object.assign(dasar, { type: "text", text: { body: satu.teks ?? "" } });
    return { wamid, dasar };
  });
  const badan = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [{ id: "1", changes: [{ field: "messages", value: {
      messaging_product: "whatsapp", metadata: { phone_number_id: ID_NOMOR_BISNIS }, messages: daftar.map((d) => d.dasar),
    } }] }],
  });
  const tanda = opsi.tandaTangan ?? `sha256=${createHmac("sha256", RAHASIA).update(badan, "utf8").digest("hex")}`;
  const status = await terimaWebhookMeta(badan, new Headers({ "X-Hub-Signature-256": tanda }));
  return { status, wamid: daftar.map((d) => d.wamid) };
}

/** Memundurkan waktu pesan yang menunggu melewati jendela 8 detik, lalu menjalankan satu sapuan. */
export async function sapu(): Promise<Keluar[]> {
  const awal = keluar.length;
  await getDb().sequelize.query(
    `UPDATE public.inbox_messages SET created_at = created_at - interval '9 seconds', diterima_pada = diterima_pada - interval '9 seconds'
     WHERE sumber = 'whatsapp' AND status IN ('baru', 'diproses')`,
  );
  // Waktu dianggap maju 9 dtk untuk semua: kartu menunggu, pesanan, dan riwayatnya ikut dimundurkan,
  // supaya urutan pesan terhadap kartu (pagar "ya" sebelum kartu) dan kartu terhadap pesanan tetap.
  await getDb().sequelize.query(`
    UPDATE public.drafts SET created_at = created_at - interval '9 seconds', updated_at = updated_at - interval '9 seconds' WHERE status = 'menunggu';
    UPDATE public.orders SET updated_at = updated_at - interval '9 seconds';
    UPDATE public.order_events SET created_at = created_at - interval '9 seconds';`);
  await sapuPesanMasuk(penanganWhatsApp);
  return keluar.slice(awal);
}

/** Kirim pesan lalu sapu sampai tidak ada yang menunggu (paling banyak 4 sapuan). */
export async function kirim(pesan: Masuk | Masuk[]) {
  const hasil = await masuk(pesan);
  const balasan: Keluar[] = [];
  for (let i = 0; i < 4; i++) {
    balasan.push(...await sapu());
    const [{ n }] = await kueri<{ n: string }>("SELECT count(*) n FROM public.inbox_messages WHERE sumber='whatsapp' AND status IN ('baru','diproses')");
    if (Number(n) === 0) break;
  }
  return { ...hasil, balasan };
}

export function kueri<T extends object>(sql: string, bind: unknown[] = []): Promise<T[]> {
  return getDb().sequelize.query<T>(sql, { type: QueryTypes.SELECT, bind });
}

export async function idAkun() {
  const akun = await cariAkunDenganNomor(PEMILIK);
  if (!akun) throw new Error("Akun uji belum ada. Jalankan db:seed pada database lokal.");
  return akun.getDataValue("id") as string;
}

/** Menolak semua draf yang masih menunggu, supaya skenario berikutnya mulai tanpa kartu sisa. */
export async function bersihkanDraf(akun: string) {
  await getDb().sequelize.query("UPDATE public.drafts SET status='ditolak', ditolak_pada=now() WHERE account_id=$1 AND status='menunggu'", { bind: [akun] });
}

export async function resetDemo() {
  const { sequelize, model } = getDb();
  await jalankanDemo(sequelize, model, "reset", { nomorWa: PEMILIK, tanggalDasar: process.env.SEED_BASE_DATE });
}

// --- Pencatat hasil ---
export type Temuan = { skenario: string; nama: string; lulus: boolean; rinci?: string };
export const temuan: Temuan[] = [];
let skenarioAktif = "";
const catatan: string[] = [];
export const tulis = (baris: string) => { catatan.push(baris); console.log(baris); };

export function skenario(nama: string) {
  skenarioAktif = nama;
  tulis(`\n=== ${nama} ===`);
}
export function cek(nama: string, hasil: boolean | null | undefined, rinci?: string) {
  const lulus = Boolean(hasil);
  temuan.push({ skenario: skenarioAktif, nama, lulus, rinci });
  tulis(`  [${lulus ? "LULUS" : "GAGAL"}] ${nama}${!lulus && rinci ? ` :: ${rinci}` : ""}`);
}
export function cetak(arah: "→" | "←", isi: string, label = "") {
  tulis(`  ${arah}${label ? ` (${label})` : ""} ${isi.replace(/\n/g, "\n      ")}`);
}
export function cetakBalasan(balasan: Keluar[]) {
  if (!balasan.length) tulis("  ← (bot diam)");
  for (const b of balasan) cetak("←", b.mentah, b.jenis === "kartu" ? `kartu ${b.tombol.map((t) => t.split(":")[0]).join("/")}` : "teks");
}
/** Kirim, cetak percakapan, kembalikan balasan. */
export async function tukar(pesan: Masuk | Masuk[], label = "") {
  for (const p of Array.isArray(pesan) ? pesan : [pesan]) {
    cetak("→", p.teks ?? p.tombol ?? (p.suara ? "[suara]" : p.foto ? `[foto] ${p.caption ?? ""}` : `[${p.jenisLain}]`),
      [label, p.diteruskan ? "diteruskan" : "", p.balasKe ? "membalas kartu" : ""].filter(Boolean).join(", "));
  }
  const hasil = await kirim(pesan);
  cetakBalasan(hasil.balasan);
  return hasil;
}
export const kartuDari = (balasan: Keluar[]) => balasan.filter((b) => b.jenis === "kartu");
export const idDraf = (kartu: Keluar | undefined) => kartu?.tombol[0]?.split(":")[1] ?? null;

export async function tutup() {
  const gagal = temuan.filter((t) => !t.lulus);
  tulis(`\n##### RINGKASAN: ${temuan.length - gagal.length} lulus, ${gagal.length} gagal dari ${temuan.length} pemeriksaan`);
  for (const g of gagal) tulis(`  GAGAL [${g.skenario}] ${g.nama}${g.rinci ? ` :: ${g.rinci}` : ""}`);
  await getDb().sequelize.close();
  if (gagal.length) process.exitCode = 1;
}
