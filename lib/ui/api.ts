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

/** Jalur relatif terhadap /api/web, misalnya "pesanan?hal=1". */
export async function apiWeb<T>(jalur: string, { metode = "GET", isi, signal }: OpsiApiWeb = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const body = JSON.stringify(isi);
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let respons: Response;
  try {
    respons = await fetch(`/api/web/${jalur.replace(/^\//, "")}`, {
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
  if (respons.status === 401 && typeof window !== "undefined" && window.location.pathname !== "/masuk") {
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
