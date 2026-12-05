export interface BarisKartuPesanan {
  kunci: string;
  label: string;
  nilai: string;
  perluDicek?: string;
}

export interface DataKartuPesanan {
  id: string;
  judul: string;
  subjudul: string;
  badgeDicek: string;
  baris: BarisKartuPesanan[];
  pilihanJam?: string[];
  pilihanEditLabel?: string;
}

export interface SegmenTeks {
  teks: string;
  stabilo?: boolean;
  coret?: boolean;
  kunciBaris?: string;
}

export interface TabContohItem {
  id: "voice" | "foto" | "chat";
  labelTab: string;
  inisial: string;
  namaPengirim: string;
  infoMasuk: string;
  jenis: "voice" | "foto" | "chat";
  durasiSuara?: string;
  barGelombang?: number[];
  transkrip?: SegmenTeks[];
  catatanBawah: string;
  barisNota?: { teks: string; stabilo?: boolean }[];
  pesanChat?: { jam: string; segmen: SegmenTeks[] }[];
  kartu: DataKartuPesanan;
}

export const DATA_HERO_BU_RATNA: {
  inisial: string;
  nama: string;
  info: string;
  segmen: SegmenTeks[];
  kartu: DataKartuPesanan;
} = {
  inisial: "BR",
  nama: "Bu Ratna",
  info: "Diteruskan ke CATHETEN, 09.12",
  segmen: [
    { teks: "Bu, mau pesan nasi box buat arisan ya. " },
    { teks: "Ayam bakar", stabilo: true, kunciBaris: "menu" },
    { teks: " " },
    { teks: "30 box", stabilo: true, kunciBaris: "jumlah" },
    { teks: ", " },
    { teks: "Sabtu tgl 12", stabilo: true, kunciBaris: "tanggal" },
    { teks: ", " },
    { teks: "diantar jam 11", stabilo: true, kunciBaris: "cara" },
    { teks: " ke " },
    { teks: "Perum Griya Asri C7", stabilo: true, kunciBaris: "alamat" },
    { teks: ". " },
    { teks: "DP dulu 500 ribu", stabilo: true, kunciBaris: "bayar" },
    { teks: " ya bu, sisanya pas antar." },
  ],
  kartu: {
    id: "hero-bu-ratna",
    judul: "Pesanan baru dari Bu Ratna",
    subjudul: "Belum masuk jadwal",
    badgeDicek: "1 perlu dicek",
    baris: [
      { kunci: "menu", label: "Menu", nilai: "Ayam bakar", perluDicek: "Madu atau kecap?" },
      { kunci: "jumlah", label: "Jumlah", nilai: "30 box" },
      { kunci: "tanggal", label: "Tanggal", nilai: "Sabtu, 12 Des" },
      { kunci: "cara", label: "Cara dan jam", nilai: "Kirim, 11.00" },
      { kunci: "alamat", label: "Alamat", nilai: "Perum Griya Asri C7" },
      { kunci: "bayar", label: "Bayar", nilai: "DP Rp500.000" },
    ],
    pilihanEditLabel: "Pilih varian Ayam bakar",
    pilihanJam: ["Ayam bakar madu", "Ayam bakar kecap"],
  },
};

