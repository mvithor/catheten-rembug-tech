import { z } from "zod";
import {
  CaraBayarSchema,
  CaraKirimSchema,
  IdSchema,
  JamSchema,
  JenisDrafSchema,
  JenisRiwayatPesananSchema,
  SatuanMenuSchema,
  StatusBayarSchema,
  StatusDrafSchema,
  StatusPesananSchema,
  SumberPesananSchema,
  TanggalSchema,
  WaktuSchema,
} from "./data";
import { DataDrafSchema } from "./ekstraksi";

const RupiahSchema = z.int().nonnegative();
const HitunganSchema = z.int().nonnegative();
const JumlahPositifSchema = z.int().positive();
export const KapasitasBoxHarianSchema = z.int().min(1).max(10000);
const TeksIsianSchema = z.string().trim().min(1);
const BulanSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export const MAKS_NAMA_MENU_LAIN = 60;
export const MAKS_HARGA_MENU_LAIN = 100_000_000;
const ParameterIdSchema = z.strictObject({ id: IdSchema });

function kolomTanggalUrut({ dari, sampai }: { dari?: string; sampai?: string }) {
  return dari === undefined || sampai === undefined || dari <= sampai;
}

const FilterKosongSchema = z.literal("").transform(() => undefined);
const TanggalQuerySchema = TanggalSchema.or(FilterKosongSchema).optional();
const RentangTanggal = {
  dari: TanggalQuerySchema,
  sampai: TanggalQuerySchema,
};
const PilihanHalamanSchema = z.union([
  JumlahPositifSchema,
  z.string().regex(/^\d+$/).transform(Number).pipe(JumlahPositifSchema),
]);

export const GalatApiSchema = z.strictObject({
  galat: z.string().min(1),
  pesan: z.string().min(1),
});
export const StatusGalatApiSchema = z.literal([400, 401, 403, 404, 409, 413, 415, 429, 500]);

const ItemPesananSchema = z.strictObject({
  // Dipakai mencocokkan revisi walau nama menu sudah diganti.
  menuItemId: IdSchema.nullable().optional(),
  namaMenu: z.string(),
  jumlah: JumlahPositifSchema,
  hargaSatuan: RupiahSchema,
});

export const PesananRingkasSchema = z.strictObject({
  id: IdSchema,
  namaTampil: z.string(),
  tanggalKirim: TanggalSchema,
  jamKirim: JamSchema.nullable(),
  cara: CaraKirimSchema.nullable(),
  alamat: z.string().nullable(),
  status: StatusPesananSchema,
  sumber: SumberPesananSchema,
  item: z.array(ItemPesananSchema),
  totalBox: HitunganSchema,
  total: RupiahSchema,
  dibayar: RupiahSchema,
  sisa: RupiahSchema,
  statusBayar: StatusBayarSchema,
});

export const DrafSchema = z.strictObject({
  id: IdSchema,
  jenis: JenisDrafSchema,
  status: StatusDrafSchema,
  dibuatPada: WaktuSchema,
  sumber: SumberPesananSchema,
  teksAsli: z.string().nullable(),
  mediaUrl: z.string().nullable(),
  data: DataDrafSchema,
  pemeriksaan: z.array(z.strictObject({
    kolom: z.string(),
    lulus: z.boolean(),
    pesan: z.string(),
  })),
  pertanyaan: z.array(z.string()).max(3),
  saran: z.strictObject({ jamKirim: JamSchema.optional() }),
  sasaran: PesananRingkasSchema.nullable(),
  /** Teks tanya untuk pelanggan, dihitung dari data saat ini dan tidak disimpan. */
  teksTanya: z.string().nullable().optional(),
});

export const QueryHariIniSchema = z.strictObject({ tanggal: TanggalQuerySchema });
export const HariIniSchema = z.strictObject({
  tanggal: TanggalSchema,
  pita: z.array(z.strictObject({
    tanggal: TanggalSchema,
    totalBox: HitunganSchema,
    menunggu: HitunganSchema,
  })),
  perluTindakan: z.array(z.strictObject({
    jenis: z.enum(["cek", "tagih", "besok"]),
    judul: z.string(),
    keterangan: z.string(),
    orderId: IdSchema.optional(),
    draftId: IdSchema.optional(),
  })),
  jadwal: z.array(PesananRingkasSchema),
  daftarMasak: z.array(z.strictObject({
    namaMenu: z.string(),
    jumlah: JumlahPositifSchema,
  })),
  pembayaran: z.strictObject({
    nilai: RupiahSchema,
    masuk: RupiahSchema,
    belum: RupiahSchema,
  }),
  perubahan: z.array(z.strictObject({
    keterangan: z.string(),
    waktu: WaktuSchema,
  })),
  /** Batas masak per hari dalam box; null bila tidak dipakai. */
  kapasitasBoxHarian: KapasitasBoxHarianSchema.nullable().optional(),
  /** "box" bila semua item hari itu box, selain itu "box/porsi". */
  kapasitasSatuan: z.enum(["box", "box/porsi"]).optional(),
});

