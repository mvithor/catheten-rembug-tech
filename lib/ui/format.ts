const tanggalIndonesia = new Intl.DateTimeFormat("id-ID", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

/** Tanggal kalender dari API, dalam bentuk YYYY-MM-DD. */
export function formatTanggal(tanggal: string) {
  return tanggalIndonesia.format(new Date(`${tanggal}T00:00:00Z`));
}

/** Jam lokal dari API, dalam bentuk HH:MM. */
export function formatJam(jam: string) {
  return jam.replace(":", ".");
}

export function formatUang(nominal: number) {
  return rupiah.format(nominal).replace(/\s/g, "");
}
