// Pagar "ya" sebelum kartu, nyata di Postgres lokal: klaim + penyapu dengan penangan pencatat (tanpa AI).
// Kasus bukti Neon: 1a "ya" saat AI membaca batal, 1b "ya" saat AI membaca koreksi, 1c kartu dikirim ulang;
// ditambah "ya" sah setelah kartu terkirim, dan pencatatan kartuWaId menggeser updated_at draf.
import { randomUUID } from "node:crypto";
import { getDb, kueriAkun } from "@/lib/db";
import { sapuPesanMasuk } from "@/lib/proses/penyapu";
import { cek, PEMILIK, siapkanLingkungan, skenario, tutup } from "./alat";

siapkanLingkungan();
const db = () => getDb().sequelize;
const satu = async <T>(sql: string, bind: unknown[] = []) => ((await db().query(sql, { bind }))[0] as T[])[0];

async function kasus(nama: string, draf: string, umur: { dibuat: number; diperbarui: number; ya: number }, harap: "ditunda" | "diputus") {
  skenario(nama);
  await db().query("UPDATE inbox_messages SET status='selesai' WHERE status IN ('baru','diproses')");
  await db().query("UPDATE drafts SET created_at = now() - make_interval(secs => $2), updated_at = now() - make_interval(secs => $3) WHERE id = $1",
    { bind: [draf, umur.dibuat, umur.diperbarui] });
  const { account_id: akun } = await satu<{ account_id: string }>("SELECT account_id FROM drafts WHERE id=$1", [draf]);
  const id = randomUUID();
  await db().query(`INSERT INTO inbox_messages (id, account_id, event_id, wa_message_id, sumber, tipe, isi, nomor_pengirim, diterima_pada, status, percobaan, created_at, updated_at)
    VALUES ($1,$2,$3,$3,'whatsapp','teks','ya',$4, now() - make_interval(secs => $5), 'baru', 0, now() - make_interval(secs => $5), now())`,
    { bind: [id, akun, `ev-${id}`, PEMILIK, umur.ya] });
  const dipanggil: string[] = [];
  await sapuPesanMasuk({
    aksi_draf: async (_k, r) => { dipanggil.push(`aksi:${r.aksi}:${r.draftId === draf}`); },
    putusan_ditunda: async () => { dipanggil.push("ditunda"); },
  });
  const harapan = harap === "ditunda" ? ["ditunda"] : ["aksi:setujui:true"];
  cek(`${nama}: ${harap}`, JSON.stringify(dipanggil) === JSON.stringify(harapan), JSON.stringify(dipanggil));
}

async function utama() {
  const daftar = (await db().query("SELECT id FROM drafts WHERE status='menunggu' ORDER BY created_at DESC"))[0] as { id: string }[];
  const draf = daftar[0].id;
  await db().query("UPDATE drafts SET status='ditolak', ditolak_pada=now() WHERE status='menunggu' AND id <> $1", { bind: [draf] });
  await db().query("UPDATE drafts SET kartu_wa_id = 'wamid.kartu-uji', nomor_wa = $2 WHERE id = $1", { bind: [draf, PEMILIK] });

  // AI membaca 3-5 dtk: draf batal bercap waktu awal (sebelum AI), kartu tercatat terkirim sesudahnya.
  await kasus("1a batal: \"ya\" di tengah bacaan AI", draf, { dibuat: 30, ya: 27, diperbarui: 25 }, "ditunda");
  await kasus("1b koreksi jam 11 atas kartu jam 09.00: \"ya\" di tengah bacaan koreksi", draf, { dibuat: 300, ya: 28, diperbarui: 24 }, "ditunda");
  await kasus("1c kartu gagal lalu dikirim ulang: \"ya\" 100 ms setelah draf disimpan", draf, { dibuat: 30, ya: 29.9, diperbarui: 9 }, "ditunda");
  await kasus("\"ya\" sah setelah kartu terkirim", draf, { dibuat: 60, diperbarui: 30, ya: 20 }, "diputus");

  skenario("Pencatatan kartuWaId menggeser updated_at draf (jalur kirimKartu)");
  await db().query("UPDATE drafts SET updated_at = now() - interval '60 seconds' WHERE id=$1", { bind: [draf] });
  const { account_id: akun } = await satu<{ account_id: string }>("SELECT account_id FROM drafts WHERE id=$1", [draf]);
  await kueriAkun(akun).draf.update({ kartuWaId: "wamid.kartu-baru" }, { where: { id: draf, status: "menunggu" } });
  const { umur } = await satu<{ umur: number }>("SELECT extract(epoch FROM now() - updated_at)::float AS umur FROM drafts WHERE id=$1", [draf]);
  cek("updated_at draf bergeser ke waktu kartu tercatat", umur < 5, `umur=${umur}`);
  await db().query("UPDATE inbox_messages SET status='selesai' WHERE status IN ('baru','diproses')");
  await tutup();
}
utama().catch((e) => { console.error("berhenti:", e instanceof Error ? e.stack : e); process.exitCode = 1; });
