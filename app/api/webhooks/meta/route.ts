import { terimaWebhookMeta, verifikasiLanggananMeta } from "@/lib/proses/webhook-meta";

export const runtime = "nodejs";
const dekoderUtf8 = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });

export function GET(request: Request) {
  const tantangan = verifikasiLanggananMeta(new URL(request.url).searchParams);
  if (tantangan === null) return new Response(null, { status: 403 });
  return new Response(tantangan, { status: 200, headers: { "Content-Type": "text/plain" } });
}

export async function POST(request: Request) {
  let bodyMentah: string;
  try {
    bodyMentah = dekoderUtf8.decode(await request.arrayBuffer());
  } catch {
    return new Response(null, { status: 401 });
  }
  const status = await terimaWebhookMeta(bodyMentah, request.headers);
  return new Response(null, { status });
}
