import type { QueryInterface } from "sequelize";
import { kolomTambahanKonteks } from "../models/kolom-konteks";

// Pemilik bisa membalas (geser) satu kartu tertentu saat beberapa kartu menunggu. Pesan masuk
// menyimpan wamid yang dibalas; draf mengingat wamid kartu versi lama supaya balasan ke kartu
// yang sudah diperbarui tetap menunjuk draf yang sama.
const tabel = (tableName: string) => ({ tableName, schema: "public" });

export async function up(db: QueryInterface) {
  await db.sequelize.transaction(async (transaction) => {
    await db.addColumn(tabel("inbox_messages"), "konteks_wa_id", { ...kolomTambahanKonteks.inbox_messages.konteksWaId }, { transaction });
    await db.addColumn(tabel("drafts"), "kartu_wa_lama", { ...kolomTambahanKonteks.drafts.kartuWaLama }, { transaction });
    // Balasan dicocokkan ke kartu terkini atau kartu versi lama milik akun yang sama.
    await db.sequelize.query(
      "CREATE INDEX drafts_kartu_wa_id ON public.drafts (account_id, kartu_wa_id) WHERE kartu_wa_id IS NOT NULL", { transaction });
    await db.sequelize.query("CREATE INDEX drafts_kartu_wa_lama ON public.drafts USING GIN (kartu_wa_lama)", { transaction });
    await db.sequelize.query(`
      CREATE FUNCTION public.catat_kartu_wa_lama() RETURNS trigger
      LANGUAGE plpgsql SET search_path = '' AS $$
      BEGIN
        IF OLD.kartu_wa_id IS NOT NULL AND NEW.kartu_wa_id IS DISTINCT FROM OLD.kartu_wa_id THEN
          NEW.kartu_wa_lama := array_append(OLD.kartu_wa_lama, OLD.kartu_wa_id);
        END IF;
        RETURN NEW;
      END $$`, { transaction });
    await db.sequelize.query(`
      CREATE TRIGGER drafts_catat_kartu_wa_lama BEFORE UPDATE OF kartu_wa_id ON public.drafts
      FOR EACH ROW EXECUTE FUNCTION public.catat_kartu_wa_lama()`, { transaction });
  });
}

export async function down(db: QueryInterface) {
  await db.sequelize.transaction(async (transaction) => {
    await db.sequelize.query("DROP TRIGGER IF EXISTS drafts_catat_kartu_wa_lama ON public.drafts", { transaction });
    await db.sequelize.query("DROP FUNCTION IF EXISTS public.catat_kartu_wa_lama()", { transaction });
    await db.sequelize.query("DROP INDEX IF EXISTS public.drafts_kartu_wa_lama", { transaction });
    await db.sequelize.query("DROP INDEX IF EXISTS public.drafts_kartu_wa_id", { transaction });
    await db.removeColumn(tabel("drafts"), "kartu_wa_lama", { transaction });
    await db.removeColumn(tabel("inbox_messages"), "konteks_wa_id", { transaction });
  });
}
