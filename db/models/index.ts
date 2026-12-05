import { DataTypes, type Model, type ModelAttributes, type Optional, type Sequelize } from "sequelize";
import type {
  CaraBayar,
  CaraKirim,
  Draf,
  DataDraf,
  JenisDraf,
  JenisRiwayatPesanan,
  PesananDetail,
  SatuanMenu,
  StatusDraf,
  StatusPesanan,
  StatusPesanMasuk,
  SumberPesanan,
  SumberPesanMasuk,
  TipePesanMasuk,
  TujuanAi,
} from "../../lib/kontrak";
import { kolomTabel } from "./kolom-k1";
import { kolomTabelNomor, kolomTambahanNomor } from "./kolom-nomor";
import { kolomTambahanKapasitas } from "./kolom-kapasitas";
import { kolomTambahanKonteks } from "./kolom-konteks";
import { JenisDrafSchema } from "../../lib/kontrak/data";

// Kolom model = skema G1 ditambah kolom dari migrasi sesudahnya.
const kolomModel = {
  ...kolomTabel,
  ...kolomTabelNomor,
  accounts: { ...kolomTabel.accounts, ...kolomTambahanKapasitas.accounts },
  drafts: {
    ...kolomTabel.drafts,
    ...kolomTambahanNomor.drafts,
    ...kolomTambahanKonteks.drafts,
    jenis: { ...kolomTabel.drafts.jenis, type: DataTypes.ENUM(...JenisDrafSchema.options) },
  },
  inbox_messages: { ...kolomTabel.inbox_messages, ...kolomTambahanNomor.inbox_messages, ...kolomTambahanKonteks.inbox_messages },
};

type KolomUmum = { id: string; createdAt: Date; updatedAt: Date };
type ModelTabel<Kolom, Default extends keyof Kolom = never> = Model<
  KolomUmum & Kolom,
  Partial<KolomUmum> & Optional<Kolom, Default>
>;

export type Account = ModelTabel<{
  namaUsaha: string;
  namaPemilik: string;
  nomorWa: string;
  kota: string | null;
  demo: boolean;
  kapasitasBoxHarian: number | null;
}, "demo" | "kapasitasBoxHarian">;

export type MenuItem = ModelTabel<{
  accountId: string;
  nama: string;
  alias: string[];
  harga: number;
  satuan: SatuanMenu;
  isi: string | null;
  aktif: boolean;
}, "alias" | "aktif">;

export type Customer = ModelTabel<{
  accountId: string;
  nama: string;
  namaLain: string[];
  telepon: string | null;
  alamat: string | null;
}, "namaLain">;

export type InboxMessage = ModelTabel<{
  accountId: string;
  eventId: string;
  waMessageId: string | null;
  sumber: SumberPesanMasuk;
  tipe: TipePesanMasuk;
  isi: string | null;
  transkrip: string | null;
  mediaUrl: string | null;
  status: StatusPesanMasuk;
  percobaan: number;
  galat: string | null;
  diterimaPada: Date;
  draftId: string | null;
  nomorPengirim: string | null;
  konteksWaId: string | null;
}, "percobaan" | "nomorPengirim" | "konteksWaId">;

export type Draft = ModelTabel<{
  accountId: string;
  jenis: JenisDraf;
  status: StatusDraf;
  data: DataDraf;
  pemeriksaan: Draf["pemeriksaan"];
  pertanyaan: string[];
  orderId: string | null;
  kartuWaId: string | null;
  disetujuiPada: Date | null;
  ditolakPada: Date | null;
  alasanTolak: string | null;
  nomorWa: string | null;
  kartuWaLama: string[];
}, "pemeriksaan" | "pertanyaan" | "nomorWa" | "kartuWaLama">;

export type AccountNumber = ModelTabel<{
  accountId: string;
  nomorWa: string;
  label: string | null;
}, "label">;

export type Order = ModelTabel<{
  accountId: string;
  customerId: string | null;
  namaTampil: string;
  tanggalKirim: string;
  jamKirim: string | null;
  cara: CaraKirim | null;
  alamat: string | null;
  status: StatusPesanan;
  total: number;
  sumber: SumberPesanan;
  kutipan: PesananDetail["kutipan"];
  catatan: string | null;
}, "namaTampil">;

export type OrderItem = ModelTabel<{
  accountId: string;
  orderId: string;
  menuItemId: string | null;
  namaMenu: string;
  jumlah: number;
  hargaSatuan: number;
}>;