export const RingkasSchema = z.strictObject({ menunggu: HitunganSchema });
export const DaftarDrafSchema = z.strictObject({ draf: z.array(DrafSchema) });

export const UbahDrafSchema = z.strictObject({
  namaPelanggan: TeksIsianSchema.optional(),
  item: z.array(z.union([
    z.strictObject({ menuItemId: IdSchema, jumlah: JumlahPositifSchema }),
    // Menu di luar daftar: nama bebas dan harga dari pemilik.
    z.strictObject({
      menuItemId: z.null(),
      namaMenu: TeksIsianSchema.max(MAKS_NAMA_MENU_LAIN),
      hargaSatuan: z.int().min(1000).max(MAKS_HARGA_MENU_LAIN),
      jumlah: JumlahPositifSchema,
    }),
  ])).optional(),
  pelangganPilihan: z.enum(["sama", "baru"]).optional(),
  tanggalKirim: TanggalSchema.optional(),
  jamKirim: JamSchema.nullable().optional(),
  cara: CaraKirimSchema.nullable().optional(),
  alamat: z.string().nullable().optional(),
  statusBayar: StatusBayarSchema.nullable().optional(),
  nominal: RupiahSchema.nullable().optional(),
  orderId: IdSchema.nullable().optional(),
});

export const DrafDisetujuiSchema = z.strictObject({ orderId: IdSchema.nullable() });
export const TolakDrafSchema = z.strictObject({ alasan: z.string().optional() });
export const DrafDitolakSchema = z.strictObject({ ok: z.literal(true) });

export const QueryDaftarPesananSchema = z.strictObject({
  status: StatusBayarSchema.or(z.literal("semua")).or(FilterKosongSchema).optional(),
  cari: z.string().trim().optional(),
  ...RentangTanggal,
  cara: CaraKirimSchema.or(FilterKosongSchema).optional(),
  hal: PilihanHalamanSchema.default(1),
  per: PilihanHalamanSchema.default(10),
}).refine(kolomTanggalUrut, { path: ["sampai"], error: "Tanggal akhir mendahului tanggal awal." });

export const DaftarPesananSchema = z.strictObject({
  baris: z.array(PesananRingkasSchema),
  total: HitunganSchema,
  jumlahPerStatus: z.strictObject({
    semua: HitunganSchema,
    belumBayar: HitunganSchema,
    dp: HitunganSchema,
    lunas: HitunganSchema,
  }),
});

const PembayaranSchema = z.strictObject({
  jumlah: JumlahPositifSchema,
  cara: CaraBayarSchema.nullable(),
  tanggal: TanggalSchema,
  catatan: z.string().nullable(),
});

export const PesananDetailSchema = PesananRingkasSchema.extend({
  item: z.array(ItemPesananSchema),
  kutipan: z.strictObject({
    teksAsli: z.string(),
    bukti: z.array(z.string()),
  }).nullable(),
  riwayat: z.array(z.strictObject({
    jenis: JenisRiwayatPesananSchema,
    keterangan: z.string(),
    waktu: WaktuSchema,
  })),
  pembayaran: z.array(PembayaranSchema),
  teksTagihan: z.string().nullable(),
});

export const UbahPesananSchema = UbahDrafSchema.extend({ alasan: TeksIsianSchema });
export const CatatPembayaranSchema = PembayaranSchema.partial({ cara: true, catatan: true });

/** Panjang alasan batal maksimum. Kosong dianggap tanpa alasan. */
export const MAKS_ALASAN_BATAL = 200;
export const BatalPesananSchema = z.strictObject({
  alasan: z.string().trim().max(MAKS_ALASAN_BATAL).optional(),
});
export const PesananDibatalkanSchema = z.strictObject({
  pesanan: PesananRingkasSchema,
  /** Pembayaran yang sudah tercatat. Tidak dihapus; pemilik mengembalikannya di luar aplikasi. */
  perluDikembalikan: RupiahSchema,
  /** True bila pesanan sudah batal sebelum permintaan ini (kirim ulang). */
  sudahBatal: z.boolean(),
});