export const TAB_CONTOH_PESANAN: TabContohItem[] = [
  {
    id: "voice",
    labelTab: "Voice note Jawa",
    inisial: "S",
    namaPengirim: "Sri",
    infoMasuk: "Voice note 0.18, diteruskan 10.41",
    jenis: "voice",
    durasiSuara: "0.18",
    barGelombang: [32, 58, 42, 84, 62, 92, 46, 78, 52, 88, 66, 36, 70, 48, 82, 56, 40, 68, 46, 74, 50, 60, 38, 54],
    transkrip: [
      { teks: "Mbak, iki Sri. Aku pesen " },
      { teks: "nasi kuning", stabilo: true },
      { teks: " " },
      { teks: "selawe box", stabilo: true },
      { teks: " nggo syukuran, " },
      { teks: "Minggu tanggal telulas", stabilo: true },
      { teks: ". " },
      { teks: "Tak jupuk dhewe sore", stabilo: true },
      { teks: " yo. " },
      { teks: "Bayare mengko wae pas njupuk", stabilo: true },
      { teks: "." },
    ],
    catatanBawah: "Teks hasil dengar ditampilkan agar bisa dicek. Sudah diuji internal tim dengan 10 rekaman berbahasa Jawa dan Indonesia.",
    kartu: {
      id: "contoh-sri",
      judul: "Pesanan baru dari Sri",
      subjudul: "Belum masuk jadwal",
      badgeDicek: "1 perlu dicek",
      baris: [
        { kunci: "menu", label: "Menu", nilai: "Nasi kuning" },
        { kunci: "jumlah", label: "Jumlah", nilai: '25 box, dari "selawe"' },
        { kunci: "tanggal", label: "Tanggal", nilai: "Minggu, 13 Des" },
        { kunci: "cara", label: "Cara dan jam", nilai: "Ambil, sore", perluDicek: "Jam belum pasti" },
        { kunci: "alamat", label: "Alamat", nilai: "Tidak perlu" },
        { kunci: "bayar", label: "Bayar", nilai: "Saat ambil" },
      ],
      pilihanEditLabel: "Tetapkan jam ambil sore",
      pilihanJam: ["Ambil, 15.00", "Ambil, 16.00", "Ambil, 17.00"],
    },
  },
  {
    id: "foto",
    labelTab: "Foto nota",
    inisial: "PH",
    namaPengirim: "Pak Hendra",
    infoMasuk: "Foto nota tulisan tangan, diteruskan 11.05",
    jenis: "foto",
    barisNota: [
      { teks: "Titipan pesanan Pak Hendra" },
      { teks: "Nasi kotak ayam kremes : 40 box", stabilo: true },
      { teks: "Buat Jumat 18 Des, jam 12 siang", stabilo: true },
      { teks: "Kirim ke Jl. Kaliurang Km 7", stabilo: true },
      { teks: "Sudah DP 400 ribu", stabilo: true },
    ],
    catatanBawah: "Teks dibaca dari foto nota agar tetap mudah dicocokkan dengan tulisan asli.",
    kartu: {
      id: "contoh-hendra",
      judul: "Pesanan baru dari Pak Hendra",
      subjudul: "Belum masuk jadwal",
      badgeDicek: "1 perlu dicek",
      baris: [
        { kunci: "menu", label: "Menu", nilai: "Ayam kremes" },
        { kunci: "jumlah", label: "Jumlah", nilai: "40 box" },
        { kunci: "tanggal", label: "Tanggal", nilai: "Jumat, 18 Des" },
        { kunci: "cara", label: "Cara dan jam", nilai: "Kirim, 12.00" },
        { kunci: "alamat", label: "Alamat", nilai: "Jl. Kaliurang Km 7", perluDicek: "Nomor rumah belum ada" },
        { kunci: "bayar", label: "Bayar", nilai: "DP Rp400.000" },
      ],
      pilihanEditLabel: "Lengkapi alamat kirim",
      pilihanJam: ["Jl. Kaliurang Km 7 No. 14", "Jl. Kaliurang Km 7 (Gang Melati)"],
    },
  },
  {
    id: "chat",
    labelTab: "Chat berubah",
    inisial: "BW",
    namaPengirim: "Bu Wulan",
    infoMasuk: "3 chat beruntun, diteruskan 14.20",
    jenis: "chat",
    pesanChat: [
      {
        jam: "14.12",
        segmen: [
          { teks: "Mbak, pesan " },
          { teks: "Snack Box", stabilo: true },
          { teks: " " },
          { teks: "25 box", coret: true },
          { teks: " untuk " },
          { teks: "Kamis tgl 17", coret: true },
          { teks: " pagi ya." },
        ],
      },
      {
        jam: "14.15",
        segmen: [
          { teks: "Eh maaf mbak, jadinya " },
          { teks: "35 box", stabilo: true },
          { teks: " ya, diundur ke " },
          { teks: "Sabtu tgl 19", stabilo: true },
          { teks: " " },
          { teks: "jam 09.00", stabilo: true },
          { teks: "." },
        ],
      },
      {
        jam: "14.18",
        segmen: [
          { teks: "Diambil sendiri", stabilo: true },
          { teks: " ke dapur. " },
          { teks: "Lunas Rp525.000", stabilo: true },
          { teks: " nanti sore." },
        ],
      },
    ],
    catatanBawah: "Perubahan di chat terbaru dipakai, sedangkan pesan awal tetap terlihat untuk dicek.",
    kartu: {
      id: "contoh-wulan",
      judul: "Pesanan baru dari Bu Wulan",
      subjudul: "Belum masuk jadwal",
      badgeDicek: "1 perlu dicek",
      baris: [
        { kunci: "menu", label: "Menu", nilai: "Snack Box" },
        { kunci: "jumlah", label: "Jumlah", nilai: "35 box (sebelumnya 25)" },
        { kunci: "tanggal", label: "Tanggal", nilai: "Sabtu, 19 Des" },
        { kunci: "cara", label: "Cara dan jam", nilai: "Ambil, 09.00" },
        { kunci: "alamat", label: "Alamat", nilai: "Tidak perlu" },
        { kunci: "bayar", label: "Bayar", nilai: "Lunas Rp525.000", perluDicek: "Bukti transfer belum dikirim" },
      ],
      pilihanEditLabel: "Sesuaikan status bayar",
      pilihanJam: ["Belum bayar (janji sore)", "Lunas (sudah dicek)"],
    },
  },
];

