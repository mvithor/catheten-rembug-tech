import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Kebijakan Privasi CATHETEN",
  description: "Data apa yang dicatat CATHETEN, untuk apa, dan cara menghapusnya.",
};

const BAGIAN = [
  {
    judul: "Siapa kami",
    isi: "CATHETEN adalah prototipe asisten pencatatan pesanan untuk usaha katering rumahan, dibuat untuk Jogja AI Innovation Sprint 2026. Layanan ini masih tahap uji coba.",
  },
  {
    judul: "Data yang kami terima",
    isi: "Pesan yang diteruskan pemilik usaha ke kontak WhatsApp CATHETEN (teks, voice note, foto nota), nomor WhatsApp pemilik yang terdaftar, serta pesanan yang dibuat dari pesan itu: nama pelanggan, menu, jumlah, tanggal, jam, alamat, dan status bayar. Pesan dari nomor yang tidak terdaftar diabaikan tanpa disimpan.",
  },
  {
    judul: "Untuk apa data dipakai",
    isi: "Hanya untuk menyusun catatan pesanan, jadwal kirim, dan rekap pembayaran milik pemilik usaha. Isi pesan dibaca oleh layanan AI (Google Gemini) untuk mengisi kartu pesanan; pesanan baru tersimpan setelah pemilik menyetujuinya. Kami tidak menjual data dan tidak memakainya untuk iklan.",
  },
  {
    judul: "Penyimpanan",
    isi: "Data disimpan di basis data terkelola (Supabase) dan server aplikasi kami. Berkas voice note dan foto tidak disimpan setelah dibaca. Akses ke data dibatasi per akun usaha.",
  },
  {
    judul: "Menghapus data",
    isi: "Pemilik usaha dapat meminta seluruh datanya dihapus dengan menghubungi tim CATHETEN lewat kontak WhatsApp yang sama atau penyelenggara acara. Data uji coba akan dihapus setelah masa kompetisi.",
  },
];

export default function PrivasiPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12 text-foreground">
      <h1 className="text-2xl font-bold">Kebijakan Privasi CATHETEN</h1>
      <p className="mt-2 text-caption text-muted-foreground">Berlaku sejak 5 Desember 2026.</p>
      {BAGIAN.map(({ judul, isi }) => (
        <section key={judul} className="mt-8">
          <h2 className="text-lg font-bold">{judul}</h2>
          <p className="mt-2 leading-relaxed">{isi}</p>
        </section>
      ))}
    </main>
  );
}
