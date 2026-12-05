import { terimaWebhookKirimdev } from "@/lib/proses/webhook-kirimdev";

export const runtime = "nodejs";
const dekoderUtf8 = new TextDecoder("utf-8", { ignoreBOM: true, fatal: true });

export async function POST(request: Request) {
  let bodyMentah: string;
  try {
    bodyMentah = dekoderUtf8.decode(await request.arrayBuffer());
  } catch {
    return new Response(null, { status: 401 });
  }
  const status = await terimaWebhookKirimdev(bodyMentah, request.headers);
  return new Response(null, { status });
}