export const ITEM_TANYA_JAWAB = [
  {
    id: "salah-baca",
    tanya: "Bagaimana kalau AI salah baca?",
    jawab:
      "Kartu pesanan tidak masuk jadwal sebelum Anda menekan Setujui. Kolom yang kurang atau belum pasti diberi tanda Perlu dicek, dan program mencocokkan angka, tanggal, dan menu dengan daftar menu Anda. Bila isinya tetap salah, tekan Ubah lalu betulkan. Setiap perubahan tersimpan di riwayat pesanan.",
    terbukaAwal: true,
  },
  {
    id: "harus-diteruskan",
    tanya: "Kenapa pesanan harus diteruskan, tidak dibaca otomatis?",
    jawab:
      "Supaya CATHETEN hanya membaca chat yang benar-benar Anda pilih sebagai pesanan. Obrolan pribadi atau grup keluarga di WhatsApp Anda tetap terpisah dan tidak ikut terbaca.",
    terbukaAwal: false,
  },
  {
    id: "siapa-membaca",
    tanya: "Siapa yang bisa membaca data pesanan?",
    jawab:
      "Hanya nomor WhatsApp pemilik yang terdaftar dan pemilik yang masuk lewat tautan resmi. Pesan dari nomor yang tidak terdaftar diabaikan dan tidak disimpan.",
    terbukaAwal: false,
  },
  {
    id: "bahasa-jawa",
    tanya: "Apakah bisa membaca bahasa Jawa?",
    jawab:
      "AI membaca pesan dan voice note dalam bahasa Jawa sehari-hari seperti selawe atau telulas, lalu menampilkan teks hasil dengarnya agar Anda cek. Sudah diuji internal tim dengan 10 rekaman berbahasa Jawa dan Indonesia.",
    terbukaAwal: false,
  },
  {
    id: "biaya",
    tanya: "Berapa biayanya?",
    jawab:
      "Gratis selama masa uji coba Jogja AI Innovation Sprint 2026. Belum ada paket berbayar atau tarif langganan yang ditetapkan.",
    terbukaAwal: false,
  },
  {
    id: "aplikasi-baru",
    tanya: "Apakah perlu memasang aplikasi baru?",
    jawab:
      "Tidak perlu. Anda meneruskan chat pesanan lewat WhatsApp yang sudah ada, lalu membuka rekap jadwal dan daftar masak langsung dari tautan di browser HP atau laptop.",
    terbukaAwal: false,
  },
];