export const QueryPenjualanSchema = z.strictObject({
  bulan: BulanSchema.or(FilterKosongSchema).optional(),
});
export const PenjualanSchema = z.strictObject({
  penjualan: RupiahSchema,
  uangMasuk: RupiahSchema,
  belumDibayar: RupiahSchema,
  jumlahPesanan: HitunganSchema,
  jumlahBox: HitunganSchema,
  bulanLalu: RupiahSchema,
  grafik: z.array(z.strictObject({
    bulan: BulanSchema,
    nilai: RupiahSchema,
  })),
  tagihanTerbesar: z.array(PesananRingkasSchema),
  menuTerlaris: z.array(z.strictObject({
    namaMenu: z.string(),
    jumlah: HitunganSchema,
    nilai: RupiahSchema,
  })),
  pelangganTerbesar: z.array(z.strictObject({
    nama: z.string(),
    pesanan: HitunganSchema,
    nilai: RupiahSchema,
  })),
});

export const QueryPelangganSchema = z.strictObject({ cari: z.string().trim().optional() });
export const PelangganSchema = z.strictObject({
  id: IdSchema,
  nama: z.string(),
  namaLain: z.array(z.string()).optional(),
  alamat: z.string().nullable(),
  telepon: z.string().nullable(),
  pesanan: HitunganSchema,
  nilai: RupiahSchema,
  belumLunas: RupiahSchema,
});
export const DaftarPelangganSchema = z.strictObject({ baris: z.array(PelangganSchema) });
export const UbahPelangganSchema = z.strictObject({
  nama: TeksIsianSchema,
  namaLain: z.array(TeksIsianSchema),
  telepon: PelangganSchema.shape.telepon,
  alamat: PelangganSchema.shape.alamat,
}).partial();

export const SimpanMenuSchema = z.strictObject({
  nama: TeksIsianSchema,
  harga: RupiahSchema,
  satuan: SatuanMenuSchema,
  alias: z.array(TeksIsianSchema),
  isi: z.string().nullable().optional(),
  aktif: z.boolean(),
});
export const MenuSchema = SimpanMenuSchema.extend({
  id: IdSchema,
  isi: z.string().nullable(),
});
export const DaftarMenuSchema = z.strictObject({ baris: z.array(MenuSchema) });

/** Panjang teks maksimum untuk Tambah dari web. */
export const MAKS_TEKS_TAMBAH = 2000;
export const TambahSchema = z.strictObject({
  teks: z.string()
    .max(MAKS_TEKS_TAMBAH, `Teks terlalu panjang. Maksimal ${MAKS_TEKS_TAMBAH} karakter.`)
    .refine((teks) => teks.trim().length > 0, "Isi teks pesanan."),
});
export const DrafDitambahSchema = z.strictObject({ draftId: IdSchema });

export const IsiEksporSchema = z.enum(["pesanan", "masak", "bayar"]);
export const QueryEksporSchema = z.strictObject({
  ...RentangTanggal,
  isi: z.string()
    .transform((isi) => isi.split(","))
    .pipe(z.array(IsiEksporSchema).min(1).max(3))
    .refine((isi) => new Set(isi).size === isi.length, "Pilih tiap lembar paling banyak sekali."),
}).refine(kolomTanggalUrut, { path: ["sampai"], error: "Tanggal akhir mendahului tanggal awal." });

export const TipeMediaEkspor = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
export const BerkasEksporSchema = z.instanceof(Blob).refine((berkas) => berkas.type === TipeMediaEkspor);

export const UbahPengaturanSchema = z.strictObject({
  namaUsaha: TeksIsianSchema,
  namaPemilik: TeksIsianSchema,
  kota: z.string().nullable(),
  /** Batas masak per hari dalam box; null = tidak dipakai. Tidak dikirim = tidak berubah. */
  kapasitasBoxHarian: KapasitasBoxHarianSchema.nullable().optional(),
});
export const PengaturanSchema = UbahPengaturanSchema.extend({
  demo: z.boolean(),
  akunDemo: z.boolean().optional(),
  nomorCatheten: z.string().nullable().optional(),
  nomorPemilik: z.string().nullable().optional(),
  sambungan: z.strictObject({ whatsapp: z.boolean() }),
});

export const QueryMasukTautanSchema = z.strictObject({ t: TeksIsianSchema });
export const MasukDemoSchema = z.strictObject({ kode: TeksIsianSchema });