export type OrderEvent = ModelTabel<{
  accountId: string;
  orderId: string;
  draftId: string | null;
  jenis: JenisRiwayatPesanan;
  keterangan: string;
  sebelum: Record<string, unknown> | null;
  sesudah: Record<string, unknown> | null;
}>;

export type Payment = ModelTabel<{
  accountId: string;
  orderId: string;
  jumlah: number;
  cara: CaraBayar | null;
  tanggal: string;
  catatan: string | null;
  draftId: string | null;
}>;

export type LoginToken = ModelTabel<{
  accountId: string;
  tokenHash: string;
  berlakuSampai: Date;
}>;

export type AiCall = ModelTabel<{
  accountId: string | null;
  draftId: string | null;
  model: string;
  tujuan: TujuanAi;
  latensiMs: number;
  tokenMasuk: number | null;
  tokenKeluar: number | null;
  berhasil: boolean;
  galat: string | null;
}>;

export function siapkanModel(sequelize: Sequelize) {
  function buatModel<M extends Model>(nama: string, tableName: keyof typeof kolomModel) {
    // Sequelize mengisi nama kolom pada tiap definisi atribut saat model didaftarkan.
    const atribut = Object.fromEntries(Object.entries(kolomModel[tableName])
      .map(([kunci, aturan]) => [kunci, { ...aturan }]));
    return sequelize.define<M>(nama, atribut as ModelAttributes<M>, {
      tableName,
      schema: "public",
      underscored: true,
    });
  }

  const Account = buatModel<Account>("Account", "accounts");
  const MenuItem = buatModel<MenuItem>("MenuItem", "menu_items");
  const Customer = buatModel<Customer>("Customer", "customers");
  const InboxMessage = buatModel<InboxMessage>("InboxMessage", "inbox_messages");
  const Draft = buatModel<Draft>("Draft", "drafts");
  const Order = buatModel<Order>("Order", "orders");
  const OrderItem = buatModel<OrderItem>("OrderItem", "order_items");
  const OrderEvent = buatModel<OrderEvent>("OrderEvent", "order_events");
  const Payment = buatModel<Payment>("Payment", "payments");
  const LoginToken = buatModel<LoginToken>("LoginToken", "login_tokens");
  const AiCall = buatModel<AiCall>("AiCall", "ai_calls");
  const AccountNumber = buatModel<AccountNumber>("AccountNumber", "account_numbers");

  // Kunci asing, termasuk pasangan account_id, dikelola oleh migrasi.
  const akun = { foreignKey: "accountId", constraints: false };
  Account.hasMany(MenuItem, { ...akun, as: "menu" });
  Account.hasMany(Customer, { ...akun, as: "pelanggan" });
  Account.hasMany(InboxMessage, { ...akun, as: "pesanMasuk" });
  Account.hasMany(Draft, { ...akun, as: "draf" });
  Account.hasMany(Order, { ...akun, as: "pesanan" });
  Account.hasMany(LoginToken, { ...akun, as: "token" });
  Account.hasMany(AiCall, { ...akun, as: "panggilanAi" });
  Account.hasMany(AccountNumber, { ...akun, as: "nomor" });

  const pelanggan = { foreignKey: "customerId", constraints: false };
  Customer.hasMany(Order, { ...pelanggan, as: "pesanan" });
  Order.belongsTo(Customer, { ...pelanggan, as: "pelanggan" });

  const pesanan = { foreignKey: "orderId", constraints: false };
  Order.hasMany(OrderItem, { ...pesanan, as: "item" });
  Order.hasMany(OrderEvent, { ...pesanan, as: "riwayat" });
  Order.hasMany(Payment, { ...pesanan, as: "pembayaran" });
  Draft.belongsTo(Order, { ...pesanan, as: "pesanan" });

  OrderItem.belongsTo(MenuItem, { foreignKey: "menuItemId", constraints: false, as: "menu" });
  const draf = { foreignKey: "draftId", constraints: false };
  Draft.hasMany(InboxMessage, { ...draf, as: "pesan" });
  OrderEvent.belongsTo(Draft, { ...draf, as: "draf" });
  Payment.belongsTo(Draft, { ...draf, as: "draf" });

  return { Account, MenuItem, Customer, InboxMessage, Draft, Order, OrderItem, OrderEvent, Payment, LoginToken, AiCall, AccountNumber };
}

export type ModelDb = ReturnType<typeof siapkanModel>;
