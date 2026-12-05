import { GalatApiSchema, MasukDemoSchema } from "@/lib/kontrak";

type OpsiApiWeb = {
  metode?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  isi?: unknown;
  signal?: AbortSignal;
};

export class ApiWebError extends Error {
  constructor(
    pesan: string,
    public readonly status: number,
    public readonly galat?: string,
  ) {
    super(pesan);
    this.name = "ApiWebError";
  }
}

export async function masukDemo(kode: string): Promise<void> {
  const masukan = MasukDemoSchema.safeParse({ kode });
  if (!masukan.success) throw new Error("Isi kode akun demo.");

  let respons: Response;
  try {
    respons = await fetch("/api/masuk/demo", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(masukan.data),
    });
  } catch {
    throw new Error("Server belum bisa dihubungi. Coba lagi.");
  }
  if (respons.status === 401) throw new ApiWebError("Kode tidak cocok.", 401, "kode_salah");

  if (respons.status === 404 || respons.status === 405) {
    throw new Error("Layanan masuk demo belum tersedia. Coba lagi nanti.");
  }
  const muatan: unknown = await respons.json().catch(() => null);
  if (respons.ok) {
    if (muatan && typeof muatan === "object" && "ok" in muatan && muatan.ok === true) return;
    throw new ApiWebError("Balasan masuk demo tidak bisa dibaca.", respons.status);
  }

  const hasil = GalatApiSchema.safeParse(muatan);
  throw new ApiWebError(
    hasil.success ? hasil.data.pesan : "Masuk belum berhasil. Periksa kode dan coba lagi.",
    respons.status,
    hasil.success ? hasil.data.galat : undefined,
  );
}

/** Jalur relatif terhadap /api/web, misalnya "pesanan?hal=1". */
export function apiWeb<T>(jalur: string, opsi: OpsiApiWeb = {}): Promise<T> {
  return apiJson<T>(`/api/web/${jalur.replace(/^\//, "")}`, opsi, true);
}

export async function keluarSesi(): Promise<void> {
  const hasil = await apiJson<unknown>("/api/masuk/keluar", { metode: "POST" });
  if (!hasil || typeof hasil !== "object" || !("ok" in hasil) || hasil.ok !== true) {
    throw new Error("Balasan keluar tidak bisa dibaca.");
  }
}

async function apiJson<T>(
  jalur: string,
  { metode = "GET", isi, signal }: OpsiApiWeb,
  alihkanJikaSesiHabis = false,
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const body = JSON.stringify(isi);
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let respons: Response;
  try {
    respons = await fetch(jalur, {
      method: metode,
      credentials: "same-origin",
      headers,
      body,
      signal,
    });
  } catch {
    signal?.throwIfAborted();
    throw new Error("Tidak bisa terhubung ke server.");
  }

  signal?.throwIfAborted();
  if (alihkanJikaSesiHabis && respons.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/masuk") {
    window.location.replace("/masuk");
  }

  if (respons.status === 204) return undefined as T;

  let hasil: unknown;
  try {
    hasil = await respons.json();
  } catch {
    signal?.throwIfAborted();
    if (respons.ok) {
      throw new ApiWebError("Balasan server tidak bisa dibaca.", respons.status);
    }
  }

  signal?.throwIfAborted();
  if (respons.ok) return hasil as T;

  const bentukGalat =
    typeof hasil === "object" && hasil !== null ? (hasil as Record<string, unknown>) : {};
  const pesanCadangan = respons.status === 401
    ? "Sesi berakhir. Masuk lagi untuk melanjutkan."
    : "Permintaan belum berhasil.";

  throw new ApiWebError(
    typeof bentukGalat.pesan === "string" && bentukGalat.pesan.trim() ? bentukGalat.pesan : pesanCadangan,
    respons.status,
    typeof bentukGalat.galat === "string" ? bentukGalat.galat : undefined,
  );
}