export type GalatApi = z.infer<typeof GalatApiSchema>;
export type StatusGalatApi = z.infer<typeof StatusGalatApiSchema>;
export type PesananRingkas = z.infer<typeof PesananRingkasSchema>;
export type Draf = z.infer<typeof DrafSchema>;
export type QueryHariIni = z.infer<typeof QueryHariIniSchema>;
export type HariIni = z.infer<typeof HariIniSchema>;
export type Ringkas = z.infer<typeof RingkasSchema>;
export type DaftarDraf = z.infer<typeof DaftarDrafSchema>;
export type UbahDraf = z.infer<typeof UbahDrafSchema>;
export type DrafDisetujui = z.infer<typeof DrafDisetujuiSchema>;
export type TolakDraf = z.infer<typeof TolakDrafSchema>;
export type DrafDitolak = z.infer<typeof DrafDitolakSchema>;
export type QueryDaftarPesanan = z.infer<typeof QueryDaftarPesananSchema>;
export type DaftarPesanan = z.infer<typeof DaftarPesananSchema>;
export type PesananDetail = z.infer<typeof PesananDetailSchema>;
export type UbahPesanan = z.infer<typeof UbahPesananSchema>;
export type CatatPembayaran = z.infer<typeof CatatPembayaranSchema>;
export type BatalPesanan = z.infer<typeof BatalPesananSchema>;
export type PesananDibatalkan = z.infer<typeof PesananDibatalkanSchema>;
export type QueryPenjualan = z.infer<typeof QueryPenjualanSchema>;
export type Penjualan = z.infer<typeof PenjualanSchema>;
export type QueryPelanggan = z.infer<typeof QueryPelangganSchema>;
export type Pelanggan = z.infer<typeof PelangganSchema>;
export type DaftarPelanggan = z.infer<typeof DaftarPelangganSchema>;
export type UbahPelanggan = z.infer<typeof UbahPelangganSchema>;
export type SimpanMenu = z.infer<typeof SimpanMenuSchema>;
export type Menu = z.infer<typeof MenuSchema>;
export type DaftarMenu = z.infer<typeof DaftarMenuSchema>;
export type Tambah = z.infer<typeof TambahSchema>;
export type DrafDitambah = z.infer<typeof DrafDitambahSchema>;
export type IsiEkspor = z.infer<typeof IsiEksporSchema>;
export type QueryEkspor = z.infer<typeof QueryEksporSchema>;
export type BerkasEkspor = z.infer<typeof BerkasEksporSchema>;
export type UbahPengaturan = z.infer<typeof UbahPengaturanSchema>;
export type Pengaturan = z.infer<typeof PengaturanSchema>;
export type QueryMasukTautan = z.infer<typeof QueryMasukTautanSchema>;
export type MasukDemo = z.infer<typeof MasukDemoSchema>;

export const kontrakWeb = {
  "GET hari-ini": { query: QueryHariIniSchema, keluaran: HariIniSchema },
  "GET ringkas": { keluaran: RingkasSchema },
  "GET draf": { keluaran: DaftarDrafSchema },
  "PATCH draf/:id": { parameter: ParameterIdSchema, body: UbahDrafSchema, keluaran: DrafSchema },
  "POST draf/:id/setujui": { parameter: ParameterIdSchema, keluaran: DrafDisetujuiSchema },
  "POST draf/:id/tolak": { parameter: ParameterIdSchema, body: TolakDrafSchema, keluaran: DrafDitolakSchema },
  "GET pesanan": { query: QueryDaftarPesananSchema, keluaran: DaftarPesananSchema },
  "GET pesanan/:id": { parameter: ParameterIdSchema, keluaran: PesananDetailSchema },
  "PATCH pesanan/:id": { parameter: ParameterIdSchema, body: UbahPesananSchema, keluaran: PesananRingkasSchema },
  "POST pesanan/:id/pembayaran": {
    parameter: ParameterIdSchema,
    body: CatatPembayaranSchema,
    keluaran: PesananRingkasSchema,
  },
  "POST pesanan/:id/batal": {
    parameter: ParameterIdSchema,
    body: BatalPesananSchema,
    keluaran: PesananDibatalkanSchema,
  },
  "POST pesanan/:id/selesai": { parameter: ParameterIdSchema, keluaran: PesananRingkasSchema },
  "GET penjualan": { query: QueryPenjualanSchema, keluaran: PenjualanSchema },
  "GET pelanggan": { query: QueryPelangganSchema, keluaran: DaftarPelangganSchema },
  "PATCH pelanggan/:id": { parameter: ParameterIdSchema, body: UbahPelangganSchema, keluaran: PelangganSchema },
  "GET menu": { keluaran: DaftarMenuSchema },
  "POST menu": { body: SimpanMenuSchema, keluaran: MenuSchema },
  "PATCH menu/:id": { parameter: ParameterIdSchema, body: SimpanMenuSchema, keluaran: MenuSchema },
  "POST tambah": { body: TambahSchema, keluaran: DrafDitambahSchema },
  "GET ekspor.xlsx": { query: QueryEksporSchema, keluaran: BerkasEksporSchema },
  "GET pengaturan": { keluaran: PengaturanSchema },
  "PATCH pengaturan": { body: UbahPengaturanSchema, keluaran: PengaturanSchema },
} as const;
