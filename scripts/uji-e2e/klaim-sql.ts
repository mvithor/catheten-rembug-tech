// Klaim nyata di Postgres lokal: jendela tenang 8 dtk, batas tunggu maksimal 20 dtk per nomor efektif.
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/db";
import { klaimPesanMasuk } from "@/lib/layanan/pesan-masuk";
import { siapkanLingkungan } from "./alat";
siapkanLingkungan();
const db = () => getDb().sequelize;
let lulus = 0, gagal = 0;
const cek = (n: string, ok: boolean, d = "") => { if (ok) lulus++; else gagal++; console.log(`${ok ? "LULUS" : "GAGAL"} ${n} ${d}`); };
async function akun() { const [[r]] = await db().query("SELECT id FROM accounts LIMIT 1") as [{ id: string }[], unknown]; return r.id; }
async function bersih() { await db().query("DELETE FROM inbox_messages"); }
async function pesan(a: string, umur: number, isi: string, nomor = "6281200000001") {
  const id = randomUUID();
  await db().query(`INSERT INTO inbox_messages (id, account_id, event_id, wa_message_id, sumber, tipe, isi, nomor_pengirim, diterima_pada, status, percobaan, created_at, updated_at)
    VALUES ($1,$2,$3,$3,'whatsapp','teks',$4,$5, now() - make_interval(secs => $6), 'baru', 0, now() - make_interval(secs => $6), now())`,
    { bind: [id, a, `ev-${id}`, isi, nomor, umur] });
  return id;
}
const diklaim = async () => (await klaimPesanMasuk()).flatMap((k) => k.pesan.map((p) => p.isi));
async function utama() {
  const a = await akun();
  // 1. rentetan tiap 5 dtk: umur 15,10,5,0 -> belum (tertua 15 < 20, terbaru 0 < 8)
  await bersih(); for (const u of [15, 10, 5, 0]) await pesan(a, u, `r${u}`);
  cek("rentetan 15 dtk belum diklaim", (await diklaim()).length === 0);
  // umur 20.5,15.5,10.5,5.5,0.5 -> batas maksimal; klaim hanya >=8
  await bersih(); for (const u of [20.5, 15.5, 10.5, 5.5, 0.5]) await pesan(a, u, `r${u}`);
  const r = await diklaim(); cek("rentetan >20 dtk diklaim, hanya umur >=8", JSON.stringify(r) === JSON.stringify(["r20.5", "r15.5", "r10.5"]), JSON.stringify(r));
  // 2. pesan tunggal tetap menunggu 8 dtk
  await bersih(); await pesan(a, 5, "tunggal");
  cek("pesan tunggal 5 dtk menunggu", (await diklaim()).length === 0);
  await bersih(); await pesan(a, 8.5, "tunggal");
  cek("pesan tunggal 8,5 dtk diklaim", (await diklaim()).length === 1);
  // 3. ya segar tidak ikut saat batas maksimal
  await bersih(); await pesan(a, 25, "Bu Rina pesan paket A 20"); await pesan(a, 6, "jam 10"); await pesan(a, 1, "ya");
  const y = await diklaim(); cek("'ya' segar tidak ikut diklaim", !y.includes("ya") && y.includes("Bu Rina pesan paket A 20"), JSON.stringify(y));
  // 4. dua nomor tidak saling menarik
  await bersih(); await pesan(a, 30, "nomor A lama", "6281200000001"); await pesan(a, 1, "nomor B segar", "6281200000002");
  const d = await diklaim(); cek("nomor lain tidak ditarik", JSON.stringify(d) === JSON.stringify(["nomor A lama"]), JSON.stringify(d));
  // 4b. percobaan ulang lama (diproses) tidak menarik nomor lain
  await bersih(); const lama = await pesan(a, 40, "ulang A", "6281200000001");
  await db().query("UPDATE inbox_messages SET status='diproses', percobaan=1 WHERE id=$1", { bind: [lama] });
  await pesan(a, 2, "segar B", "6281200000002");
  const u = await diklaim(); cek("retry lama tidak menarik pesan segar nomor lain", JSON.stringify(u) === JSON.stringify(["ulang A"]), JSON.stringify(u));
  // 5. tiga potongan <8 dtk tetap satu kelompok
  await bersih(); for (const [u, t] of [[12, "Bu Rina"], [10, "paket A 20"], [8.5, "minggu jam 10"]] as const) await pesan(a, u, t);
  const k = await klaimPesanMasuk(); cek("tiga potongan satu kelompok", k.length === 1 && k[0].pesan.length === 3, `${k.length}/${k[0]?.pesan.length}`);
  await bersih(); await getDb().sequelize.close();
  console.log(`klaim SQL: ${lulus} lulus, ${gagal} gagal`); process.exitCode = gagal ? 1 : 0;
}
utama().catch((e) => { console.error(e); process.exitCode = 1; });
